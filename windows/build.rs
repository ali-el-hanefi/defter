fn main() {
    // Yalnız bu dört komut, yalnız Defter'in adresinden çağrılabilir (capabilities/site.json)
    tauri_build::try_build(
        tauri_build::Attributes::new().app_manifest(
            tauri_build::AppManifest::new().commands(&["login", "token", "logout", "open_url"]),
        ),
    )
    .expect("tauri-build");
}
