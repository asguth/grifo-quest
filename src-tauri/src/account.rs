//! Conta do Grifo Quest (Supabase Auth): entrar com código de 6 dígitos enviado por e-mail.
//! O token de renovação fica no Cofre de Credenciais do Windows (nunca no banco, que o servidor MCP
//! lê); o token de acesso só na memória, renovado antes de vencer. O banco de estudos continua local:
//! a conta serve só a quem assina o Grifo Quest Cloud (comunidade e backup na nuvem).
//! Um instalador só para todos: quem não entra na conta não vê nada disso. Build sem `cloud.env`
//! (forks do código aberto) não tem a nuvem: os comandos existem (mesmos bindings) mas recusam.

use std::time::{Duration, SystemTime, UNIX_EPOCH};

use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
use tokio::sync::Mutex;

use crate::error::{AppError, AppResult};
use crate::sys;

/// Projeto e chave publicável do Supabase, vindos do `src-tauri/cloud.env` (fora do git) ou do ambiente
/// no build oficial. Nada disso fica no repositório público.
pub const URL: &str = match option_env!("GRIFO_SUPABASE_URL") {
    Some(u) => u,
    None => "",
};
pub const KEY: &str = match option_env!("GRIFO_SUPABASE_KEY") {
    Some(k) => k,
    None => "",
};

/// Build com o projeto da nuvem configurado (`src-tauri/cloud.env`).
pub const ENABLED: bool = !KEY.is_empty() && !URL.is_empty();

const TIMEOUT: Duration = Duration::from_secs(20);
const KEYRING_SERVICE: &str = "dev.grifoquest.app";
const KEYRING_USER: &str = "supabase-session";
/// Renova o token de acesso quando falta menos que isso para vencer (s).
const REFRESH_MARGIN: i64 = 120;

/// O que sobrevive a fechar o app (no cofre do Windows).
#[derive(Debug, Clone, Serialize, Deserialize)]
struct Saved {
    refresh_token: String,
    user_id: String,
    email: String,
}

#[derive(Debug, Clone)]
struct Session {
    saved: Saved,
    access_token: String,
    expires_at: i64,
}

/// Sessão em memória; o `Mutex` assíncrono impede duas renovações com o mesmo token.
#[derive(Default)]
pub struct AccountState(Mutex<Option<Session>>);

#[derive(Debug, Clone, Serialize, specta::Type)]
pub struct AccountStatus {
    /// Este build tem a nuvem configurada. Falso = esconder tudo de conta e comunidade.
    pub available: bool,
    pub signed_in: bool,
    pub email: Option<String>,
    pub user_id: Option<String>,
    /// Cadastro feito, falta o código que chegou no e-mail (`account_verify_code`).
    pub needs_code: bool,
}

/// Verificação em duas etapas (TOTP: Google Authenticator, Microsoft Authenticator, 2FAS…).
#[derive(Debug, Clone, Serialize, specta::Type)]
pub struct Security {
    /// Tem um autenticador confirmado.
    pub enrolled: bool,
    pub factor_id: Option<String>,
    /// Esta sessão já passou pelo código do autenticador (aal2).
    pub verified: bool,
    /// Tem autenticador mas esta sessão ainda não confirmou o código: o app pede antes de seguir.
    pub needs_code: bool,
}

/// Autenticador novo esperando o primeiro código.
#[derive(Debug, Clone, Serialize, specta::Type)]
pub struct MfaEnrollment {
    pub factor_id: String,
    /// QR em SVG (data URI) para o app autenticador ler.
    pub qr_svg: String,
    /// O mesmo segredo para digitar à mão.
    pub secret: String,
}

/// O que o front precisa para falar com a API (PostgREST) em nome da pessoa.
#[derive(Debug, Clone, Serialize, specta::Type)]
pub struct CloudAccess {
    pub url: String,
    pub key: String,
    pub token: String,
    pub user_id: String,
    /// Segundos Unix em que o token vence.
    pub expires_at: f64,
}

/// Assinatura de quem está logado (lida do servidor: `my_plan`).
#[derive(Debug, Clone, Serialize, Deserialize, specta::Type)]
pub struct Plan {
    /// Comunidade, backup e IA na nuvem liberados.
    pub active: bool,
    /// Selo: escudeiro | ancestral.
    pub plan: Option<String>,
    /// Plano comprado: escudeiro_mensal | escudeiro_anual | ancestral.
    #[serde(default)]
    pub plan_id: Option<String>,
    /// trial | active | grace | canceled | expired
    pub status: Option<String>,
    /// ISO 8601, fim do período pago (ou do teste grátis).
    pub current_period_end: Option<String>,
    #[serde(default)]
    pub trial: bool,
    /// Selo de fundador (permanente).
    #[serde(default)]
    pub fundador: bool,
    /// Moedas disponíveis (saldo − reservas abertas).
    #[serde(default)]
    pub saldo_moedas: i32,
    /// Cancelou: o acesso vai até `current_period_end` e não cobra de novo.
    #[serde(default)]
    pub cancela_no_fim: bool,
    /// Anual/fundador (Pix ou cartão, sem cobrança automática): o app lembra de renovar.
    #[serde(default)]
    pub pagamento_unico: bool,
    /// Plano da renovação (o fundador renova como escudeiro_anual).
    #[serde(default)]
    pub renova_como: Option<String>,
    /// A pessoa ainda pode ativar o teste grátis (uma vez por conta).
    #[serde(default)]
    pub trial_disponivel: bool,
    /// Moedas que o período atual dá (barra de uso: gastas = isto − saldo).
    #[serde(default)]
    pub moedas_periodo: i32,
    /// ISO 8601: quando o período atual começou.
    #[serde(default)]
    pub periodo_inicio: Option<String>,
}

/// Aviso do dev para todos que usam o app (popup ao abrir).
#[derive(Debug, Clone, Serialize, Deserialize, specta::Type)]
pub struct Announcement {
    pub id: String,
    pub title: String,
    pub body: String,
    /// info | update | warning
    pub kind: String,
    pub created_at: String,
}

/// Avisos ativos, mais novo primeiro. Não precisa de conta (lidos com a chave publicável).
pub async fn announcements() -> AppResult<Vec<Announcement>> {
    if !ENABLED {
        return Ok(Vec::new());
    }
    let res = sys::http()
        .get(format!("{URL}/rest/v1/announcements?select=id,title,body,kind,created_at&order=created_at.desc&limit=5"))
        .timeout(TIMEOUT)
        .header("apikey", KEY)
        .send()
        .await
        .map_err(|e| AppError::Invalid(format!("Sem conexão com a nuvem: {e}")))?;
    let status = res.status();
    let text = res.text().await?;
    if !status.is_success() {
        return Err(AppError::Invalid(format!("Avisos ({status}): {}", crate::domain::text::head(&text, 200))));
    }
    Ok(serde_json::from_str(&text)?)
}

/// RPC do servidor com a chave publicável; com `token`, vai como a pessoa logada.
async fn public_rpc(token: Option<&str>, name: &str, body: Value) -> AppResult<String> {
    configured()?;
    let mut req = sys::http().post(format!("{URL}/rest/v1/rpc/{name}")).timeout(TIMEOUT).header("apikey", KEY).json(&body);
    if let Some(t) = token {
        req = req.bearer_auth(t);
    }
    let res = req.send().await.map_err(|e| AppError::Invalid(format!("Sem conexão com a nuvem: {e}")))?;
    let status = res.status();
    let text = res.text().await?;
    if !status.is_success() {
        return Err(AppError::Invalid(format!("Nuvem ({status}): {}", crate::domain::text::head(&text, 200))));
    }
    Ok(text)
}

/// O @ da comunidade está livre? (no cadastro, antes de existir conta)
pub async fn handle_available(token: Option<&str>, handle: &str) -> AppResult<bool> {
    let text = public_rpc(token, "handle_available", json!({ "p_handle": handle })).await?;
    Ok(serde_json::from_str::<Option<bool>>(&text)?.unwrap_or(false))
}

/// Plano à venda (preço e moedas do servidor).
#[derive(Debug, Clone, Serialize, Deserialize, specta::Type)]
pub struct PlanForSale {
    pub id: String,
    pub nome: String,
    pub preco_centavos: i32,
    /// mensal | anual | fundador
    pub periodo: String,
    pub moedas_mes: i32,
    /// Só no fundador: vagas que dá para comprar agora.
    #[serde(default)]
    pub vagas: Option<i32>,
    #[serde(default)]
    pub renova_como: Option<String>,
    #[serde(default)]
    pub renova_preco_centavos: Option<i32>,
}

/// O que o app oferece, com ou sem conta: teste grátis, planos e o aviso do beta (tudo do servidor,
/// muda sem versão nova).
#[derive(Debug, Clone, Serialize, Deserialize, specta::Type)]
pub struct CloudOffer {
    pub teste_dias: i32,
    pub teste_moedas: i32,
    pub aviso_beta: String,
    pub planos: Vec<PlanForSale>,
}

pub async fn offer(token: Option<&str>) -> AppResult<CloudOffer> {
    let text = public_rpc(token, "public_offer", json!({})).await?;
    Ok(serde_json::from_str(&text)?)
}

/// Conta que a pessoa viu o aviso (uma vez por conta, ou por aparelho sem conta).
pub async fn announcement_seen(token: Option<&str>, id: &str, device: &str) -> AppResult<()> {
    public_rpc(token, "announcement_seen", json!({ "p_id": id, "p_device": device })).await.map(|_| ())
}

fn now() -> i64 {
    SystemTime::now().duration_since(UNIX_EPOCH).map_or(0, |d| d.as_secs() as i64)
}

fn needs_refresh(expires_at: i64, now: i64) -> bool {
    expires_at - now < REFRESH_MARGIN
}

/// Erro claro fora da versão Cloud (comandos que só fazem sentido com a nuvem).
pub fn require() -> AppResult<()> {
    configured()
}

fn configured() -> AppResult<()> {
    if !ENABLED {
        return Err(AppError::Invalid("A nuvem não está configurada neste build do Grifo Quest.".into()));
    }
    Ok(())
}

/// E-mail aparado e em minúsculas; recusa o que nem parece e-mail.
fn normalize_email(email: &str) -> AppResult<String> {
    let e = email.trim().to_lowercase();
    let ok = match e.split_once('@') {
        Some((user, host)) => !user.is_empty() && host.contains('.') && !host.starts_with('.') && !host.ends_with('.') && !e.contains(char::is_whitespace),
        None => false,
    };
    if ok { Ok(e) } else { Err(AppError::Invalid("Esse e-mail não parece certo.".into())) }
}

/// Senha nova: 8 a 72 caracteres (72 é o limite do bcrypt do Supabase), com maiúscula, minúscula e
/// número (as mesmas regras da tela de cadastro, `src/lib/signup.ts`).
fn check_new_password(p: &str) -> AppResult<()> {
    let n = p.chars().count();
    if n < 8 {
        return Err(AppError::Invalid("A senha precisa de pelo menos 8 caracteres.".into()));
    }
    if p.len() > 72 {
        return Err(AppError::Invalid("A senha pode ter no máximo 72 caracteres.".into()));
    }
    if !p.chars().any(char::is_uppercase) || !p.chars().any(char::is_lowercase) || !p.chars().any(|c| c.is_ascii_digit()) {
        return Err(AppError::Invalid("Use letra maiúscula, minúscula e número na senha.".into()));
    }
    Ok(())
}

/// Só os dígitos do código (a pessoa pode colar "123 456").
fn normalize_code(code: &str) -> AppResult<String> {
    let c: String = code.chars().filter(char::is_ascii_digit).collect();
    if (6..=10).contains(&c.len()) { Ok(c) } else { Err(AppError::Invalid("O código tem 6 dígitos.".into())) }
}

/// Mensagem em português para os erros do Supabase Auth (`error_code`/`code`, `msg`/`error_description`).
fn auth_error(status: u16, body: &str) -> AppError {
    let v: Value = serde_json::from_str(body).unwrap_or(Value::Null);
    let code = v.get("error_code").or_else(|| v.get("error")).and_then(Value::as_str).unwrap_or_default();
    let text = match code {
        "otp_expired" => "Código errado ou vencido. Peça um novo.".to_string(),
        "over_email_send_rate_limit" | "over_request_rate_limit" => "Muitos pedidos seguidos. Espere um pouco e tente de novo.".to_string(),
        "email_address_invalid" => "Esse e-mail não foi aceito.".to_string(),
        "refresh_token_not_found" | "refresh_token_already_used" | "session_expired" | "session_not_found" | "invalid_grant" => {
            "Sua sessão expirou. Entre de novo.".to_string()
        }
        "user_banned" => "Esta conta está suspensa.".to_string(),
        "invalid_credentials" => "E-mail ou senha errados.".to_string(),
        "user_already_exists" | "email_exists" => "Já existe uma conta com esse e-mail. Entre com a senha ou com o Google.".to_string(),
        "weak_password" => "Senha fraca. Use pelo menos 8 caracteres, com letras e números.".to_string(),
        "signup_disabled" => "Criar conta está desligado no momento.".to_string(),
        "email_not_confirmed" => "Este e-mail ainda não foi confirmado.".to_string(),
        _ => {
            let msg = ["msg", "error_description", "message"].iter().find_map(|k| v.get(*k).and_then(Value::as_str)).unwrap_or(body);
            format!("Conta ({status}): {}", crate::domain::text::head(msg, 200))
        }
    };
    AppError::Invalid(text)
}

/// Erro que significa "esta sessão não volta mais" (apagar do cofre), e não falta de internet.
fn session_dead(e: &AppError) -> bool {
    matches!(e, AppError::Invalid(m) if m.starts_with("Sua sessão expirou"))
}

async fn auth_post(path: &str, body: Value, bearer: Option<&str>) -> AppResult<Value> {
    configured()?;
    let mut req = sys::http().post(format!("{URL}/auth/v1/{path}")).timeout(TIMEOUT).header("apikey", KEY).json(&body);
    if let Some(t) = bearer {
        req = req.bearer_auth(t);
    }
    let res = req.send().await.map_err(|e| AppError::Invalid(format!("Sem conexão com a comunidade: {e}")))?;
    let status = res.status();
    let text = res.text().await?;
    if !status.is_success() {
        return Err(auth_error(status.as_u16(), &text));
    }
    Ok(if text.trim().is_empty() { Value::Null } else { serde_json::from_str(&text)? })
}

/// Resposta de `verify`/`token` → sessão.
fn session_of(v: &Value) -> AppResult<Session> {
    let s = |k: &str| v.get(k).and_then(Value::as_str).map(str::to_string);
    let bad = || AppError::Invalid("Resposta inesperada do servidor de contas.".into());
    let access_token = s("access_token").ok_or_else(bad)?;
    let refresh_token = s("refresh_token").ok_or_else(bad)?;
    let expires_at = v
        .get("expires_at")
        .and_then(Value::as_i64)
        .or_else(|| v.get("expires_in").and_then(Value::as_i64).map(|n| now() + n))
        .ok_or_else(bad)?;
    let user = v.get("user").ok_or_else(bad)?;
    let user_id = user.get("id").and_then(Value::as_str).ok_or_else(bad)?.to_string();
    let email = user.get("email").and_then(Value::as_str).unwrap_or_default().to_string();
    Ok(Session { saved: Saved { refresh_token, user_id, email }, access_token, expires_at })
}

fn keyring_error(e: keyring::Error) -> AppError {
    AppError::Invalid(format!("Cofre de credenciais do Windows: {e}"))
}

fn entry() -> AppResult<keyring::Entry> {
    keyring::Entry::new(KEYRING_SERVICE, KEYRING_USER).map_err(keyring_error)
}

fn load_saved() -> AppResult<Option<Saved>> {
    match entry()?.get_password() {
        // conteúdo ilegível = como se não houvesse sessão (a pessoa entra de novo)
        Ok(s) => Ok(serde_json::from_str(&s).ok()),
        Err(keyring::Error::NoEntry) => Ok(None),
        Err(e) => Err(keyring_error(e)),
    }
}

fn store(saved: &Saved) -> AppResult<()> {
    entry()?.set_password(&serde_json::to_string(saved)?).map_err(keyring_error)
}

fn forget() -> AppResult<()> {
    match entry()?.delete_credential() {
        Ok(()) | Err(keyring::Error::NoEntry) => Ok(()),
        Err(e) => Err(keyring_error(e)),
    }
}

async fn refresh(saved: &Saved) -> AppResult<Session> {
    let v = auth_post("token?grant_type=refresh_token", json!({ "refresh_token": saved.refresh_token }), None).await?;
    let s = session_of(&v)?;
    // o Supabase troca o token de renovação a cada uso: o antigo deixa de valer
    store(&s.saved)?;
    Ok(s)
}

impl AccountState {
    pub async fn status(&self) -> AppResult<AccountStatus> {
        if !ENABLED {
            return Ok(AccountStatus { available: false, signed_in: false, email: None, user_id: None, needs_code: false });
        }
        let saved = match self.0.lock().await.as_ref() {
            Some(s) => Some(s.saved.clone()),
            None => load_saved()?,
        };
        Ok(AccountStatus {
            available: true,
            signed_in: saved.is_some(),
            email: saved.as_ref().map(|s| s.email.clone()),
            user_id: saved.map(|s| s.user_id),
            needs_code: false,
        })
    }

    /// Envia o código para o e-mail (cria a conta se for a primeira vez).
    pub async fn send_code(email: &str) -> AppResult<()> {
        let email = normalize_email(email)?;
        auth_post("otp", json!({ "email": email, "create_user": true }), None).await?;
        Ok(())
    }

    pub async fn verify(&self, email: &str, code: &str) -> AppResult<AccountStatus> {
        let email = normalize_email(email)?;
        let code = normalize_code(code)?;
        let v = auth_post("verify", json!({ "type": "email", "email": email, "token": code }), None).await?;
        self.start(session_of(&v)?).await
    }

    /// Criar conta com e-mail e senha. Com "Confirm email" ligado no Supabase (o e-mail precisa ser da
    /// pessoa), a conta nasce sem sessão e o servidor manda um código de 6 dígitos: `needs_code` = true e
    /// o app pede o código (`verify`). Sem confirmação no servidor, entra na hora.
    pub async fn sign_up_password(&self, email: &str, password: &str) -> AppResult<AccountStatus> {
        let email = normalize_email(email)?;
        check_new_password(password)?;
        let v = auth_post("signup", json!({ "email": email, "password": password }), None).await?;
        if v.get("access_token").is_none() {
            return Ok(AccountStatus {
                available: true,
                signed_in: false,
                email: Some(email),
                user_id: None,
                needs_code: true,
            });
        }
        self.start(session_of(&v)?).await
    }

    /// Manda de novo o código de confirmação do cadastro.
    pub async fn resend_signup(email: &str) -> AppResult<()> {
        let email = normalize_email(email)?;
        auth_post("resend", json!({ "type": "signup", "email": email }), None).await?;
        Ok(())
    }

    /// Entrar com e-mail e senha.
    pub async fn sign_in_password(&self, email: &str, password: &str) -> AppResult<AccountStatus> {
        let email = normalize_email(email)?;
        if password.is_empty() {
            return Err(AppError::Invalid("Digite a senha.".into()));
        }
        let v = auth_post("token?grant_type=password", json!({ "email": email, "password": password }), None).await?;
        self.start(session_of(&v)?).await
    }

    async fn start(&self, s: Session) -> AppResult<AccountStatus> {
        store(&s.saved)?;
        *self.0.lock().await = Some(s);
        crate::ai::forget_available();
        let status = self.status().await;
        self.touch_last_seen().await;
        status
    }

    /// "Visto hoje" para a retenção por turma (o servidor grava no máximo uma vez por dia).
    pub async fn touch_last_seen(&self) {
        let Ok(a) = self.access().await else { return };
        let res = sys::http()
            .post(format!("{URL}/rest/v1/rpc/touch_last_seen"))
            .timeout(TIMEOUT)
            .header("apikey", KEY)
            .bearer_auth(&a.token)
            .json(&json!({}))
            .send()
            .await;
        if let Err(e) = res.and_then(reqwest::Response::error_for_status) {
            eprintln!("visto por último: {e}");
        }
    }

    /// Token válido para a API, renovando se preciso.
    pub async fn access(&self) -> AppResult<CloudAccess> {
        configured()?;
        let mut guard = self.0.lock().await;
        let current = match guard.take() {
            Some(s) if !needs_refresh(s.expires_at, now()) => s,
            other => {
                let saved = match other {
                    Some(s) => s.saved,
                    None => load_saved()?.ok_or_else(|| AppError::Invalid("Entre na sua conta para usar a comunidade.".into()))?,
                };
                match refresh(&saved).await {
                    Ok(s) => s,
                    Err(e) => {
                        if session_dead(&e) {
                            forget()?;
                        }
                        return Err(e);
                    }
                }
            }
        };
        let access = CloudAccess {
            url: URL.into(),
            key: KEY.into(),
            token: current.access_token.clone(),
            user_id: current.saved.user_id.clone(),
            expires_at: current.expires_at as f64,
        };
        *guard = Some(current);
        Ok(access)
    }

    /// Plano da conta (o servidor decide; o app só mostra).
    pub async fn plan(&self) -> AppResult<Plan> {
        let a = self.access().await?;
        let res = sys::http()
            .post(format!("{URL}/rest/v1/rpc/my_plan"))
            .timeout(TIMEOUT)
            .header("apikey", KEY)
            .bearer_auth(&a.token)
            .json(&json!({}))
            .send()
            .await
            .map_err(|e| AppError::Invalid(format!("Sem conexão com a nuvem: {e}")))?;
        let status = res.status();
        let text = res.text().await?;
        if status.as_u16() == 404 {
            return Err(AppError::Invalid("A nuvem ainda não está pronta: falta aplicar a migração do grifo-cloud no Supabase.".into()));
        }
        if !status.is_success() {
            return Err(auth_error(status.as_u16(), &text));
        }
        Ok(serde_json::from_str(&text)?)
    }

    /// Sai da conta neste PC (e avisa o servidor, se der).
    pub async fn sign_out(&self) -> AppResult<()> {
        if !ENABLED {
            return Ok(());
        }
        let session = self.0.lock().await.take();
        if let Some(s) = session {
            // sem internet a sessão expira sozinha no servidor; aqui ela some de qualquer jeito
            let _ = auth_post("logout?scope=local", Value::Null, Some(&s.access_token)).await;
        }
        crate::ai::forget_available();
        forget()
    }
}

// ---------------------------------------------------------------------------------------------
// Verificação em duas etapas (TOTP do Supabase Auth). Com autenticador confirmado, entrar com senha ou
// Google dá uma sessão aal1; o app pede o código e troca por uma aal2 (o admin só abre com aal2).
// ---------------------------------------------------------------------------------------------

/// Uma claim do JWT de acesso (só leitura do payload; quem valida é o servidor).
fn jwt_claim(token: &str, claim: &str) -> Option<String> {
    use base64::Engine;
    let payload = token.split('.').nth(1)?;
    let bytes = base64::engine::general_purpose::URL_SAFE_NO_PAD
        .decode(payload.trim_end_matches('='))
        .ok()?;
    let v: Value = serde_json::from_slice(&bytes).ok()?;
    v.get(claim).and_then(Value::as_str).map(str::to_string)
}

/// Pedido ao Auth com qualquer método (GET de usuário, DELETE de fator).
async fn auth_call(
    method: reqwest::Method,
    path: &str,
    body: Option<Value>,
    bearer: &str,
) -> AppResult<Value> {
    configured()?;
    let mut req = sys::http()
        .request(method, format!("{URL}/auth/v1/{path}"))
        .timeout(TIMEOUT)
        .header("apikey", KEY)
        .bearer_auth(bearer);
    if let Some(b) = body {
        req = req.json(&b);
    }
    let res = req
        .send()
        .await
        .map_err(|e| AppError::Invalid(format!("Sem conexão com a nuvem: {e}")))?;
    let status = res.status();
    let text = res.text().await?;
    if !status.is_success() {
        return Err(mfa_error(status.as_u16(), &text));
    }
    Ok(if text.trim().is_empty() {
        Value::Null
    } else {
        serde_json::from_str(&text)?
    })
}

/// Erros do TOTP em português (os outros seguem `auth_error`).
fn mfa_error(status: u16, body: &str) -> AppError {
    let v: Value = serde_json::from_str(body).unwrap_or(Value::Null);
    let code = v
        .get("error_code")
        .and_then(Value::as_str)
        .unwrap_or_default();
    match code {
        "mfa_verification_failed" | "mfa_challenge_expired" => AppError::Invalid(
            "Código errado ou vencido. Confira a hora do celular e tente o código novo.".into(),
        ),
        "insufficient_aal" => AppError::Invalid("Confirme o código do autenticador antes.".into()),
        "mfa_totp_enroll_not_enabled" | "mfa_totp_verify_not_enabled" => {
            AppError::Invalid("A verificação em duas etapas está desligada no servidor.".into())
        }
        "too_many_enrolled_mfa_factors" => AppError::Invalid(
            "Já existe um autenticador nesta conta. Desative o antigo primeiro.".into(),
        ),
        _ => auth_error(status, body),
    }
}

/// QR do `otpauth://` desenhado aqui, como SVG em base64: o `qr_code` do Supabase vem como SVG cru
/// numa URL `data:` que o WebView não desenha.
fn qr_data_uri(uri: &str) -> AppResult<String> {
    use base64::Engine;
    let code = qrcode::QrCode::new(uri.as_bytes()).map_err(|e| AppError::Invalid(format!("QR do autenticador: {e}")))?;
    let svg = code.render::<qrcode::render::svg::Color<'_>>().min_dimensions(200, 200).quiet_zone(true).build();
    Ok(format!("data:image/svg+xml;base64,{}", base64::engine::general_purpose::STANDARD.encode(svg)))
}

/// Fatores TOTP: (id, confirmado).
fn totp_factors(user: &Value) -> Vec<(String, bool)> {
    user.get("factors")
        .and_then(Value::as_array)
        .map(|fs| {
            fs.iter()
                .filter(|f| f.get("factor_type").and_then(Value::as_str) == Some("totp"))
                .filter_map(|f| {
                    Some((
                        f.get("id")?.as_str()?.to_string(),
                        f.get("status").and_then(Value::as_str) == Some("verified"),
                    ))
                })
                .collect()
        })
        .unwrap_or_default()
}

fn security_of(user: &Value, token: &str) -> Security {
    let factor = totp_factors(user)
        .into_iter()
        .find(|(_, ok)| *ok)
        .map(|(id, _)| id);
    let verified = jwt_claim(token, "aal").as_deref() == Some("aal2");
    Security {
        enrolled: factor.is_some(),
        needs_code: factor.is_some() && !verified,
        factor_id: factor,
        verified,
    }
}

/// `{acao, …}` para a Edge Function `conta` (exportar dados, excluir conta).
async fn conta_call(token: &str, body: Value) -> AppResult<Value> {
    configured()?;
    let res = sys::http()
        .post(format!("{URL}/functions/v1/conta"))
        .timeout(Duration::from_secs(90))
        .header("apikey", KEY)
        .bearer_auth(token)
        .json(&body)
        .send()
        .await
        .map_err(|e| AppError::Invalid(format!("Sem conexão com a nuvem: {e}")))?;
    let status = res.status();
    let text = res.text().await?;
    let v: Value = serde_json::from_str(&text).unwrap_or(Value::Null);
    if !status.is_success() {
        let msg = v
            .get("mensagem")
            .and_then(Value::as_str)
            .map(str::to_string)
            .unwrap_or_else(|| {
                format!(
                    "Nuvem ({status}): {}",
                    crate::domain::text::head(&text, 200)
                )
            });
        return Err(AppError::Invalid(msg));
    }
    Ok(v)
}

impl AccountState {
    /// Troca a sessão da memória e do cofre (depois do código do autenticador).
    async fn replace(&self, s: Session) -> AppResult<()> {
        store(&s.saved)?;
        *self.0.lock().await = Some(s);
        Ok(())
    }

    pub async fn security(&self) -> AppResult<Security> {
        let a = self.access().await?;
        let user = auth_call(reqwest::Method::GET, "user", None, &a.token).await?;
        Ok(security_of(&user, &a.token))
    }

    /// Começa a ligar o autenticador: devolve o QR. Só vale depois do primeiro código (`mfa_verify`).
    pub async fn mfa_enroll(&self) -> AppResult<MfaEnrollment> {
        let a = self.access().await?;
        let user = auth_call(reqwest::Method::GET, "user", None, &a.token).await?;
        // tentativa anterior abandonada (QR que nunca recebeu código) atrapalha a nova
        for (id, ok) in totp_factors(&user) {
            if !ok {
                let _ = auth_call(
                    reqwest::Method::DELETE,
                    &format!("factors/{id}"),
                    None,
                    &a.token,
                )
                .await;
            }
        }
        let v = auth_call(
            reqwest::Method::POST,
            "factors",
            Some(json!({ "factor_type": "totp", "issuer": "Grifo Quest", "friendly_name": format!("Grifo Quest {}", now()) })),
            &a.token,
        )
        .await?;
        let s = |p: &str| v.pointer(p).and_then(Value::as_str).map(str::to_string);
        let bad = || AppError::Invalid("Resposta inesperada ao ligar o autenticador.".into());
        Ok(MfaEnrollment {
            factor_id: s("/id").ok_or_else(bad)?,
            qr_svg: qr_data_uri(&s("/totp/uri").ok_or_else(bad)?)?,
            secret: s("/totp/secret").ok_or_else(bad)?,
        })
    }

    /// Confere o código de 6 dígitos (ao ligar ou ao entrar) e passa a sessão para aal2.
    pub async fn mfa_verify(&self, factor_id: &str, code: &str) -> AppResult<Security> {
        let code: String = code.chars().filter(char::is_ascii_digit).collect();
        if code.len() != 6 {
            return Err(AppError::Invalid(
                "O código do autenticador tem 6 dígitos.".into(),
            ));
        }
        if !factor_id.chars().all(|c| c.is_ascii_hexdigit() || c == '-') {
            return Err(AppError::Invalid("Autenticador inválido.".into()));
        }
        let a = self.access().await?;
        let ch = auth_call(
            reqwest::Method::POST,
            &format!("factors/{factor_id}/challenge"),
            Some(json!({})),
            &a.token,
        )
        .await?;
        let challenge = ch
            .get("id")
            .and_then(Value::as_str)
            .ok_or_else(|| AppError::Invalid("Resposta inesperada do autenticador.".into()))?;
        let v = auth_call(
            reqwest::Method::POST,
            &format!("factors/{factor_id}/verify"),
            Some(json!({ "challenge_id": challenge, "code": code })),
            &a.token,
        )
        .await?;
        let s = session_of(&v)?;
        let token = s.access_token.clone();
        self.replace(s).await?;
        let user = auth_call(reqwest::Method::GET, "user", None, &token).await?;
        Ok(security_of(&user, &token))
    }

    /// Desliga o autenticador (pede a sessão aal2: o código já confirmado nesta sessão).
    pub async fn mfa_disable(&self, factor_id: &str) -> AppResult<Security> {
        if !factor_id.chars().all(|c| c.is_ascii_hexdigit() || c == '-') {
            return Err(AppError::Invalid("Autenticador inválido.".into()));
        }
        let a = self.access().await?;
        auth_call(
            reqwest::Method::DELETE,
            &format!("factors/{factor_id}"),
            None,
            &a.token,
        )
        .await?;
        // a sessão antiga ainda diz aal2: renova para refletir
        let saved = self.0.lock().await.as_ref().map(|s| s.saved.clone());
        if let Some(saved) = saved {
            let s = refresh(&saved).await?;
            *self.0.lock().await = Some(s);
        }
        self.security().await
    }

    /// Tudo o que a nuvem guarda da pessoa, em JSON (LGPD art. 18, II e V).
    pub async fn export_data(&self) -> AppResult<Value> {
        let a = self.access().await?;
        conta_call(&a.token, json!({ "acao": "exportar" })).await
    }

    /// Exclui a conta na nuvem (assinatura cancelada, arquivos e dados apagados) e sai neste PC.
    /// Os estudos no PC (`grifo.db`) continuam: são da pessoa.
    pub async fn delete_account(&self, confirm: &str) -> AppResult<()> {
        let a = self.access().await?;
        conta_call(&a.token, json!({ "acao": "excluir", "confirmar": confirm })).await?;
        *self.0.lock().await = None;
        crate::ai::forget_available();
        forget()
    }
}

// ---------------------------------------------------------------------------------------------
// Entrar com o Google (OAuth com PKCE). O app abre o navegador da pessoa; o Google volta para o
// Supabase, que redireciona para um servidorzinho local temporário em 127.0.0.1 (porta livre) com um
// código de uso único; o app troca esse código + o verificador PKCE pela sessão. Nenhum segredo no app.
// ---------------------------------------------------------------------------------------------

/// Quanto tempo esperar a pessoa terminar no navegador.
const GOOGLE_WAIT: Duration = Duration::from_secs(180);

/// Desafio PKCE (S256): base64url sem preenchimento do SHA-256 do verificador.
fn pkce_challenge(verifier: &str) -> String {
    use base64::Engine;
    use sha2::Digest;
    base64::engine::general_purpose::URL_SAFE_NO_PAD.encode(sha2::Sha256::digest(verifier.as_bytes()))
}

/// Verificador PKCE: 64 caracteres aleatórios (hex de dois UUID v4).
fn pkce_verifier() -> String {
    format!("{}{}", uuid::Uuid::new_v4().simple(), uuid::Uuid::new_v4().simple())
}

fn authorize_url(base: &str, redirect: &str, challenge: &str) -> String {
    let enc = |s: &str| s.bytes().map(|b| if b.is_ascii_alphanumeric() || b"-._~".contains(&b) { (b as char).to_string() } else { format!("%{b:02X}") }).collect::<String>();
    format!("{base}/auth/v1/authorize?provider=google&redirect_to={}&code_challenge={challenge}&code_challenge_method=s256", enc(redirect))
}

/// `%XX` e `+` de um valor da query string.
fn url_decode(s: &str) -> String {
    let bytes = s.as_bytes();
    let mut out = Vec::with_capacity(bytes.len());
    let mut i = 0;
    while i < bytes.len() {
        match bytes[i] {
            b'%' if i + 3 <= bytes.len() => match std::str::from_utf8(&bytes[i + 1..i + 3]).ok().and_then(|h| u8::from_str_radix(h, 16).ok()) {
                Some(b) => {
                    out.push(b);
                    i += 3;
                }
                None => {
                    out.push(b'%');
                    i += 1;
                }
            },
            b'+' => {
                out.push(b' ');
                i += 1;
            }
            b => {
                out.push(b);
                i += 1;
            }
        }
    }
    String::from_utf8_lossy(&out).into_owned()
}

/// Lê a primeira linha do pedido HTTP da volta (`GET /callback?code=…`): o código, ou o erro do provedor.
fn parse_callback(request_line: &str) -> Result<String, String> {
    let path = request_line.split_whitespace().nth(1).unwrap_or_default();
    let query = path.split_once('?').map(|(_, q)| q).unwrap_or_default();
    let mut code = None;
    let mut error = None;
    for pair in query.split('&') {
        let (k, v) = pair.split_once('=').unwrap_or((pair, ""));
        match k {
            "code" if !v.is_empty() => code = Some(url_decode(v)),
            "error_description" => error = Some(url_decode(v)),
            "error" if error.is_none() => error = Some(url_decode(v)),
            _ => {}
        }
    }
    match (code, error) {
        (Some(c), _) => Ok(c),
        (None, Some(e)) => Err(e),
        (None, None) => Err("O Google não devolveu o código de entrada.".into()),
    }
}

/// Página que a pessoa vê no navegador depois de entrar.
fn callback_page(ok: bool) -> String {
    let (title, text) = if ok {
        ("Pronto!", "Você entrou no Grifo Quest. Pode fechar esta aba e voltar ao app.")
    } else {
        ("Não deu certo", "O login com o Google foi cancelado ou falhou. Volte ao app e tente de novo.")
    };
    let body = format!(
        "<!doctype html><html lang=\"pt-BR\"><meta charset=\"utf-8\"><title>Grifo Quest</title><body style=\"font-family:Segoe UI,sans-serif;background:#F4F1EA;color:#1F2933;display:grid;place-items:center;height:100vh;margin:0\"><div style=\"text-align:center\"><h1 style=\"color:#243B53\">{title}</h1><p>{text}</p></div></body></html>"
    );
    format!("HTTP/1.1 200 OK\r\ncontent-type: text/html; charset=utf-8\r\ncontent-length: {}\r\nconnection: close\r\n\r\n{body}", body.len())
}

/// Espera a volta do navegador no servidor local e devolve o código (ou o erro).
async fn wait_callback(listener: tokio::net::TcpListener) -> AppResult<String> {
    use tokio::io::{AsyncReadExt, AsyncWriteExt};
    let fut = async {
        loop {
            let (mut sock, _) = listener.accept().await?;
            let mut buf = vec![0u8; 8192];
            let n = sock.read(&mut buf).await.unwrap_or(0);
            let text = String::from_utf8_lossy(&buf[..n]).to_string();
            let line = text.lines().next().unwrap_or_default().to_string();
            // o navegador também pede /favicon.ico: só a volta interessa
            if !line.contains("/callback") {
                let _ = sock.write_all(b"HTTP/1.1 404 Not Found\r\ncontent-length: 0\r\nconnection: close\r\n\r\n").await;
                continue;
            }
            let result = parse_callback(&line);
            let _ = sock.write_all(callback_page(result.is_ok()).as_bytes()).await;
            return Ok::<_, std::io::Error>(result);
        }
    };
    match tokio::time::timeout(GOOGLE_WAIT, fut).await {
        Err(_) => Err(AppError::Invalid("O login com o Google demorou demais. Tente de novo.".into())),
        Ok(Err(e)) => Err(AppError::Invalid(format!("Não consegui receber a volta do navegador: {e}"))),
        Ok(Ok(Err(e))) => Err(AppError::Invalid(format!("Login com o Google: {e}"))),
        Ok(Ok(Ok(code))) => Ok(code),
    }
}

impl AccountState {
    /// Entra (ou cria a conta) com o Google pelo navegador da pessoa.
    pub async fn sign_in_google(&self, app: &tauri::AppHandle) -> AppResult<AccountStatus> {
        use tauri_plugin_opener::OpenerExt;
        configured()?;
        let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await?;
        let port = listener.local_addr()?.port();
        let verifier = pkce_verifier();
        let url = authorize_url(URL, &format!("http://127.0.0.1:{port}/callback"), &pkce_challenge(&verifier));
        app.opener().open_url(url, None::<&str>).map_err(|e| AppError::Invalid(format!("Não consegui abrir o navegador: {e}")))?;
        let code = wait_callback(listener).await?;
        let v = auth_post("token?grant_type=pkce", json!({ "auth_code": code, "code_verifier": verifier }), None).await?;
        self.start(session_of(&v)?).await
    }
}

/// "Visto por último" ao abrir o app logado e a cada 6 h (quem deixa o app aberto na bandeja por dias).
pub fn spawn_presence(app: tauri::AppHandle) {
    use tauri::Manager;
    if !ENABLED {
        return;
    }
    tauri::async_runtime::spawn(async move {
        tokio::time::sleep(Duration::from_secs(30)).await;
        loop {
            let state = app.state::<AccountState>();
            if matches!(state.status().await, Ok(s) if s.signed_in) {
                state.touch_last_seen().await;
            }
            tokio::time::sleep(Duration::from_secs(6 * 3600)).await;
        }
    });
}

#[cfg(test)]
mod mfa_tests {
    use super::*;
    use base64::Engine;

    fn token(aal: &str) -> String {
        let p = base64::engine::general_purpose::URL_SAFE_NO_PAD
            .encode(format!("{{\"sub\":\"u\",\"aal\":\"{aal}\"}}"));
        format!("h.{p}.s")
    }

    #[test]
    fn qr_is_base64_svg() {
        use base64::Engine;
        let uri = qr_data_uri("otpauth://totp/Grifo%20Quest:a@b.com?secret=ZPGTEJAGDN6ZWS3F&issuer=Grifo%20Quest").expect("qr");
        let b64 = uri.strip_prefix("data:image/svg+xml;base64,").expect("prefixo");
        let svg = String::from_utf8(base64::engine::general_purpose::STANDARD.decode(b64).expect("base64")).expect("utf8");
        assert!(svg.contains("<svg") && svg.contains("</svg>"));
    }

    #[test]
    fn aal_from_jwt() {
        assert_eq!(jwt_claim(&token("aal2"), "aal").as_deref(), Some("aal2"));
        assert_eq!(jwt_claim("lixo", "aal"), None);
    }

    #[test]
    fn security_needs_code_only_with_verified_factor_on_aal1() {
        let user = json!({ "factors": [
            { "id": "f-old", "factor_type": "totp", "status": "unverified" },
            { "id": "f-1", "factor_type": "totp", "status": "verified" },
            { "id": "p-1", "factor_type": "phone", "status": "verified" }
        ] });
        let s = security_of(&user, &token("aal1"));
        assert!(s.enrolled && s.needs_code && !s.verified);
        assert_eq!(s.factor_id.as_deref(), Some("f-1"));
        let s = security_of(&user, &token("aal2"));
        assert!(s.enrolled && !s.needs_code && s.verified);
        let none = security_of(&json!({ "factors": [] }), &token("aal1"));
        assert!(!none.enrolled && !none.needs_code);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn pkce_matches_rfc_7636() {
        // conferido à parte: base64url(sha256(verificador)) em Python (hashlib)
        assert_eq!(pkce_challenge("dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk"), "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM");
        let v = pkce_verifier();
        assert_eq!(v.len(), 64);
        assert_ne!(v, pkce_verifier());
    }

    #[test]
    fn google_authorize_url() {
        let u = authorize_url("https://x.supabase.co", "http://127.0.0.1:5123/callback", "abc");
        assert_eq!(u, "https://x.supabase.co/auth/v1/authorize?provider=google&redirect_to=http%3A%2F%2F127.0.0.1%3A5123%2Fcallback&code_challenge=abc&code_challenge_method=s256");
    }

    #[test]
    fn callback_code_or_error() {
        assert_eq!(parse_callback("GET /callback?code=a1b2-c3 HTTP/1.1"), Ok("a1b2-c3".into()));
        assert_eq!(
            parse_callback("GET /callback?error=access_denied&error_description=O+usu%C3%A1rio+cancelou HTTP/1.1"),
            Err("O usuário cancelou".into())
        );
        assert!(parse_callback("GET /callback HTTP/1.1").is_err());
        assert_eq!(url_decode("100%"), "100%");
        assert_eq!(url_decode(""), "");
    }

    #[test]
    fn plan_from_old_and_new_server() {
        // servidor antigo (sem os campos novos) continua lendo
        let old: Plan = serde_json::from_str(r#"{"active":true,"plan":"escudeiro","status":"trialing","current_period_end":null}"#).expect("antigo");
        assert!(old.active && !old.trial && old.saldo_moedas == 0);
        let new: Plan = serde_json::from_str(
            r#"{"active":true,"plan":"escudeiro","plan_id":"escudeiro_mensal","status":"trial","current_period_end":"2026-12-03T00:00:00Z","trial":true,"fundador":false,"saldo_moedas":1498}"#,
        )
        .expect("novo");
        assert_eq!((new.trial, new.saldo_moedas, new.plan_id.as_deref()), (true, 1498, Some("escudeiro_mensal")));
    }

    #[test]
    fn email_is_trimmed_and_checked() {
        assert_eq!(normalize_email("  Ana@Mail.COM ").ok().as_deref(), Some("ana@mail.com"));
        for bad in ["", "ana", "ana@", "@mail.com", "ana@mail", "ana@.com", "a na@mail.com"] {
            assert!(normalize_email(bad).is_err(), "{bad}");
        }
    }

    #[test]
    fn new_password_rules() {
        assert!(check_new_password("Abc12345").is_ok());
        for bad in ["Abc1234", "abcdefgh", "12345678", "abc12345", "ABC12345", &"Aa1".repeat(30)] {
            assert!(check_new_password(bad).is_err(), "{bad}");
        }
        assert!(auth_error(422, r#"{"error_code":"user_already_exists"}"#).to_string().contains("Já existe"));
    }

    #[test]
    fn code_keeps_only_digits() {
        assert_eq!(normalize_code("123 456").ok().as_deref(), Some("123456"));
        assert!(normalize_code("12345").is_err());
    }

    #[test]
    fn refresh_before_expiring() {
        assert!(needs_refresh(1000, 950));
        assert!(!needs_refresh(1000, 500));
    }

    #[test]
    fn auth_errors_in_portuguese() {
        let e = auth_error(403, r#"{"code":403,"error_code":"otp_expired","msg":"Token has expired or is invalid"}"#);
        assert!(e.to_string().contains("Código errado"));
        let e = auth_error(400, r#"{"error":"invalid_grant","error_description":"Invalid Refresh Token"}"#);
        assert!(session_dead(&e));
        assert!(auth_error(400, r#"{"error_code":"invalid_credentials"}"#).to_string().contains("senha"));
        let e = auth_error(500, "boom");
        assert!(e.to_string().contains("boom"));
    }

    #[test]
    fn session_from_response() {
        let v = json!({ "access_token": "a", "refresh_token": "r", "expires_at": 2000, "user": { "id": "u", "email": "e@x.com" } });
        let s = session_of(&v).expect("sessão");
        assert_eq!((s.access_token.as_str(), s.saved.refresh_token.as_str(), s.expires_at), ("a", "r", 2000));
        assert!(session_of(&json!({ "access_token": "a" })).is_err());
    }
}
