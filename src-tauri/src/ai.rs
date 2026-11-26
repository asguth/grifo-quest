//! Roteador de IA: decide se uma tarefa de texto roda no Ollama (local, grátis), no Claude CLI, no
//! ChatGPT pela assinatura (Codex CLI), numa IA com chave de API ou na IA na nuvem do Grifo (conta
//! com plano; o servidor cobra em moedas).
//! Tarefas que precisam de web ou da skill completa do Grifo chamam o Claude direto, fora daqui.
//! Tarefas de fundo (aquecer questões, classificar notícias) nunca passam pela nuvem do Grifo: elas
//! conferem `provider_for(..) == Ollama` antes de rodar.

use std::sync::Mutex;
use std::time::{Duration, Instant};

use tauri::{AppHandle, Manager};

use crate::account::{self, AccountState};
use crate::cloud::{self, Cloud};
use crate::error::AppResult;
use crate::settings::AppConfig;
use crate::{claude, codex, grifo_cloud, ollama};

wire_enum! {
    /// Escolha do usuário em Configurações → IA. `Auto` = Ollama (com placa de vídeo e no ar), senão o
    /// Claude ou o ChatGPT da pessoa, senão a nuvem do Grifo (só com plano ativo).
    /// Gemini/GPT/Grok/… usam a chave de API da pessoa.
    pub enum Route {
        Auto = "auto",
        Ollama = "ollama",
        Claude = "claude",
        /// ChatGPT pela assinatura (login com a conta, sem chave).
        Chatgpt = "chatgpt",
        Gemini = "gemini",
        Openai = "openai",
        Grok = "grok",
        Deepseek = "deepseek",
        Glm = "glm",
        Custom = "custom",
        /// IA na nuvem do Grifo (conta Grifo Quest Cloud, cobra moedas).
        Grifo = "grifo",
    }
}

wire_enum! {
    pub enum Provider {
        Ollama = "ollama",
        Claude = "claude",
        Chatgpt = "chatgpt",
        Gemini = "gemini",
        Openai = "openai",
        Grok = "grok",
        Deepseek = "deepseek",
        Glm = "glm",
        Custom = "custom",
        Grifo = "grifo",
    }
}

impl Provider {
    /// Nome para a interface ("Escrevendo com …").
    pub fn label(self) -> &'static str {
        match self {
            Provider::Ollama => "Ollama",
            Provider::Claude => "Claude",
            Provider::Chatgpt => "ChatGPT",
            Provider::Gemini => Cloud::Gemini.label(),
            Provider::Openai => Cloud::Openai.label(),
            Provider::Grok => Cloud::Grok.label(),
            Provider::Deepseek => Cloud::Deepseek.label(),
            Provider::Glm => Cloud::Glm.label(),
            Provider::Custom => Cloud::Custom.label(),
            Provider::Grifo => "a nuvem do Grifo",
        }
    }

    pub fn cloud(self) -> Option<Cloud> {
        match self {
            Provider::Gemini => Some(Cloud::Gemini),
            Provider::Openai => Some(Cloud::Openai),
            Provider::Grok => Some(Cloud::Grok),
            Provider::Deepseek => Some(Cloud::Deepseek),
            Provider::Glm => Some(Cloud::Glm),
            Provider::Custom => Some(Cloud::Custom),
            Provider::Ollama | Provider::Claude | Provider::Chatgpt | Provider::Grifo => None,
        }
    }
}

/// O que uma tarefa de texto produz. Só importa para a nuvem do Grifo, que cobra por tarefa.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Job {
    Questoes,
    Explicar,
    TiraDuvidas,
    /// Resumo, roteiro de aula, materiais rápidos em Markdown, resumo de notícia.
    Resumo,
    Flashcards,
    /// Matérias e tópicos do edital ou do cargo.
    Materias,
}

impl Job {
    /// Nome da tarefa na Edge Function `ai` (lista fechada no servidor).
    pub fn cloud_task(self) -> &'static str {
        match self {
            Job::Questoes => "questoes",
            Job::Explicar => "explicar",
            Job::TiraDuvidas => "tira_duvidas",
            Job::Resumo => "resumo",
            Job::Flashcards => "flashcards",
            Job::Materias => "materias_cargo",
        }
    }
}

/// Para que serve a resposta: define a rota e o modelo lidos da config.
#[derive(Debug, Clone, Copy)]
pub enum Task {
    /// Materiais, questões, resumos, planos: `material_route` + `task_model`.
    Text(Job),
    /// Avaliador oculto da sala: `evaluator` + `evaluator_model`.
    Evaluator,
    /// Alunos da sala: mesma IA do avaliador (a sala inteira numa IA só), `student_model` no Ollama.
    Student,
}

impl Task {
    fn route_and_model(self, cfg: &AppConfig) -> (Route, &str) {
        match self {
            Task::Text(_) => (cfg.material_route, &cfg.task_model),
            Task::Evaluator => (cfg.evaluator, &cfg.evaluator_model),
            Task::Student => (cfg.evaluator, &cfg.student_model),
        }
    }

    fn cloud_task(self) -> &'static str {
        match self {
            Task::Text(job) => job.cloud_task(),
            Task::Evaluator | Task::Student => "sala_avaliador_aluno",
        }
    }
}

/// O que o Automático tem à mão quando o Ollama não está.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq)]
pub struct Available {
    pub claude: bool,
    pub chatgpt: bool,
    /// Conta logada com plano ativo (ou teste grátis).
    pub grifo: bool,
}

fn pick(route: Route, ollama_up: bool, avail: Available) -> Provider {
    match route {
        Route::Ollama => Provider::Ollama,
        Route::Claude => Provider::Claude,
        Route::Chatgpt => Provider::Chatgpt,
        Route::Gemini => Provider::Gemini,
        Route::Openai => Provider::Openai,
        Route::Grok => Provider::Grok,
        Route::Deepseek => Provider::Deepseek,
        Route::Glm => Provider::Glm,
        Route::Custom => Provider::Custom,
        Route::Grifo => Provider::Grifo,
        Route::Auto if ollama_up => Provider::Ollama,
        Route::Auto if avail.claude => Provider::Claude,
        Route::Auto if avail.chatgpt => Provider::Chatgpt,
        Route::Auto if avail.grifo => Provider::Grifo,
        // nada pronto: o Claude explica como conectar (mesmo comportamento de antes)
        Route::Auto => Provider::Claude,
    }
}

/// Quanto tempo vale a última conferência do que está disponível (rodar `claude auth status` e
/// perguntar o plano a cada pedido custaria segundos).
const AVAILABLE_TTL: Duration = Duration::from_secs(300);
static AVAILABLE: Mutex<Option<(Instant, Available)>> = Mutex::new(None);

/// Esquece o que estava disponível (ao entrar/sair da conta ou mudar a configuração de IA).
pub fn forget_available() {
    if let Ok(mut g) = AVAILABLE.lock() {
        *g = None;
    }
}

fn cached_available() -> Option<Available> {
    let g = AVAILABLE.lock().ok()?;
    let (at, a) = (*g)?;
    (at.elapsed() < AVAILABLE_TTL).then_some(a)
}

async fn available(app: &AppHandle, cfg: &AppConfig) -> Available {
    if let Some(a) = cached_available() {
        return a;
    }
    let grifo = async {
        if !account::ENABLED {
            return false;
        }
        let state = app.state::<AccountState>();
        matches!(state.status().await, Ok(s) if s.signed_in) && matches!(state.plan().await, Ok(p) if p.active)
    };
    let (claude, chatgpt, grifo) = tokio::join!(crate::commands::integrations::claude_account(&cfg.claude_cli), codex::logged_in(app), grifo);
    let a = Available { claude: claude.is_some(), chatgpt, grifo };
    if let Ok(mut g) = AVAILABLE.lock() {
        *g = Some((Instant::now(), a));
    }
    a
}

/// Quem vai rodar a tarefa agora. No `Auto`: o Ollama se houver placa de vídeo e ele estiver no ar
/// (sem placa dedicada nem tenta: na CPU seria lento demais), senão o que mais estiver conectado.
pub async fn provider_for(app: &AppHandle, cfg: &AppConfig, task: Task) -> Provider {
    let (route, _) = task.route_and_model(cfg);
    if route != Route::Auto {
        return pick(route, false, Available::default());
    }
    if crate::gpu::info().await.local_ai && ollama::is_up(&cfg.ollama_url).await {
        return Provider::Ollama;
    }
    pick(route, false, available(app, cfg).await)
}

/// Uma resposta de texto. `json = true` pede só JSON (o Ollama garante pelo `format`; aos outros vai no prompt).
pub async fn complete(app: &AppHandle, cfg: &AppConfig, task: Task, system: &str, user: &str, json: bool) -> AppResult<(String, Provider)> {
    let messages = [ollama::Msg { role: "system", content: system }, ollama::Msg { role: "user", content: user }];
    run(app, cfg, task, &messages, json, None).await
}

/// Conversa com pedaços ao vivo (`on_token`): só o Ollama transmite; os outros entregam a resposta
/// inteira de uma vez, num pedaço só. Serve para a sala funcionar em qualquer IA.
pub async fn stream(app: &AppHandle, cfg: &AppConfig, task: Task, messages: &[ollama::Msg<'_>], on_token: &mut (dyn FnMut(&str) + Send)) -> AppResult<(String, Provider)> {
    run(app, cfg, task, messages, false, Some(on_token)).await
}

async fn run(
    app: &AppHandle,
    cfg: &AppConfig,
    task: Task,
    messages: &[ollama::Msg<'_>],
    json: bool,
    mut on_token: Option<&mut (dyn FnMut(&str) + Send)>,
) -> AppResult<(String, Provider)> {
    let provider = provider_for(app, cfg, task).await;
    let only_json = if json { "

Responda somente com o JSON pedido, sem texto antes ou depois." } else { "" };
    let text = match provider {
        Provider::Ollama => {
            let (_, model) = task.route_and_model(cfg);
            match on_token.as_mut() {
                Some(f) => ollama::chat_stream(&cfg.ollama_url, model, messages, |t| f(t)).await?,
                None => ollama::chat(&cfg.ollama_url, model, messages, json).await?,
            }
        }
        Provider::Gemini | Provider::Openai | Provider::Grok | Provider::Deepseek | Provider::Glm | Provider::Custom => {
            let c = provider.cloud().unwrap_or(Cloud::Gemini);
            // JSON pedido também no texto: nem todo modelo respeita só o `response_format`
            let mut owned: Vec<(String, String)> = messages.iter().map(|m| (m.role.to_string(), m.content.to_string())).collect();
            if let Some(last) = owned.last_mut() {
                last.1.push_str(only_json);
            }
            let msgs: Vec<ollama::Msg> = owned.iter().map(|(r, c)| ollama::Msg { role: r, content: c }).collect();
            cloud::chat(c, cfg.cloud_models.base_url(c), cfg.cloud_models.get(c), &msgs, json).await?
        }
        Provider::Grifo => grifo_cloud::complete(app, task.cloud_task(), messages, json).await?,
        Provider::Claude | Provider::Chatgpt => {
            // Os CLIs recebem um texto só: a conversa vai transcrita.
            let prompt = format!("{}{only_json}", transcript(messages));
            if provider == Provider::Claude {
                claude::run(&cfg.claude_cli, &prompt, &app.path().app_data_dir()?, &[]).await?
            } else {
                codex::run(app, &prompt).await?
            }
        }
    };
    if provider != Provider::Ollama
        && let Some(f) = on_token
    {
        f(&text);
    }
    Ok((text, provider))
}

/// Mensagens de chat num texto único (para os CLIs): sistema primeiro, depois as falas.
fn transcript(messages: &[ollama::Msg<'_>]) -> String {
    match messages {
        [sys, user] if sys.role == "system" && user.role == "user" => format!("{}

{}", sys.content, user.content),
        _ => messages
            .iter()
            .map(|m| match m.role {
                "system" => m.content.to_string(),
                "user" => format!("USUÁRIO: {}", m.content),
                _ => format!("VOCÊ: {}", m.content),
            })
            .collect::<Vec<_>>()
            .join("

"),
    }
}

/// O primeiro objeto JSON de um texto livre (o modelo às vezes fala antes/depois).
pub fn json_object(text: &str) -> Option<&str> {
    between(text, '{', '}')
}

/// Lê o objeto JSON de uma resposta de modelo (tolera texto antes/depois). `what` entra na mensagem de erro.
pub fn parse_object<T: serde::de::DeserializeOwned>(raw: &str, what: &str) -> AppResult<T> {
    serde_json::from_str(json_object(raw).unwrap_or(raw)).map_err(|e| crate::error::AppError::Invalid(format!("{what} em formato inválido: {e}")))
}

/// O primeiro array JSON de um texto livre.
pub fn json_array(text: &str) -> Option<&str> {
    between(text, '[', ']')
}

fn between(text: &str, open: char, close: char) -> Option<&str> {
    let start = text.find(open)?;
    let end = text.rfind(close)?;
    (end > start).then(|| &text[start..=end])
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn auto_order_ollama_then_subscriptions_then_grifo_cloud() {
        let none = Available::default();
        let all = Available { claude: true, chatgpt: true, grifo: true };
        assert_eq!(pick(Route::Auto, true, all), Provider::Ollama);
        assert_eq!(pick(Route::Auto, false, all), Provider::Claude);
        assert_eq!(pick(Route::Auto, false, Available { claude: false, ..all }), Provider::Chatgpt);
        assert_eq!(pick(Route::Auto, false, Available { grifo: true, ..none }), Provider::Grifo);
        // sem plano a nuvem do Grifo nunca entra no automático
        assert_eq!(pick(Route::Auto, false, none), Provider::Claude);
        assert_eq!(pick(Route::Ollama, false, all), Provider::Ollama);
        assert_eq!(pick(Route::Gemini, true, all), Provider::Gemini);
        assert_eq!(pick(Route::Grifo, true, none), Provider::Grifo);
    }

    #[test]
    fn every_task_maps_to_a_server_task() {
        const SERVER: [&str; 7] = ["questoes", "explicar", "tira_duvidas", "sala_avaliador_aluno", "resumo", "flashcards", "materias_cargo"];
        let jobs = [Job::Questoes, Job::Explicar, Job::TiraDuvidas, Job::Resumo, Job::Flashcards, Job::Materias];
        for t in jobs.map(Task::Text).into_iter().chain([Task::Evaluator, Task::Student]) {
            assert!(SERVER.contains(&t.cloud_task()), "{t:?}");
        }
        assert_eq!(Route::parse("grifo"), Some(Route::Grifo));
        assert_eq!(serde_json::to_string(&Route::Auto).ok().as_deref(), Some(r#""auto""#));
    }

    #[test]
    fn old_evaluator_values_still_parse() {
        // Config salva antes do roteador tinha `"evaluator":"ollama"`.
        assert_eq!(serde_json::from_str::<Route>("\"ollama\"").unwrap(), Route::Ollama);
    }

    #[test]
    fn extracts_json_from_chatty_answers() {
        assert_eq!(json_object("Claro! {\"a\":{\"b\":1}} Pronto."), Some("{\"a\":{\"b\":1}}"));
        assert_eq!(json_array("Aqui: [{\"a\":1}] fim"), Some("[{\"a\":1}]"));
        assert_eq!(json_object("}{"), None);
        assert_eq!(json_array("nada"), None);
    }
}
