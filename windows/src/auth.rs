// Google girişi: sistem tarayıcısı + PKCE + 127.0.0.1 dönüş adresi
use base64::{engine::general_purpose::URL_SAFE_NO_PAD, Engine};
use serde::Deserialize;
use sha2::{Digest, Sha256};
use std::io::{Read, Write};
use std::net::TcpListener;
use std::time::{Duration, Instant};

pub const SCOPE: &str = "https://www.googleapis.com/auth/drive.appdata";

#[derive(Deserialize)]
pub struct Reply {
    pub access_token: String,
    pub expires_in: u64,
    pub refresh_token: Option<String>,
}

fn random() -> Result<String, String> {
    let mut b = [0u8; 32];
    getrandom::getrandom(&mut b).map_err(|e| e.to_string())?;
    Ok(URL_SAFE_NO_PAD.encode(b))
}

pub fn exchange(url: &str, form: &[(&str, &str)]) -> Result<Reply, String> {
    match ureq::post(url).timeout(Duration::from_secs(30)).send_form(form) {
        Ok(r) => r.into_json().map_err(|e| e.to_string()),
        Err(ureq::Error::Status(_, r)) => {
            let v: serde_json::Value = r.into_json().unwrap_or_default();
            Err(v["error"].as_str().unwrap_or("google").to_string())
        }
        Err(e) => Err(format!("baglanti: {e}")),
    }
}

/// Tarayıcıdan dönen isteği bekler; yalnız doğru `state` taşıyan cevap kabul edilir.
fn wait_code(l: &TcpListener, state: &str, limit: Duration) -> Result<String, String> {
    l.set_nonblocking(true).map_err(|e| e.to_string())?;
    let end = Instant::now() + limit;
    while Instant::now() < end {
        let Ok((mut s, _)) = l.accept() else {
            std::thread::sleep(Duration::from_millis(80));
            continue;
        };
        let _ = s.set_nonblocking(false);
        let _ = s.set_read_timeout(Some(Duration::from_secs(3)));
        let mut buf = [0u8; 8192];
        let n = s.read(&mut buf).unwrap_or(0);
        let head = String::from_utf8_lossy(&buf[..n]).to_string();
        let path = head.split_whitespace().nth(1).unwrap_or("/").to_string();
        let q: std::collections::HashMap<String, String> = url::Url::parse(&format!("http://127.0.0.1{path}"))
            .map(|u| u.query_pairs().into_owned().collect())
            .unwrap_or_default();
        let mine = q.get("state").map(String::as_str) == Some(state);
        let text = if mine && q.contains_key("code") { "Giriş tamam. Bu sekmeyi kapatıp Defter'e dönebilirsiniz." } else { "Giriş tamamlanmadı. Defter'den tekrar deneyin." };
        let page = format!("<!doctype html><meta charset=utf-8><title>Defter</title><body style='font:18px system-ui;display:grid;place-items:center;height:90vh'><p>{text}");
        let _ = write!(s, "HTTP/1.1 200 OK\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{}", page.len(), page);
        if !mine {
            continue;
        }
        return q.get("code").cloned().ok_or_else(|| "Drive izni verilmedi".into());
    }
    Err("Giriş süresi doldu".into())
}

pub fn login(id: &str, secret: &str, auth: &str, token: &str, open: impl Fn(&str) -> Result<(), String>) -> Result<Reply, String> {
    let l = TcpListener::bind("127.0.0.1:0").map_err(|e| e.to_string())?;
    let back = format!("http://127.0.0.1:{}", l.local_addr().map_err(|e| e.to_string())?.port());
    let (state, verifier) = (random()?, random()?);
    let challenge = URL_SAFE_NO_PAD.encode(Sha256::digest(verifier.as_bytes()));
    let u = url::Url::parse_with_params(auth, &[
        ("client_id", id), ("redirect_uri", &back), ("response_type", "code"), ("scope", SCOPE), ("state", &state),
        ("code_challenge", &challenge), ("code_challenge_method", "S256"), ("access_type", "offline"), ("prompt", "consent select_account"),
    ]).map_err(|e| e.to_string())?;
    open(u.as_str())?;
    let code = wait_code(&l, &state, Duration::from_secs(300))?;
    exchange(token, &[("client_id", id), ("client_secret", secret), ("code", &code), ("code_verifier", &verifier), ("grant_type", "authorization_code"), ("redirect_uri", &back)])
}

pub fn refresh(id: &str, secret: &str, token: &str, r: &str) -> Result<Reply, String> {
    exchange(token, &[("client_id", id), ("client_secret", secret), ("refresh_token", r), ("grant_type", "refresh_token")])
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn full_flow() {
        let g = TcpListener::bind("127.0.0.1:0").unwrap();
        let token = format!("http://{}/token", g.local_addr().unwrap());
        let server = std::thread::spawn(move || {
            let (mut s, _) = g.accept().unwrap();
            let mut all = String::new();
            let mut b = [0u8; 4096];
            while !all.contains("redirect_uri=") { let n = s.read(&mut b).unwrap(); all.push_str(&String::from_utf8_lossy(&b[..n])); }
            let body = r#"{"access_token":"A","expires_in":3599,"refresh_token":"R"}"#;
            write!(s, "HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nContent-Length: {}\r\n\r\n{}", body.len(), body).unwrap();
            all
        });
        let r = login("ID", "S", "https://example.com/auth", &token, |u| {
            let q: std::collections::HashMap<String, String> = url::Url::parse(u).unwrap().query_pairs().into_owned().collect();
            let (back, state) = (q["redirect_uri"].clone(), q["state"].clone());
            std::thread::spawn(move || {
                let _ = ureq::get(&format!("{back}/?code=KOTU&state=yanlis")).call();
                let _ = ureq::get(&format!("{back}/?code=C1&state={state}")).call();
            });
            Ok(())
        }).unwrap();
        assert_eq!((r.access_token.as_str(), r.refresh_token.as_deref()), ("A", Some("R")));
        let sent = server.join().unwrap();
        assert!(sent.contains("code=C1") && sent.contains("code_verifier="));
    }
}
