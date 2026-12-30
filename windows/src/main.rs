#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
mod auth;
use serde::Serialize;

const AUTH: &str = "https://accounts.google.com/o/oauth2/v2/auth";
const TOKEN: &str = "https://oauth2.googleapis.com/token";
const ID: &str = match option_env!("DEFTER_CLIENT_ID") { Some(v) => v, None => "" };
const SECRET: &str = match option_env!("DEFTER_CLIENT_SECRET") { Some(v) => v, None => "" };

#[derive(Serialize)]
struct Token {
    access_token: String,
    expires_in: u64,
}

// Yenileme anahtarı Windows Kimlik Bilgileri Yöneticisi'nde durur
fn vault() -> Result<keyring::Entry, String> {
    keyring::Entry::new("Defter", "google").map_err(|e| e.to_string())
}

async fn work<T: Send + 'static>(f: impl FnOnce() -> Result<T, String> + Send + 'static) -> Result<T, String> {
    tauri::async_runtime::spawn_blocking(f).await.map_err(|e| e.to_string())?
}

#[tauri::command]
async fn login() -> Result<Token, String> {
    work(|| {
        let r = auth::login(ID, SECRET.trim(), AUTH, TOKEN, |u| open::that(u).map_err(|e| e.to_string()))?;
        if let Some(k) = &r.refresh_token {
            vault()?.set_password(k).map_err(|e| e.to_string())?;
        }
        Ok(Token { access_token: r.access_token, expires_in: r.expires_in })
    })
    .await
}

#[tauri::command]
async fn token() -> Result<Token, String> {
    work(|| {
        let k = vault()?.get_password().map_err(|_| "giris".to_string())?;
        let r = auth::refresh(ID, SECRET.trim(), TOKEN, &k)?;
        Ok(Token { access_token: r.access_token, expires_in: r.expires_in })
    })
    .await
}

#[tauri::command]
fn logout() {
    if let Ok(v) = vault() {
        let _ = v.delete_credential();
    }
}

#[tauri::command]
fn open_url(url: String) -> Result<(), String> {
    let u = url::Url::parse(&url).map_err(|e| e.to_string())?;
    if !["http", "https", "mailto"].contains(&u.scheme()) {
        return Err("adres".into());
    }
    open::that(u.as_str()).map_err(|e| e.to_string())
}

fn main() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![login, token, logout, open_url])
        .setup(|app| {
            let site: url::Url = "https://ali-el-hanefi.github.io/defter/".parse()?;
            tauri::WebviewWindowBuilder::new(app, "main", tauri::WebviewUrl::External(site))
                .title("Defter")
                .inner_size(1280.0, 820.0)
                .min_inner_size(420.0, 480.0)
                .disable_drag_drop_handler() // dosya bırakmayı sayfanın kendisi karşılar
                .on_navigation(|u| {
                    let home = u.host_str() == Some("ali-el-hanefi.github.io") && u.path().starts_with("/defter/");
                    let inner = matches!(u.scheme(), "blob" | "about" | "data");
                    if !home && !inner && matches!(u.scheme(), "http" | "https") {
                        let _ = open::that(u.as_str());
                    }
                    home || inner
                })
                .build()?;
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("Defter açılamadı");
}
