#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
mod auth;
use serde::Serialize;
use tauri::{Runtime, WebviewWindow};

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

fn is_home(u: &url::Url) -> bool {
    u.scheme() == "https" && u.host_str() == Some("ali-el-hanefi.github.io") && u.path().starts_with("/defter/")
}

// Komutlar yalnız pencere Defter'in kendi sayfasındayken çalışır
fn guard<R: Runtime>(w: &WebviewWindow<R>) -> Result<(), String> {
    match w.url() {
        Ok(u) if is_home(&u) => Ok(()),
        _ => Err("adres".into()),
    }
}

async fn work<T: Send + 'static>(f: impl FnOnce() -> Result<T, String> + Send + 'static) -> Result<T, String> {
    tauri::async_runtime::spawn_blocking(f).await.map_err(|e| e.to_string())?
}

#[tauri::command]
async fn login<R: Runtime>(window: WebviewWindow<R>) -> Result<Token, String> {
    guard(&window)?;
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
async fn token<R: Runtime>(window: WebviewWindow<R>) -> Result<Token, String> {
    guard(&window)?;
    work(|| {
        let k = vault()?.get_password().map_err(|_| "giris".to_string())?;
        let r = auth::refresh(ID, SECRET.trim(), TOKEN, &k)?;
        Ok(Token { access_token: r.access_token, expires_in: r.expires_in })
    })
    .await
}

#[tauri::command]
fn logout<R: Runtime>(window: WebviewWindow<R>) {
    if guard(&window).is_err() {
        return;
    }
    if let Ok(v) = vault() {
        let _ = v.delete_credential();
    }
}

#[tauri::command]
fn open_url<R: Runtime>(window: WebviewWindow<R>, url: String) -> Result<(), String> {
    guard(&window)?;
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
                    let home = is_home(u);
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

#[cfg(test)]
mod tests {
    use super::*;
    use tauri::test::{get_ipc_response, mock_builder, INVOKE_KEY};

    // page: pencerenin adresi, origin: Windows'un istekle birlikte ilettiği adres
    fn call(page: &str, origin: &str) -> String {
        let app = mock_builder()
            .invoke_handler(tauri::generate_handler![login, token, logout, open_url])
            .build(tauri::generate_context!())
            .unwrap();
        let w = tauri::WebviewWindowBuilder::new(&app, "main", tauri::WebviewUrl::External(page.parse().unwrap())).build().unwrap();
        let r = get_ipc_response(&w, tauri::webview::InvokeRequest {
            cmd: "token".into(),
            callback: tauri::ipc::CallbackFn(0),
            error: tauri::ipc::CallbackFn(1),
            url: origin.parse().unwrap(),
            body: tauri::ipc::InvokeBody::default(),
            headers: Default::default(),
            invoke_key: INVOKE_KEY.to_string(),
        });
        format!("{:?}", r)
    }

    #[test]
    fn site_may_call_others_may_not() {
        let home = "https://ali-el-hanefi.github.io/defter/";
        let ok = call(home, "https://ali-el-hanefi.github.io");
        println!("defter: {ok}");
        assert!(ok.contains("giris"), "{ok}"); // komuta ulaştı; kayıtlı giriş yok
        let path = call("https://ali-el-hanefi.github.io/baska/", "https://ali-el-hanefi.github.io");
        println!("baska yol: {path}");
        assert!(path.contains("adres"), "{path}");
        let evil = call(home, "https://kotu.example");
        println!("baska site: {evil}");
        assert!(evil.contains("not allowed"), "{evil}");
    }
}
