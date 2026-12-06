// SPDX-License-Identifier: AGPL-3.0-only
//! IA na nuvem do Grifo: a Edge Function `ai` do Grifo Quest Cloud. Quem cobra, confere plano, saldo e
//! limites é o servidor; aqui só montamos o pedido, mandamos com o token da sessão e um `request_id`
//! (UUID) por pedido, o mesmo em todas as novas tentativas (o servidor nunca cobra duas vezes).
//! O app manda o nível (econômico/caprichado), não o modelo: trocar o modelo não exige versão nova.
//! Uma chamada só, sem pedaços ao vivo (como as outras IAs de nuvem).

use std::time::Duration;

use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
use tauri::{AppHandle, Manager};
use tauri_specta::Event;

use crate::account::{self, AccountState};
use crate::error::{AppError, AppResult};
use crate::settings::{self, UiKey};
use crate::{ollama, sys};

wire_enum! {
    /// Nível escolhido em Configurações → IA (`ui_cloud_model`).
    pub enum CloudLevel {
        Economico = "economico",
        Caprichado = "caprichado",
    }
}

impl CloudLevel {
    pub fn label(self) -> &'static str {
        match self {
            CloudLevel::Economico => "Econômico",
            CloudLevel::Caprichado => "Caprichado",
        }
    }
}

/// Erro da nuvem que pede uma ação da pessoa (o Grifinho avisa com botão).
#[derive(Debug, Clone, Serialize, Deserialize, specta::Type, tauri_specta::Event)]
pub struct CloudAiNotice {
    /// sem_moedas | sem_plano | termos_pendentes | consentimento_pendente | teto_diario | limite_taxa | ia_desligada | nao_autenticado
    pub code: String,
    pub message: String,
    pub level: CloudLevel,
}

/// Saldo depois de uma resposta (o menu atualiza sem perguntar ao servidor).
#[derive(Debug, Clone, Serialize, Deserialize, specta::Type, tauri_specta::Event)]
pub struct CloudCoins {
    pub available: i32,
}

/// Tentativas de novo para falhas passageiras (rede, provedor, pedido ainda respondendo).
const RETRY_DELAYS: [Duration; 2] = [Duration::from_secs(2), Duration::from_secs(5)];
/// O Gemini pode levar ~1 min num lote grande de questões.
const TIMEOUT: Duration = Duration::from_secs(150);

#[derive(Debug, PartialEq)]
pub enum Outcome {
    Ok { text: String, available: Option<i32> },
    Fail { code: String, message: String },
}

#[derive(Deserialize)]
struct Reply {
    texto: String,
    #[serde(default)]
    disponivel: Option<i64>,
}

#[derive(Deserialize)]
struct Failure {
    erro: String,
    #[serde(default)]
    mensagem: Option<String>,
}

/// Vale tentar de novo com o mesmo request_id?
fn retryable(code: &str) -> bool {
    matches!(code, "provedor_falhou" | "em_andamento" | "erro_interno" | "http")
}

/// Mensagem para a pessoa (a do servidor quando ele manda; senão, a nossa).
pub fn friendly(code: &str, server: Option<&str>) -> String {
    let ours = match code {
        "sem_moedas" => "Suas moedas do mês acabaram.",
        "sem_plano" => "A IA na nuvem do Grifo é para quem assina ou está no teste grátis.",
        "termos_pendentes" => "Aceite os termos de uso e a política de privacidade para usar a IA na nuvem do Grifo.",
        "consentimento_pendente" => "Para usar a IA na nuvem do Grifo, permita o envio dos textos ao Google Gemini (Configurações → IA).",
        "teto_diario" => "Limite de uso do dia atingido. Volta amanhã!",
        "limite_taxa" => "Muitos pedidos seguidos. Espere um minuto.",
        "ia_desligada" => "A IA na nuvem do Grifo está desligada no momento. Tente mais tarde ou use outra IA em Configurações → IA.",
        "nao_autenticado" => "Entre na sua conta para usar a IA na nuvem do Grifo.",
        "provedor_falhou" => "A IA na nuvem não respondeu agora. Nada foi cobrado; tente de novo.",
        _ => "A nuvem do Grifo não respondeu. Nada foi cobrado; tente de novo.",
    };
    server.filter(|s| !s.trim().is_empty()).unwrap_or(ours).to_string()
}

/// Um pedido à Edge Function, com novas tentativas usando o mesmo `request_id`.
pub async fn call(http: &reqwest::Client, endpoint: &str, key: &str, token: &str, request_id: &str, body: &Value, delays: &[Duration]) -> AppResult<Outcome> {
    let mut last = Outcome::Fail { code: "http".into(), message: friendly("http", None) };
    for attempt in 0..=delays.len() {
        if attempt > 0 {
            tokio::time::sleep(delays[attempt - 1]).await;
        }
        let res = http
            .post(endpoint)
            .timeout(TIMEOUT)
            .header("apikey", key)
            .bearer_auth(token)
            .header("idempotency-key", request_id)
            .json(body)
            .send()
            .await;
        let res = match res {
            Ok(r) => r,
            Err(e) => {
                last = Outcome::Fail { code: "http".into(), message: format!("Sem conexão com a nuvem do Grifo: {e}") };
                continue;
            }
        };
        let status = res.status();
        let text = res.text().await.unwrap_or_default();
        if status.is_success() {
            let r: Reply = serde_json::from_str(&text).map_err(|e| AppError::Invalid(format!("Resposta inesperada da nuvem do Grifo: {e}")))?;
            let available = r.disponivel.map(|n| n.clamp(0, i64::from(i32::MAX)) as i32);
            return Ok(Outcome::Ok { text: r.texto, available });
        }
        let (code, server) = match serde_json::from_str::<Failure>(&text) {
            Ok(f) => (f.erro, f.mensagem),
            // gateway fora do ar, 5xx sem JSON
            Err(_) => ("http".to_string(), None),
        };
        last = Outcome::Fail { message: friendly(&code, server.as_deref()), code: code.clone() };
        if !retryable(&code) {
            break;
        }
    }
    Ok(last)
}

/// Nível salvo (padrão: econômico).
pub async fn level(app: &AppHandle) -> CloudLevel {
    let pool = app.state::<sqlx::SqlitePool>();
    settings::ui_pref(&pool, UiKey::CloudModel).await.ok().flatten().as_deref().and_then(CloudLevel::parse).unwrap_or(CloudLevel::Economico)
}

/// Responde pela nuvem do Grifo. `task` é uma das tarefas aceitas pelo servidor (questoes, explicar…).
pub async fn complete(app: &AppHandle, task: &str, messages: &[ollama::Msg<'_>], json_only: bool) -> AppResult<String> {
    let level = level(app).await;
    let notice = |code: &str, message: &str| {
        let _ = CloudAiNotice { code: code.into(), message: message.into(), level }.emit(app);
    };
    account::require()?;
    let access = match app.state::<AccountState>().access().await {
        Ok(a) => a,
        Err(e) => {
            let msg = friendly("nao_autenticado", None);
            notice("nao_autenticado", &msg);
            return Err(AppError::Invalid(format!("{msg} ({e})")));
        }
    };
    let body = json!({
        "task": task,
        "model": level.as_str(),
        "json": json_only,
        "messages": messages.iter().map(|m| json!({ "role": m.role, "content": m.content })).collect::<Vec<_>>(),
    });
    let request_id = uuid::Uuid::new_v4().to_string();
    let endpoint = format!("{}/functions/v1/ai", access.url);
    match call(sys::http(), &endpoint, &access.key, &access.token, &request_id, &body, &RETRY_DELAYS).await? {
        Outcome::Ok { text, available } => {
            if let Some(n) = available {
                let _ = CloudCoins { available: n }.emit(app);
            }
            Ok(text)
        }
        Outcome::Fail { code, message } => {
            if matches!(
                code.as_str(),
                "sem_moedas" | "sem_plano" | "termos_pendentes" | "consentimento_pendente" | "teto_diario" | "limite_taxa" | "ia_desligada" | "nao_autenticado"
            ) {
                notice(&code, &message);
            }
            Err(AppError::Invalid(message))
        }
    }
}

// ---------------------------------------------------------------------------------------------
// O que a tela mostra: preços por tarefa e histórico de uso
// ---------------------------------------------------------------------------------------------

#[derive(Debug, Clone, Serialize, specta::Type)]
pub struct CloudEstimate {
    /// Tarefa do servidor (questoes, explicar…).
    pub task: String,
    pub label: String,
    pub economico: Option<i32>,
    pub caprichado: Option<i32>,
}

#[derive(Debug, Clone, Serialize, specta::Type)]
pub struct CloudAiInfo {
    /// Este build tem a nuvem.
    pub available: bool,
    /// Chave geral do servidor (`ia_nuvem_ligada`).
    pub on: bool,
    pub estimates: Vec<CloudEstimate>,
}

#[derive(Debug, Clone, Serialize, Deserialize, specta::Type)]
pub struct CoinUse {
    pub created_at: String,
    pub task: String,
    pub model: String,
    pub moedas: i32,
    pub ok: bool,
}

/// Nome de cada tarefa do servidor na interface, na ordem da tabela.
pub const TASK_LABELS: [(&str, &str); 7] = [
    ("questoes", "Lote de 5 questões"),
    ("explicar", "Explicar melhor"),
    ("tira_duvidas", "Tira-dúvidas (1 mensagem)"),
    ("sala_avaliador_aluno", "Turno da sala de aula"),
    ("resumo", "Resumo e materiais rápidos"),
    ("flashcards", "10 flashcards"),
    ("materias_cargo", "Matérias do edital"),
];

fn estimates_of(v: &Value) -> Vec<CloudEstimate> {
    let get = |task: &str, level: &str| v.pointer(&format!("/estimativas/{task}/{level}")).and_then(Value::as_i64).map(|n| n as i32);
    TASK_LABELS
        .iter()
        .map(|(task, label)| CloudEstimate { task: (*task).into(), label: (*label).into(), economico: get(task, "economico"), caprichado: get(task, "caprichado") })
        .collect()
}

/// Preço de cada tarefa (lido do servidor; não precisa de conta).
pub async fn info() -> AppResult<CloudAiInfo> {
    if !account::ENABLED {
        return Ok(CloudAiInfo { available: false, on: false, estimates: Vec::new() });
    }
    let res = sys::http()
        .post(format!("{}/rest/v1/rpc/ai_public_config", account::URL))
        .timeout(Duration::from_secs(15))
        .header("apikey", account::KEY)
        .json(&json!({}))
        .send()
        .await
        .map_err(|e| AppError::Invalid(format!("Sem conexão com a nuvem: {e}")))?;
    let v: Value = serde_json::from_str(&res.error_for_status()?.text().await?)?;
    Ok(CloudAiInfo { available: true, on: v.get("ligada").and_then(Value::as_bool).unwrap_or(false), estimates: estimates_of(&v) })
}

/// "Problema" numa questão gerada pela nuvem: o servidor conta por modelo (o nível atual decide qual).
pub async fn report_question(app: &AppHandle) -> AppResult<()> {
    let level = level(app).await;
    let a = app.state::<AccountState>().access().await?;
    sys::http()
        .post(format!("{}/rest/v1/rpc/report_ai_question", a.url))
        .timeout(Duration::from_secs(15))
        .header("apikey", &a.key)
        .bearer_auth(&a.token)
        .json(&json!({ "p_level": level.as_str() }))
        .send()
        .await?
        .error_for_status()?;
    Ok(())
}

/// Últimos usos da IA na nuvem da conta (Configurações → Conta).
pub async fn history(account: &AccountState) -> AppResult<Vec<CoinUse>> {
    let a = account.access().await?;
    let res = sys::http()
        .post(format!("{}/rest/v1/rpc/coin_history", a.url))
        .timeout(Duration::from_secs(15))
        .header("apikey", &a.key)
        .bearer_auth(&a.token)
        .json(&json!({ "p_limit": 15 }))
        .send()
        .await
        .map_err(|e| AppError::Invalid(format!("Sem conexão com a nuvem: {e}")))?;
    Ok(serde_json::from_str(&res.error_for_status()?.text().await?)?)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::{Arc, Mutex};
    use tokio::io::{AsyncReadExt, AsyncWriteExt};

    /// Servidor HTTP mínimo: responde a fila `answers` em ordem e guarda a Idempotency-Key de cada pedido.
    async fn fake_server(answers: Vec<(u16, &'static str)>) -> (String, Arc<Mutex<Vec<String>>>) {
        let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.expect("porta");
        let addr = listener.local_addr().expect("endereço");
        let keys = Arc::new(Mutex::new(Vec::new()));
        let seen = keys.clone();
        tokio::spawn(async move {
            for (status, body) in answers {
                let Ok((mut sock, _)) = listener.accept().await else { return };
                let mut buf = vec![0u8; 64 * 1024];
                let mut got = Vec::new();
                // lê até o fim do corpo (Content-Length)
                loop {
                    let n = sock.read(&mut buf).await.unwrap_or(0);
                    if n == 0 {
                        break;
                    }
                    got.extend_from_slice(&buf[..n]);
                    let text = String::from_utf8_lossy(&got);
                    if let Some(end) = text.find("\r\n\r\n") {
                        let len = text
                            .lines()
                            .find_map(|l| l.to_ascii_lowercase().strip_prefix("content-length:").map(|v| v.trim().parse::<usize>().unwrap_or(0)))
                            .unwrap_or(0);
                        if got.len() >= end + 4 + len {
                            break;
                        }
                    }
                }
                let text = String::from_utf8_lossy(&got).to_string();
                let key = text.lines().find_map(|l| l.to_ascii_lowercase().strip_prefix("idempotency-key:").map(|v| v.trim().to_string())).unwrap_or_default();
                seen.lock().expect("trava").push(key);
                let reply = format!("HTTP/1.1 {status} X\r\ncontent-type: application/json\r\ncontent-length: {}\r\nconnection: close\r\n\r\n{body}", body.len());
                let _ = sock.write_all(reply.as_bytes()).await;
            }
        });
        (format!("http://{addr}/functions/v1/ai"), keys)
    }

    fn run(answers: Vec<(u16, &'static str)>) -> (Outcome, Vec<String>) {
        tauri::async_runtime::block_on(async {
            let (url, keys) = fake_server(answers).await;
            let http = reqwest::Client::new();
            let delays = [Duration::from_millis(5), Duration::from_millis(5)];
            let out = call(&http, &url, "k", "t", "11111111-2222-4333-8444-555555555555", &json!({ "task": "explicar" }), &delays).await.expect("chamada");
            let keys = keys.lock().expect("trava").clone();
            (out, keys)
        })
    }

    #[test]
    fn success_returns_text_and_balance() {
        let (out, keys) = run(vec![(200, r#"{"texto":"oi","moedas":2,"disponivel":1498,"repetido":false}"#)]);
        assert_eq!(out, Outcome::Ok { text: "oi".into(), available: Some(1498) });
        assert_eq!(keys.len(), 1);
    }

    #[test]
    fn retries_keep_the_same_request_id() {
        let (out, keys) = run(vec![
            (502, r#"{"erro":"provedor_falhou","mensagem":"x"}"#),
            (409, r#"{"erro":"em_andamento","mensagem":"y"}"#),
            (200, r#"{"texto":"enfim","moedas":5,"disponivel":10}"#),
        ]);
        assert_eq!(out, Outcome::Ok { text: "enfim".into(), available: Some(10) });
        assert_eq!(keys.len(), 3);
        assert!(keys.iter().all(|k| k == "11111111-2222-4333-8444-555555555555"));
    }

    #[test]
    fn business_errors_are_not_retried() {
        let (out, keys) = run(vec![(402, r#"{"erro":"sem_moedas","mensagem":"Suas moedas do mês acabaram."}"#), (200, r#"{"texto":"não"}"#)]);
        assert_eq!(out, Outcome::Fail { code: "sem_moedas".into(), message: "Suas moedas do mês acabaram.".into() });
        assert_eq!(keys.len(), 1);
    }

    #[test]
    fn gives_up_after_the_last_retry() {
        let (out, keys) = run(vec![(502, r#"{"erro":"provedor_falhou"}"#), (502, "<html>bad gateway</html>"), (500, r#"{"erro":"erro_interno"}"#)]);
        match out {
            Outcome::Fail { code, message } => {
                assert_eq!(code, "erro_interno");
                assert!(message.contains("Nada foi cobrado"));
            }
            other => panic!("esperava falha: {other:?}"),
        }
        assert_eq!(keys.len(), 3);
    }

    #[test]
    fn estimates_by_level() {
        let v = json!({ "estimativas": { "questoes": { "economico": 72, "caprichado": 117 }, "explicar": { "economico": 20 } } });
        let e = estimates_of(&v);
        assert_eq!((e[0].task.as_str(), e[0].economico, e[0].caprichado), ("questoes", Some(72), Some(117)));
        assert_eq!((e[1].economico, e[1].caprichado), (Some(20), None));
        assert_eq!(e.len(), TASK_LABELS.len());
    }

    #[test]
    fn friendly_prefers_the_server_text() {
        assert_eq!(friendly("sem_moedas", Some("Do servidor")), "Do servidor");
        assert!(friendly("sem_plano", None).contains("teste grátis"));
        assert!(friendly("qualquer", Some("  ")).contains("Nada foi cobrado"));
    }
}
