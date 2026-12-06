//! Conta do Grifo Quest (login por código no e-mail). A lógica fica em `crate::account`.

use sqlx::SqlitePool;
use tauri::State;

use crate::account::{self, AccountState, AccountStatus, Announcement, CloudAccess, MfaEnrollment, Plan, Security};
use crate::cloud_backup::{self, CloudBackup};
use crate::error::AppResult;

#[tauri::command]
#[specta::specta]
pub async fn account_status(state: State<'_, AccountState>) -> AppResult<AccountStatus> {
    state.status().await
}

#[tauri::command]
#[specta::specta]
pub async fn account_send_code(email: String) -> AppResult<()> {
    AccountState::send_code(&email).await
}

#[tauri::command]
#[specta::specta]
pub async fn account_verify_code(state: State<'_, AccountState>, email: String, code: String) -> AppResult<AccountStatus> {
    state.verify(&email, &code).await
}

#[tauri::command]
#[specta::specta]
pub async fn account_sign_in_password(state: State<'_, AccountState>, email: String, password: String) -> AppResult<AccountStatus> {
    state.sign_in_password(&email, &password).await
}

/// Criar conta com e-mail e senha (entra na hora).
#[tauri::command]
#[specta::specta]
pub async fn account_sign_up_password(state: State<'_, AccountState>, email: String, password: String) -> AppResult<AccountStatus> {
    state.sign_up_password(&email, &password).await
}

/// Entrar (ou criar a conta) com o Google: abre o navegador e espera a volta em 127.0.0.1.
#[tauri::command]
#[specta::specta]
pub async fn account_sign_in_google(app: tauri::AppHandle, state: State<'_, AccountState>) -> AppResult<AccountStatus> {
    state.sign_in_google(&app).await
}

#[tauri::command]
#[specta::specta]
pub async fn account_access(state: State<'_, AccountState>) -> AppResult<CloudAccess> {
    state.access().await
}

#[tauri::command]
#[specta::specta]
pub async fn account_sign_out(state: State<'_, AccountState>) -> AppResult<()> {
    state.sign_out().await
}

#[tauri::command]
#[specta::specta]
pub async fn account_plan(state: State<'_, AccountState>) -> AppResult<Plan> {
    state.plan().await
}

/// Backups do banco de estudos na nuvem (mais novo primeiro).
#[tauri::command]
#[specta::specta]
pub async fn cloud_backups(state: State<'_, AccountState>) -> AppResult<Vec<CloudBackup>> {
    cloud_backup::list(&state).await
}

#[tauri::command]
#[specta::specta]
pub async fn cloud_backup_now(state: State<'_, AccountState>, pool: State<'_, SqlitePool>) -> AppResult<CloudBackup> {
    cloud_backup::upload(&pool, &state, cloud_backup::BackupKind::Manual).await
}

/// Avisos antes de restaurar (outro PC, mais antigo que o banco local, versão mais nova do app).
#[tauri::command]
#[specta::specta]
pub async fn cloud_restore_check(app: tauri::AppHandle, state: State<'_, AccountState>, name: String) -> AppResult<cloud_backup::RestoreCheck> {
    cloud_backup::restore_check(&app, &state, &name).await
}

/// Baixa e restaura um backup da nuvem (guarda o atual antes; o app reinicia).
#[tauri::command]
#[specta::specta]
pub async fn cloud_restore(app: tauri::AppHandle, state: State<'_, AccountState>, pool: State<'_, SqlitePool>, name: String) -> AppResult<()> {
    cloud_backup::restore(&app, &pool, &state, &name).await
}

/// Preço em moedas de cada tarefa na IA na nuvem do Grifo (não precisa de conta).
#[tauri::command]
#[specta::specta]
pub async fn cloud_ai_info() -> AppResult<crate::grifo_cloud::CloudAiInfo> {
    crate::grifo_cloud::info().await
}

/// Últimos usos da IA na nuvem (Configurações → Conta).
#[tauri::command]
#[specta::specta]
pub async fn coin_history(state: State<'_, AccountState>) -> AppResult<Vec<crate::grifo_cloud::CoinUse>> {
    crate::grifo_cloud::history(&state).await
}

/// O @ da comunidade está livre? (funciona sem conta: o cadastro confere antes de criar)
#[tauri::command]
#[specta::specta]
pub async fn handle_available(state: State<'_, AccountState>, handle: String) -> AppResult<bool> {
    let token = state.access().await.ok().map(|a| a.token);
    account::handle_available(token.as_deref(), &handle).await
}

/// Teste grátis, planos e aviso do beta (funciona sem conta).
#[tauri::command]
#[specta::specta]
pub async fn cloud_offer(state: State<'_, AccountState>) -> AppResult<account::CloudOffer> {
    let token = state.access().await.ok().map(|a| a.token);
    account::offer(token.as_deref()).await
}

/// Conta que este aparelho (ou esta conta) viu o aviso. Erro de rede não importa.
#[tauri::command]
#[specta::specta]
pub async fn announcement_seen(state: State<'_, AccountState>, id: String, device: String) -> AppResult<()> {
    let token = state.access().await.ok().map(|a| a.token);
    account::announcement_seen(token.as_deref(), &id, &device).await
}

/// Avisos do dev para todo mundo (com ou sem conta).
#[tauri::command]
#[specta::specta]
pub async fn announcements() -> AppResult<Vec<Announcement>> {
    account::announcements().await
}

#[tauri::command]
#[specta::specta]
pub async fn cloud_delete_backup(state: State<'_, AccountState>, name: String) -> AppResult<()> {
    cloud_backup::delete(&state, &name).await
}

/// Manda de novo o código de confirmação do cadastro.
#[tauri::command]
#[specta::specta]
pub async fn account_resend_signup(email: String) -> AppResult<()> {
    AccountState::resend_signup(&email).await
}

/// Verificação em duas etapas desta conta e desta sessão.
#[tauri::command]
#[specta::specta]
pub async fn account_security(state: State<'_, AccountState>) -> AppResult<Security> {
    state.security().await
}

#[tauri::command]
#[specta::specta]
pub async fn account_mfa_enroll(state: State<'_, AccountState>) -> AppResult<MfaEnrollment> {
    state.mfa_enroll().await
}

#[tauri::command]
#[specta::specta]
pub async fn account_mfa_verify(
    state: State<'_, AccountState>,
    factor_id: String,
    code: String,
) -> AppResult<Security> {
    state.mfa_verify(&factor_id, &code).await
}

#[tauri::command]
#[specta::specta]
pub async fn account_mfa_disable(
    state: State<'_, AccountState>,
    factor_id: String,
) -> AppResult<Security> {
    state.mfa_disable(&factor_id).await
}

/// Baixa tudo o que a nuvem guarda da pessoa para `Downloads/grifo-quest-meus-dados-<data>.json`.
#[tauri::command]
#[specta::specta]
pub async fn account_export(
    app: tauri::AppHandle,
    state: State<'_, AccountState>,
) -> AppResult<String> {
    use tauri::Manager;
    let data = state.export_data().await?;
    let dir = app
        .path()
        .download_dir()
        .map_err(|e| crate::error::AppError::Invalid(format!("Pasta Downloads: {e}")))?;
    let stamp = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or_default();
    let path = dir.join(format!("grifo-quest-meus-dados-{stamp}.json"));
    std::fs::write(&path, serde_json::to_vec_pretty(&data)?)?;
    Ok(path.to_string_lossy().into_owned())
}

/// Exclui a conta na nuvem (pede "EXCLUIR"); os estudos no PC ficam.
#[tauri::command]
#[specta::specta]
pub async fn account_delete(state: State<'_, AccountState>, confirm: String) -> AppResult<()> {
    state.delete_account(&confirm).await
}
