//! Backup do banco de estudos no Grifo Quest Cloud: Storage do Supabase, bucket `backups`, pasta
//! `<user_id>/`. É backup, não sincronização: um PC grava, a restauração substitui o banco local.
//!
//! O que vai: o `grifo.db` inteiro por `VACUUM INTO` (cópia consistente com o WAL), comprimido com
//! gzip. Não vão apostilas, modelos de voz, binários baixados nem backups locais. Cada arquivo leva
//! metadados em `backup_meta` (versão do app, do esquema, nome do PC, tamanho, SHA-256).
//!
//! Quem decide é o servidor (o app é público): só assinante grava, até 50 MB, no máximo 6 arquivos,
//! 1 automático e 3 manuais por dia (`backup_upload_check` + RLS). O dono lê mesmo depois de cancelar
//! (30 dias; depois a Edge Function `backup-retention` apaga). O app conta o mesmo para avisar antes.

use std::io::{Read, Write};
use std::path::PathBuf;
#[cfg(test)]
use std::path::Path;
use std::time::Duration;

use flate2::Compression;
use flate2::read::GzDecoder;
use flate2::write::GzEncoder;
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
use sha2::{Digest, Sha256};
use sqlx::SqlitePool;
use tauri::{AppHandle, Manager};

use crate::account::{self, AccountState, CloudAccess};
use crate::commands::config::{backup_dir, inspect_backup, now_secs, restore_named, snapshot, stamp};
use crate::error::{AppError, AppResult};
use crate::settings::{self, UiKey};
use crate::sys;

const BUCKET: &str = "backups";
const EXT: &str = ".db.gz";
/// Versões guardadas na nuvem (as mais novas).
const KEEP: usize = 5;
/// Maior arquivo aceito (o bucket recusa acima disso; o app avisa antes de tentar).
pub const MAX_BYTES: usize = 50 * 1024 * 1024;
/// Envio e download podem demorar em conexão lenta.
const TIMEOUT: Duration = Duration::from_secs(300);
/// Automático: no máximo um por dia.
const AUTO_EVERY_SECS: i64 = 86_400;
/// De quanto em quanto tempo o app confere se já está na hora do automático.
const CHECK_EVERY: Duration = Duration::from_secs(3 * 3600);
/// Espera ao abrir (não disputa a rede e o disco com o resto da inicialização).
const FIRST_CHECK: Duration = Duration::from_secs(120);

wire_enum! {
    /// Quem pediu o backup (o servidor limita por dia: 1 automático e 3 manuais).
    pub enum BackupKind {
        Auto = "auto",
        Manual = "manual",
    }
}

#[derive(Debug, Clone, Serialize, specta::Type)]
pub struct CloudBackup {
    pub name: String,
    /// Tamanho comprimido, em KB.
    pub kb: i32,
    /// ISO 8601 (vem do servidor).
    pub created_at: Option<String>,
    /// auto | manual (backups antigos, sem o sufixo, contam como manual).
    pub kind: BackupKind,
    /// Nome do PC que enviou ("" nos backups antigos).
    pub device: String,
    pub app_version: Option<String>,
}

/// O que o app sabe antes de restaurar (a tela pede confirmação quando há aviso).
#[derive(Debug, Clone, Serialize, specta::Type)]
pub struct RestoreCheck {
    pub name: String,
    pub device: String,
    pub created_at: Option<String>,
    /// Veio de outro PC: o banco deste PC vai ser substituído pelo daquele.
    pub other_device: bool,
    /// O banco deste PC mudou depois desse backup: o que foi feito depois se perde.
    pub older_than_local: bool,
    /// Esquema mais novo que o deste app: não dá para restaurar sem atualizar.
    pub newer_schema: bool,
}

#[derive(Deserialize)]
struct Listed {
    name: String,
    #[serde(default)]
    created_at: Option<String>,
    #[serde(default)]
    metadata: Option<Value>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
struct Meta {
    name: String,
    kind: BackupKind,
    app_version: String,
    schema_version: i64,
    device_name: String,
    bytes: i64,
    sha256: String,
}

/// Arquivo pronto para enviar.
struct Packed {
    gz: Vec<u8>,
    meta: Meta,
}

/// Só nomes que o próprio app cria (nada de caminho vindo de fora). Aceita os antigos, sem o tipo.
fn valid_name(name: &str) -> bool {
    name.starts_with("grifo-") && name.ends_with(EXT) && !name.contains(['/', '\\']) && !name.contains("..")
}

fn kind_of(name: &str) -> BackupKind {
    if name.ends_with(&format!("-auto{EXT}")) { BackupKind::Auto } else { BackupKind::Manual }
}

fn object_url(a: &CloudAccess, name: &str) -> String {
    format!("{}/storage/v1/object/{BUCKET}/{}/{name}", a.url, a.user_id)
}

/// Nome deste PC (o backup diz de onde veio).
fn device_name() -> String {
    std::env::var("COMPUTERNAME").or_else(|_| std::env::var("HOSTNAME")).unwrap_or_default().chars().take(80).collect()
}

fn sha256_hex(bytes: &[u8]) -> String {
    Sha256::digest(bytes).iter().map(|b| format!("{b:02x}")).collect()
}

/// Erros do Storage em português; RLS recusando = regra do servidor (plano ou limite).
fn storage_error(status: u16, body: &str) -> AppError {
    let lower = body.to_lowercase();
    let text = if lower.contains("row-level security") || lower.contains("unauthorized") || status == 403 {
        "A nuvem recusou o backup: é só para quem tem plano ativo, e vale até 1 automático e 3 manuais por dia.".to_string()
    } else if status == 413 || lower.contains("too large") || lower.contains("maximum allowed size") {
        "O backup passou de 50 MB e a nuvem não aceita. Use o backup no PC (Configurações → Sistema).".to_string()
    } else if status == 404 || lower.contains("not found") {
        "Backup não encontrado na nuvem.".to_string()
    } else {
        format!("Nuvem ({status}): {}", crate::domain::text::head(body, 200))
    };
    AppError::Invalid(text)
}

/// Motivo de `backup_upload_check` em português (`None` = pode enviar).
fn check_message(reason: &str) -> Option<String> {
    Some(
        match reason {
            "ok" => return None,
            "sem_plano" => "O backup na nuvem é para quem tem plano ativo ou está no teste grátis.",
            "limite_auto" => "O backup automático de hoje já foi feito.",
            "limite_manual" => "Você já fez 3 backups manuais hoje. Amanhã libera de novo.",
            "muitos" => "A nuvem já tem 6 backups seus. Apague um antes de enviar outro.",
            _ => "A nuvem recusou o nome do backup.",
        }
        .to_string(),
    )
}

fn offline(e: reqwest::Error) -> AppError {
    AppError::Invalid(format!("Sem conexão com a nuvem: {e}"))
}

async fn check(res: reqwest::Response) -> AppResult<String> {
    let status = res.status();
    let text = res.text().await?;
    if status.is_success() { Ok(text) } else { Err(storage_error(status.as_u16(), &text)) }
}

/// Cópia consistente, comprimida, com metadados. Recusa acima de `MAX_BYTES`.
async fn pack(pool: &SqlitePool, kind: BackupKind, now: i64) -> AppResult<Packed> {
    let tmp = std::env::temp_dir().join(format!("grifo-cloud-{}.db", uuid::Uuid::new_v4()));
    // `VACUUM INTO` recusa arquivo que já existe
    let _ = std::fs::remove_file(&tmp);
    snapshot(pool, &tmp).await?;
    let schema = inspect_backup(&tmp).await;
    let path = tmp.clone();
    let gz = tauri::async_runtime::spawn_blocking(move || -> std::io::Result<Vec<u8>> {
        let raw = std::fs::read(&path)?;
        let mut enc = GzEncoder::new(Vec::with_capacity(raw.len() / 3), Compression::default());
        enc.write_all(&raw)?;
        enc.finish()
    })
    .await
    .map_err(|e| AppError::Invalid(format!("Falha ao comprimir o backup: {e}")));
    let _ = std::fs::remove_file(&tmp);
    let gz = gz??;
    let schema_version = schema?;
    if gz.len() > MAX_BYTES {
        return Err(AppError::Invalid(format!(
            "O backup ficou com {} MB comprimido e a nuvem aceita até 50 MB. Use o backup no PC (Configurações → Sistema).",
            gz.len() / (1024 * 1024)
        )));
    }
    let name = format!("{}-{}{EXT}", stamp(now), kind.as_str());
    let meta = Meta {
        name,
        kind,
        app_version: env!("CARGO_PKG_VERSION").into(),
        schema_version,
        device_name: device_name(),
        bytes: gz.len() as i64,
        sha256: sha256_hex(&gz),
    };
    Ok(Packed { gz, meta })
}

/// Descomprime e confere o SHA-256 (quando o backup tem metadados).
fn unpack(gz: &[u8], sha256: Option<&str>) -> AppResult<Vec<u8>> {
    if let Some(expected) = sha256
        && sha256_hex(gz) != expected
    {
        return Err(AppError::Invalid("O backup baixado não bate com o que foi enviado (arquivo corrompido). Tente de novo.".into()));
    }
    let mut out = Vec::new();
    GzDecoder::new(gz).read_to_end(&mut out).map_err(|e| AppError::Invalid(format!("Backup da nuvem corrompido: {e}")))?;
    Ok(out)
}

async fn metas(a: &CloudAccess) -> AppResult<Vec<Meta>> {
    let res = sys::http()
        .get(format!("{}/rest/v1/backup_meta?select=name,kind,app_version,schema_version,device_name,bytes,sha256", a.url))
        .timeout(Duration::from_secs(20))
        .header("apikey", &a.key)
        .bearer_auth(&a.token)
        .send()
        .await
        .map_err(offline)?;
    let status = res.status();
    let text = res.text().await?;
    if !status.is_success() {
        // servidor sem a tabela (migração ainda não aplicada): lista sem metadados
        eprintln!("metadados do backup ({status}): {}", crate::domain::text::head(&text, 200));
        return Ok(Vec::new());
    }
    Ok(serde_json::from_str(&text)?)
}

/// Backups da conta, do mais novo para o mais antigo.
pub async fn list(account: &AccountState) -> AppResult<Vec<CloudBackup>> {
    let a = account.access().await?;
    let res = sys::http()
        .post(format!("{}/storage/v1/object/list/{BUCKET}", a.url))
        .timeout(Duration::from_secs(20))
        .header("apikey", &a.key)
        .bearer_auth(&a.token)
        .json(&json!({ "prefix": a.user_id, "limit": 100, "sortBy": { "column": "name", "order": "desc" } }))
        .send()
        .await
        .map_err(offline)?;
    let listed: Vec<Listed> = serde_json::from_str(&check(res).await?)?;
    let metas = metas(&a).await?;
    let mut out: Vec<CloudBackup> = listed
        .into_iter()
        .filter(|l| valid_name(&l.name))
        .map(|l| {
            let bytes = l.metadata.as_ref().and_then(|m| m.get("size")).and_then(Value::as_u64).unwrap_or(0);
            let meta = metas.iter().find(|m| m.name == l.name);
            CloudBackup {
                kind: kind_of(&l.name),
                device: meta.map(|m| m.device_name.clone()).unwrap_or_default(),
                app_version: meta.map(|m| m.app_version.clone()),
                kb: (bytes / 1024).min(i32::MAX as u64) as i32,
                created_at: l.created_at,
                name: l.name,
            }
        })
        .collect();
    out.sort_by(|a, b| b.name.cmp(&a.name));
    Ok(out)
}

/// Faz o backup agora e apaga os excedentes. Devolve o que foi enviado.
pub async fn upload(pool: &SqlitePool, account: &AccountState, kind: BackupKind) -> AppResult<CloudBackup> {
    let a = account.access().await?;
    let packed = pack(pool, kind, now_secs()).await?;
    let path = format!("{}/{}", a.user_id, packed.meta.name);

    // o servidor diz antes se pode (plano, limite do dia, quantidade): mensagem certa, sem enviar à toa
    let reason: String = serde_json::from_str(
        &check(
            sys::http()
                .post(format!("{}/rest/v1/rpc/backup_upload_check", a.url))
                .timeout(Duration::from_secs(20))
                .header("apikey", &a.key)
                .bearer_auth(&a.token)
                .json(&json!({ "p_name": path }))
                .send()
                .await
                .map_err(offline)?,
        )
        .await?,
    )?;
    if reason == "muitos" {
        // sobrou um sexto de antes (falha no meio): abre espaço e confere de novo
        prune(account, KEEP - 1).await?;
    } else if let Some(msg) = check_message(&reason) {
        return Err(AppError::Invalid(msg));
    }

    let res = sys::http()
        .post(object_url(&a, &packed.meta.name))
        .timeout(TIMEOUT)
        .header("apikey", &a.key)
        .bearer_auth(&a.token)
        .header("content-type", "application/gzip")
        .header("x-upsert", "false")
        .body(packed.gz)
        .send()
        .await
        .map_err(offline)?;
    check(res).await?;

    // metadados: sem eles o backup ainda restaura (só sem conferir o SHA-256)
    let res = sys::http()
        .post(format!("{}/rest/v1/backup_meta", a.url))
        .timeout(Duration::from_secs(20))
        .header("apikey", &a.key)
        .bearer_auth(&a.token)
        .header("prefer", "return=minimal")
        .json(&packed.meta)
        .send()
        .await;
    if let Err(e) = match res {
        Ok(r) => check(r).await.map(|_| ()),
        Err(e) => Err(offline(e)),
    } {
        eprintln!("metadados do backup: {e}");
    }

    if let Err(e) = prune(account, KEEP).await {
        eprintln!("apagar backups antigos da nuvem: {e}");
    }
    let kb = (packed.meta.bytes / 1024).min(i64::from(i32::MAX)) as i32;
    Ok(CloudBackup { name: packed.meta.name, kb, created_at: None, kind, device: packed.meta.device_name, app_version: Some(packed.meta.app_version) })
}

/// Deixa só os `keep` mais novos.
async fn prune(account: &AccountState, keep: usize) -> AppResult<()> {
    let old: Vec<String> = list(account).await?.into_iter().skip(keep).map(|b| b.name).collect();
    remove(account, &old).await
}

/// Apaga um backup da nuvem.
pub async fn delete(account: &AccountState, name: &str) -> AppResult<()> {
    if !valid_name(name) {
        return Err(AppError::Invalid("Backup inválido".into()));
    }
    remove(account, &[name.to_string()]).await
}

async fn remove(account: &AccountState, old: &[String]) -> AppResult<()> {
    if old.is_empty() {
        return Ok(());
    }
    let a = account.access().await?;
    let prefixes: Vec<String> = old.iter().map(|n| format!("{}/{n}", a.user_id)).collect();
    let res = sys::http()
        .delete(format!("{}/storage/v1/object/{BUCKET}", a.url))
        .timeout(Duration::from_secs(20))
        .header("apikey", &a.key)
        .bearer_auth(&a.token)
        .json(&json!({ "prefixes": prefixes }))
        .send()
        .await
        .map_err(offline)?;
    check(res).await?;
    let names = old.iter().map(|n| format!("\"{n}\"")).collect::<Vec<_>>().join(",");
    let res = sys::http()
        .delete(format!("{}/rest/v1/backup_meta?name=in.({names})", a.url))
        .timeout(Duration::from_secs(20))
        .header("apikey", &a.key)
        .bearer_auth(&a.token)
        .send()
        .await;
    if let Err(e) = res.and_then(reqwest::Response::error_for_status) {
        eprintln!("apagar metadados de backup: {e}");
    }
    Ok(())
}

/// Quando o banco deste PC mudou pela última vez (arquivo principal ou WAL), em segundos Unix.
fn local_changed_at(app: &AppHandle) -> Option<i64> {
    let db = app.path().app_data_dir().ok()?.join(sys::DB_FILE);
    [db.clone(), PathBuf::from(format!("{}-wal", db.to_string_lossy()))]
        .iter()
        .filter_map(|p| std::fs::metadata(p).and_then(|m| m.modified()).ok())
        .filter_map(|t| t.duration_since(std::time::UNIX_EPOCH).ok())
        .map(|d| d.as_secs() as i64)
        .max()
}

/// Segundos Unix do nome `grifo-AAAA-MM-DD-HHMMSS…` (hora UTC).
fn stamp_secs(name: &str) -> Option<i64> {
    let s = name.strip_prefix("grifo-")?;
    let (date, rest) = (s.get(..10)?, s.get(11..17)?);
    let days = days_from_iso(date)?;
    let n: i64 = rest.parse().ok()?;
    Some(days * 86_400 + n / 10_000 * 3600 + n / 100 % 100 * 60 + n % 100)
}

/// Dias desde 1970-01-01 de `AAAA-MM-DD` (calendário civil, inverso de `news::iso_date`).
fn days_from_iso(date: &str) -> Option<i64> {
    let mut it = date.split('-').map(str::parse::<i64>);
    let (y, m, d) = (it.next()?.ok()?, it.next()?.ok()?, it.next()?.ok()?);
    if !(1..=12).contains(&m) || !(1..=31).contains(&d) {
        return None;
    }
    let y = if m <= 2 { y - 1 } else { y };
    let era = y.div_euclid(400);
    let yoe = y - era * 400;
    let mp = (m + 9) % 12;
    let doy = (153 * mp + 2) / 5 + d - 1;
    let doe = yoe * 365 + yoe / 4 - yoe / 100 + doy;
    Some(era * 146_097 + doe - 719_468)
}

/// `AAAA-MM-DDTHH:MM:SSZ` (UTC) de segundos Unix.
fn iso_datetime(secs: i64) -> String {
    let hms = secs.rem_euclid(86_400);
    format!("{}T{:02}:{:02}:{:02}Z", crate::domain::news::iso_date(secs), hms / 3600, hms / 60 % 60, hms % 60)
}

/// O que avisar antes de restaurar.
fn assess(meta: Option<&Meta>, name: &str, this_device: &str, local_changed: Option<i64>, app_schema: i64) -> RestoreCheck {
    let device = meta.map(|m| m.device_name.clone()).unwrap_or_default();
    let backup_at = stamp_secs(name);
    RestoreCheck {
        name: name.into(),
        other_device: !device.is_empty() && !device.eq_ignore_ascii_case(this_device),
        // folga de 2 min: o próprio backup mexe no WAL
        older_than_local: matches!((backup_at, local_changed), (Some(b), Some(l)) if l > b + 120),
        newer_schema: meta.is_some_and(|m| m.schema_version > app_schema),
        created_at: None,
        device,
    }
}

/// Avisos antes de restaurar: outro PC, mais antigo que o banco local, esquema mais novo.
pub async fn restore_check(app: &AppHandle, account: &AccountState, name: &str) -> AppResult<RestoreCheck> {
    if !valid_name(name) {
        return Err(AppError::Invalid("Backup inválido".into()));
    }
    let a = account.access().await?;
    let metas = metas(&a).await?;
    let mut c = assess(metas.iter().find(|m| m.name == name), name, &device_name(), local_changed_at(app), crate::db::schema_version());
    c.created_at = stamp_secs(name).map(iso_datetime);
    Ok(c)
}

/// Baixa o backup, confere, guarda na pasta de backups do PC (`…-nuvem.db`) e restaura: antes de
/// trocar, o banco atual vira `…-antes-de-restaurar.db` na mesma pasta. O app reinicia.
pub async fn restore(app: &AppHandle, pool: &SqlitePool, account: &AccountState, name: &str) -> AppResult<()> {
    if !valid_name(name) {
        return Err(AppError::Invalid("Backup inválido".into()));
    }
    let a = account.access().await?;
    let meta = metas(&a).await?.into_iter().find(|m| m.name == name);
    if meta.as_ref().is_some_and(|m| m.schema_version > crate::db::schema_version()) {
        return Err(AppError::Invalid("Esse backup é de uma versão mais nova do Grifo Quest. Atualize o app (Configurações → Sistema) e restaure de novo.".into()));
    }
    let res = sys::http()
        .get(format!("{}/storage/v1/object/authenticated/{BUCKET}/{}/{name}", a.url, a.user_id))
        .timeout(TIMEOUT)
        .header("apikey", &a.key)
        .bearer_auth(&a.token)
        .send()
        .await
        .map_err(offline)?;
    let status = res.status();
    if !status.is_success() {
        let text = res.text().await?;
        return Err(storage_error(status.as_u16(), &text));
    }
    let gz = res.bytes().await?.to_vec();
    let sha = meta.map(|m| m.sha256);
    let raw = tauri::async_runtime::spawn_blocking(move || unpack(&gz, sha.as_deref()))
        .await
        .map_err(|e| AppError::Invalid(format!("Falha ao abrir o backup: {e}")))??;

    let dir = backup_dir(app)?;
    std::fs::create_dir_all(&dir)?;
    let local = format!("{}-nuvem.db", name.trim_end_matches(EXT));
    std::fs::write(dir.join(&local), raw)?;
    // `restore_named` confere o esquema de novo (backup sem metadados) e guarda o banco atual antes
    restore_named(app, pool, local).await
}

/// Hora do automático? (o automático mais novo é de mais de um dia atrás; nomes em ordem de tempo)
fn due(newest_auto: Option<&str>, now: i64) -> bool {
    match newest_auto {
        None => true,
        Some(n) => n < stamp(now - AUTO_EVERY_SECS).as_str(),
    }
}

async fn auto(app: &AppHandle) -> AppResult<()> {
    let pool = app.state::<SqlitePool>();
    if settings::ui_pref(&pool, UiKey::CloudBackup).await?.as_deref() == Some("off") {
        return Ok(());
    }
    let account = app.state::<AccountState>();
    if !account.status().await?.signed_in || !account.plan().await?.active {
        return Ok(());
    }
    let existing = list(&account).await?;
    let newest = existing.iter().find(|b| b.kind == BackupKind::Auto).or(existing.first());
    if due(newest.map(|b| b.name.as_str()), now_secs()) {
        upload(&pool, &account, BackupKind::Auto).await?;
    }
    Ok(())
}

/// Backup automático diário para quem tem conta com plano ativo (Configurações → Conta desliga).
pub fn spawn_auto(app: AppHandle) {
    if !account::ENABLED {
        return;
    }
    tauri::async_runtime::spawn(async move {
        tokio::time::sleep(FIRST_CHECK).await;
        loop {
            if let Err(e) = auto(&app).await {
                eprintln!("backup automático na nuvem: {e}");
            }
            tokio::time::sleep(CHECK_EVERY).await;
        }
    });
}

/// Restaura um arquivo baixado num banco (`db`, fechado): usado pela restauração e pelos testes.
#[cfg(test)]
async fn restore_file(gz: &[u8], sha256: Option<&str>, work: &Path, db: &Path) -> AppResult<i64> {
    let raw = unpack(gz, sha256)?;
    let src = work.join("baixado.db");
    std::fs::write(&src, raw)?;
    let schema = inspect_backup(&src).await?;
    crate::commands::config::swap_database(&src, db).await?;
    Ok(schema)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::settings::Profile;

    #[test]
    fn names_from_the_app_only() {
        assert!(valid_name("grifo-2026-11-25-120000.db.gz"));
        assert!(valid_name("grifo-2026-11-25-120000-auto.db.gz"));
        for bad in ["grifo-x.db", "../grifo-1.db.gz", "u/grifo-1.db.gz", "outro.db.gz"] {
            assert!(!valid_name(bad), "{bad}");
        }
        assert_eq!(kind_of("grifo-2026-11-25-120000-auto.db.gz"), BackupKind::Auto);
        assert_eq!(kind_of("grifo-2026-11-25-120000.db.gz"), BackupKind::Manual);
    }

    #[test]
    fn auto_once_a_day() {
        let now = 1_800_000_000;
        assert!(due(None, now));
        let recent = format!("{}-auto{EXT}", stamp(now - 3600));
        assert!(!due(Some(&recent), now));
        let old = format!("{}-auto{EXT}", stamp(now - AUTO_EVERY_SECS - 60));
        assert!(due(Some(&old), now));
    }

    #[test]
    fn rls_means_plan_or_limit() {
        let e = storage_error(400, r#"{"statusCode":"403","error":"Unauthorized","message":"new row violates row-level security policy"}"#);
        assert!(e.to_string().contains("plano ativo"));
        assert!(check_message("ok").is_none());
        assert!(check_message("limite_manual").is_some_and(|m| m.contains("3 backups")));
    }

    #[test]
    fn stamp_round_trip() {
        let now = 1_800_000_123;
        assert_eq!(stamp_secs(&format!("{}-manual{EXT}", stamp(now))), Some(now));
        assert_eq!(stamp_secs("grifo-lixo.db.gz"), None);
    }

    #[test]
    fn warnings_before_restoring() {
        let now = 1_800_000_000;
        let name = format!("{}-auto{EXT}", stamp(now));
        let meta = Meta { name: name.clone(), kind: BackupKind::Auto, app_version: "0.7.0".into(), schema_version: 10, device_name: "PC-SALA".into(), bytes: 1, sha256: "a".repeat(64) };
        let same = assess(Some(&meta), &name, "pc-sala", Some(now + 60), 10);
        assert!(!same.other_device && !same.older_than_local && !same.newer_schema);
        let other = assess(Some(&meta), &name, "NOTEBOOK", Some(now + 86_400), 9);
        assert!(other.other_device && other.older_than_local && other.newer_schema);
        // backup antigo, sem metadados: sem como saber o PC
        assert!(!assess(None, &name, "NOTEBOOK", None, 10).other_device);
    }

    fn temp(tag: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!("grifo-backup-test-{tag}-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).expect("pasta");
        dir
    }

    /// Contagem e hash do conteúdo das tabelas principais (para comparar antes e depois).
    async fn fingerprint(pool: &SqlitePool) -> Vec<(String, i64, String)> {
        let mut out = Vec::new();
        for table in ["subjects", "topics", "question_logs", "questions", "settings", "player"] {
            let cols: Vec<String> = sqlx::query_scalar(sqlx::AssertSqlSafe(format!("SELECT name FROM pragma_table_info('{table}')"))).fetch_all(pool).await.expect("colunas");
            let row = cols.iter().map(|c| format!("quote(\"{c}\")")).collect::<Vec<_>>().join(" || '|' || ");
            // o aviso de abrir a janela é gravado de propósito pela restauração
            let source = if table == "settings" { "(SELECT * FROM settings WHERE key <> 'show_on_start')".to_string() } else { table.to_string() };
            let n: i64 = sqlx::query_scalar(sqlx::AssertSqlSafe(format!("SELECT count(*) FROM {source}"))).fetch_one(pool).await.expect("contar");
            let body: Option<String> = sqlx::query_scalar(sqlx::AssertSqlSafe(format!("SELECT group_concat({row}, char(10)) FROM (SELECT * FROM {source} ORDER BY 1)")))
                .fetch_one(pool)
                .await
                .expect("conteúdo");
            out.push((table.to_string(), n, sha256_hex(body.unwrap_or_default().as_bytes())));
        }
        out
    }

    async fn seeded(path: &Path) -> SqlitePool {
        let pool = crate::db::open(path).await.expect("abrir");
        for (i, name) in ["Português", "Direito Administrativo", "LGPD"].iter().enumerate() {
            let id: i64 = sqlx::query_scalar("INSERT INTO subjects (name, color, exam_weight) VALUES (?, '#336699', ?) RETURNING id")
                .bind(name)
                .bind(1.0 + i as f64)
                .fetch_one(&pool)
                .await
                .expect("matéria");
            sqlx::query("INSERT INTO topics (subject_id, name) VALUES (?, ?)").bind(id).bind(format!("Tópico de {name}")).execute(&pool).await.expect("tópico");
        }
        settings::save(&pool, &Profile { name: "Ana".into(), onboarded: true, ..Profile::default() }).await.expect("perfil");
        pool
    }

    #[test]
    fn dates_round_trip() {
        for secs in [0, 86_399, 1_800_000_000, 951_782_400] {
            assert_eq!(days_from_iso(&crate::domain::news::iso_date(secs)), Some(secs.div_euclid(86_400)));
        }
        assert_eq!(iso_datetime(1_800_000_000), "2027-01-15T08:00:00Z");
        assert_eq!(days_from_iso("2026-13-01"), None);
    }

    #[test]
    fn upload_then_restore_round_trip() {
        tauri::async_runtime::block_on(async {
            let dir = temp("roundtrip");
            let pool = seeded(&dir.join("grifo.db")).await;
            let before = fingerprint(&pool).await;
            let packed = pack(&pool, BackupKind::Manual, 1_800_000_000).await.expect("empacotar");
            assert!(packed.meta.name.ends_with("-manual.db.gz"));
            assert_eq!(packed.meta.sha256, sha256_hex(&packed.gz));
            assert_eq!(packed.meta.schema_version, crate::db::schema_version());
            pool.close().await;
            // "apaga o local": banco novo, vazio, no lugar
            for ext in ["", "-wal", "-shm"] {
                let _ = std::fs::remove_file(format!("{}{ext}", dir.join("grifo.db").to_string_lossy()));
            }
            let db = dir.join("grifo.db");
            restore_file(&packed.gz, Some(&packed.meta.sha256), &dir, &db).await.expect("restaurar");
            let restored = crate::db::open(&db).await.expect("reabrir");
            assert_eq!(fingerprint(&restored).await, before);
            restored.close().await;
            let _ = std::fs::remove_dir_all(&dir);
        });
    }

    #[test]
    fn clean_install_restores_and_skips_the_wizard() {
        tauri::async_runtime::block_on(async {
            // o backup vem de outro PC, onde o assistente já foi feito
            let other = temp("origem");
            let source = seeded(&other.join("grifo.db")).await;
            let packed = pack(&source, BackupKind::Auto, 1_800_000_000).await.expect("empacotar");
            let expected = fingerprint(&source).await;
            source.close().await;

            // instalação limpa: pasta vazia, banco novo, assistente não feito
            let fresh = temp("limpa");
            let db = fresh.join("grifo.db");
            let pool = crate::db::open(&db).await.expect("banco novo");
            assert!(!settings::load::<Profile>(&pool).await.expect("perfil").onboarded);
            pool.close().await;

            restore_file(&packed.gz, Some(&packed.meta.sha256), &fresh, &db).await.expect("restaurar");
            let pool = crate::db::open(&db).await.expect("reabrir");
            let profile: Profile = settings::load(&pool).await.expect("perfil");
            assert!(profile.onboarded, "abre direto com os dados, sem o assistente");
            assert_eq!(profile.name, "Ana");
            assert_eq!(fingerprint(&pool).await, expected);
            // a janela aparece ao reabrir (não fica escondida na bandeja)
            assert!(settings::take_show_on_start(&pool).await.expect("aviso"));
            pool.close().await;
            let _ = std::fs::remove_dir_all(&fresh);
            let _ = std::fs::remove_dir_all(&other);
        });
    }

    #[test]
    fn corrupted_or_newer_backups_are_refused() {
        tauri::async_runtime::block_on(async {
            let dir = temp("recusa");
            let pool = seeded(&dir.join("grifo.db")).await;
            let packed = pack(&pool, BackupKind::Manual, 1_800_000_000).await.expect("empacotar");
            assert!(unpack(&packed.gz, Some(&"0".repeat(64))).is_err(), "SHA-256 diferente");

            // banco de um app mais novo (migração que este app não conhece)
            sqlx::query("INSERT INTO _sqlx_migrations (version, description, installed_on, success, checksum, execution_time) VALUES (99990101000000, 'futuro', CURRENT_TIMESTAMP, 1, x'00', 0)")
                .execute(&pool)
                .await
                .expect("migração do futuro");
            let newer = pack(&pool, BackupKind::Manual, 1_800_000_100).await;
            pool.close().await;
            let err = newer.err().map(|e| e.to_string()).unwrap_or_default();
            assert!(err.contains("versão mais nova"), "{err}");
            let _ = std::fs::remove_dir_all(&dir);
        });
    }
}
