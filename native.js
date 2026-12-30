'use strict';
/* Windows (Tauri) ve Android kabuklarıyla köprü. Tarayıcıda devre dışıdır. */
const Native = {
  tauri: window.__TAURI__?.core, android: window.DefterAndroid,
  waits: new Map(),
  get on() { return !!(this.tauri || this.android); },
  // interactive=false: kullanıcıya pencere açmadan jeton yeniler
  async token(interactive) {
    if (this.tauri) return this.tauri.invoke(interactive ? 'login' : 'token').catch(e => {
      // kabuk hatayı düz metin olarak döndürür
      const code = String(e?.message || e);
      const why = {
        invalid_client: 'Google anahtarı eşleşmiyor (invalid_client)',
        invalid_grant: 'Google izni geçersiz, yeniden deneyin (invalid_grant)',
        access_denied: 'İzin verilmedi'
      }[code] || code;
      console.warn('kabuk', code);
      throw new Error(why);
    });
    return new Promise((ok, no) => {
      const id = uid();
      this.waits.set(id, { ok, no });
      this.android.token(id, interactive);
    });
  },
  async sign(interactive) {
    const t = await this.token(interactive);
    ls.set('token', { value: t.access_token, exp: Date.now() + t.expires_in * 1000 });
  },
  signOut() { this.tauri ? this.tauri.invoke('logout').catch(() => {}) : this.android?.logout(); },
  // Android kabuğu yanıtı buradan verir
  done(id, token, error) {
    const w = this.waits.get(id);
    this.waits.delete(id);
    token ? w?.ok({ access_token: token, expires_in: 3000 }) : w?.no(new Error(error || 'Giriş tamamlanmadı'));
  },
  open(url) {
    if (!/^(https?:|mailto:)/i.test(url)) return;
    this.tauri ? this.tauri.invoke('open_url', { url }) : this.android.open(url);
  },
  async save(blob, name) {
    const step = 512 * 1024 * 3, id = this.android.saveStart(name, blob.type || 'application/octet-stream');
    for (let i = 0; i < blob.size; i += step) {
      const data = await new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result.split(',')[1]); r.onerror = no; r.readAsDataURL(blob.slice(i, i + step)); });
      this.android.saveChunk(id, data);
    }
    this.android.saveEnd(id);
  }
};
window.Native = Native;
if (Native.on) window.open = url => { Native.open(String(url)); return null; };
