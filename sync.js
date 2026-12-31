'use strict';
// Google Drive'ın gizli "uygulama verisi" klasörü: her sayfa bir JSON dosyası.
// Uygulama Drive'daki diğer dosyaları göremez.
const Sync = {
  client: null, running: null, again: false, timer: null,
  get clientId() { return window.CLIENT_ID || ls.get('clientId') || ''; },
  get token() { const t = ls.get('token'); return t && t.exp > Date.now() + 30000 ? t.value : null; },
  get signedIn() { return !!ls.get('email'); },

  loadGoogle() {
    if (Native.on) return Promise.resolve();
    return this.gsi ||= new Promise((ok, no) => {
      if (window.google?.accounts) return ok();
      const s = el('script', { src: 'https://accounts.google.com/gsi/client' });
      s.onload = ok;
      s.onerror = () => { this.gsi = null; s.remove(); no(new Error('Google\'a ulaşılamadı')); };
      document.head.append(s);
    });
  },
  // Açılır pencere engellenmesin diye kütüphane tıklamadan önce yüklenir
  async login() {
    if (Native.on) await Native.sign(true);
    else await this.web();
    const me = await (await this.api('https://www.googleapis.com/drive/v3/about?fields=user(emailAddress)')).json();
    const email = me.user.emailAddress;
    if (ls.get('owner') && ls.get('owner') !== email) {
      ls.set('token', null);
      if (Native.on) Native.signOut();
      throw new Error(`Bu cihazdaki notlar ${ls.get('owner')} hesabına ait. Önce o hesaptan çıkış yap.`);
    }
    ls.set('email', email);
    ls.set('owner', email);
  },
  async web() {
    if (!this.clientId) throw new Error('İstemci Kimliği gerekli');
    await this.loadGoogle();
    await new Promise((ok, no) => {
      google.accounts.oauth2.initTokenClient({
        client_id: this.clientId,
        scope: 'https://www.googleapis.com/auth/drive.appdata',
        hint: ls.get('email') || undefined,
        callback: r => {
          if (r.error) return no(new Error(r.error));
          if (!google.accounts.oauth2.hasGrantedAllScopes(r, 'https://www.googleapis.com/auth/drive.appdata'))
            return no(new Error('Drive izni verilmedi'));
          ls.set('token', { value: r.access_token, exp: Date.now() + r.expires_in * 1000 });
          ok();
        },
        error_callback: e => no(new Error(e.type || 'Giriş penceresi kapandı'))
      }).requestAccessToken({ prompt: '' });
    });
  },
  // Süre sınırı ve yeniden deneme: tek bir takılan ya da hata veren istek eşitlemeyi kilitlemesin.
  // Yeni dosya açan istek (POST) yalnız "yavaşla" yanıtında yinelenir, yoksa dosya iki kez oluşur.
  async api(url, opt = {}) {
    const { wait = 30000, ...init } = opt, again = init.method !== 'POST';
    for (let i = 0;; i++) {
      const token = this.token;
      if (!token) throw Object.assign(new Error('oturum'), { auth: true });
      const stop = new AbortController(), timer = setTimeout(() => stop.abort(), wait);
      let r, body;
      try {
        r = await fetch(url, { ...init, signal: stop.signal, headers: { ...init.headers, Authorization: 'Bearer ' + token } });
        body = await r.blob(); // yanıtın gövdesi de süre sınırının içinde
      } catch (e) {
        if (!again || i >= 2 || !navigator.onLine) throw e;
        continue;
      } finally { clearTimeout(timer); }
      if (r.status === 401) { ls.set('token', null); throw Object.assign(new Error('oturum'), { auth: true }); }
      if (r.ok) return new Response(r.status === 204 ? null : body, { status: r.status, headers: r.headers });
      const slow = r.status === 429 || (r.status === 403 && /ratelimit/i.test(await body.text()));
      if (i >= 4 || !(slow || (again && r.status >= 500))) throw new Error('Drive hatası ' + r.status);
      await new Promise(ok => setTimeout(ok, 500 * 2 ** i + Math.random() * 500));
    }
  },
  // Aynı anda 8 istek. Biri başarısız olursa ötekiler sürer; kaç tanesinin kaldığını döndürür.
  async pool(items, label, fn) {
    let next = 0, done = 0, failed = 0, fatal = null;
    await Promise.all(Array.from({ length: Math.min(8, items.length) }, async () => {
      while (!fatal && next < items.length) {
        try { await fn(items[next++]); }
        catch (e) { if (e.auth || !navigator.onLine) fatal = e; else { console.warn(e); failed++; } }
        done++;
        const out = $('#status span');
        if (out && items.length > 3) out.textContent = `${label} ${done}/${items.length}`;
      }
    }));
    if (fatal) throw fatal;
    return failed;
  },
  async list() {
    const files = [];
    let next = '';
    do {
      const q = new URLSearchParams({ spaces: 'appDataFolder', pageSize: '1000', fields: 'nextPageToken,files(id,name,md5Checksum)' });
      if (next) q.set('pageToken', next);
      const j = await (await this.api('https://www.googleapis.com/drive/v3/files?' + q)).json();
      files.push(...j.files);
      next = j.nextPageToken;
    } while (next);
    return files;
  },
  content(p) { return JSON.stringify([p.title, p.blocks, p.props || null, p.db || null, p.comments || null]); },
  payload(p) {
    const { dirty, rev, fileId, base, ...data } = p;
    return JSON.stringify(data);
  },
  async upload(p) {
    const stamp = p.updated, body = this.payload(p);
    const base = 'https://www.googleapis.com/upload/drive/v3/files';
    let res;
    if (p.fileId) {
      if (p.rev) {
        const now = await (await this.api(`https://www.googleapis.com/drive/v3/files/${p.fileId}?fields=md5Checksum`)).json();
        if (now.md5Checksum && now.md5Checksum !== p.rev) { this.again = true; return; } // sonraki turda birleşir
      }
      res = await this.api(`${base}/${p.fileId}?uploadType=media&fields=id,md5Checksum`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body });
    } else {
      const sep = 'defter' + uid();
      const meta = JSON.stringify({ name: p.id + '.json', parents: ['appDataFolder'] });
      res = await this.api(`${base}?uploadType=multipart&fields=id,md5Checksum`, {
        method: 'POST',
        headers: { 'Content-Type': 'multipart/related; boundary=' + sep },
        body: `--${sep}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${meta}\r\n--${sep}\r\nContent-Type: application/json\r\n\r\n${body}\r\n--${sep}--`
      });
    }
    const j = await res.json();
    const cur = Store.pages[p.id];
    if (!cur) return;
    Object.assign(cur, { fileId: j.id, rev: j.md5Checksum });
    if (cur.updated === stamp) cur.dirty = false; // yükleme sırasında yazıldıysa kirli kalır
    cur.base = Merge.sig(JSON.parse(body));
    Store.write(cur);
  },
  // Köprüden gelen raporun ham metnini (md) bloklara çevirir. Kimlikler sayfadan türetilir,
  // böylece iki cihaz aynı anda çevirse de aynı sonuç çıkar.
  unpack() {
    let any = false;
    for (const p of Object.values(Store.pages)) {
      if (typeof p.md !== 'string') continue;
      const { md, ...page } = p;
      const old = new Set(page.blocks.map(b => b.id));
      page.blocks = [...page.blocks, ...fromMarkdown(md).map((b, i) => {
        let id = p.id + '-' + i;
        while (old.has(id)) id += 'x';
        return { ...b, id };
      })];
      Store.touch(page);
      any = true;
    }
    return any;
  },
  // açık sayfa güncellendiyse hemen yeniden çizilir ki yazı eski kopyaya gitmesin
  put(p) {
    Store.write(p);
    if (current?.id !== p.id || p.deleted) return;
    const c = document.activeElement?.closest?.('#blocks > .row > .content'), sel = getSelection();
    const spot = c && sel.rangeCount && [c.closest('.row').dataset.id, Fmt.offset(c, sel.focusNode, sel.focusOffset)];
    redraw();
    const next = spot && Editor.rowOf(spot[0])?.querySelector(':scope > .content');
    if (next) Fmt.select(next, spot[1], spot[1]);
  },
  // Aynı anda tek eşitleme çalışır
  run() {
    if (this.running) { this.again = true; return this.running; }
    if (!this.signedIn) { setStatus('local'); return Promise.resolve(); }
    if (!navigator.onLine) { setStatus('offline'); return Promise.resolve(); }
    if (!this.token && !Native.on) { setStatus('auth'); return Promise.resolve(); }
    return this.running = (async () => {
      setStatus('busy');
      let changed = false;
      try {
        if (!this.token) await Native.sign(false).catch(() => { throw Object.assign(new Error('oturum'), { auth: true }); });
        const remote = await this.list();
        const seen = new Set();
        Files.remote = new Map(remote.filter(f => f.name.startsWith('blob-')).map(f => [f.name.slice(5), f.id]));
        const want = [];
        for (const f of remote) {
          if (!f.name.endsWith('.json')) continue;
          const id = f.name.replace(/\.json$/, '');
          seen.add(id);
          const have = Store.pages[id];
          if (have?.rev !== f.md5Checksum) { want.push([id, f]); continue; }
          have.fileId = f.id;
          if (!have.dirty && !have.base) { have.base = Merge.sig(JSON.parse(this.payload(have))); Store.write(have); }
        }
        const many = want.length > 20;
        if (many) toast(`${want.length} sayfa indiriliyor. Bitene kadar Defter açık kalsın.`);
        let drawn = Date.now();
        let failed = await this.pool(want, 'İndiriliyor', async ([id, f]) => {
          const data = await (await this.api(`https://www.googleapis.com/drive/v3/files/${f.id}?alt=media`)).json();
          if (data.id !== id || !Array.isArray(data.blocks)) return;
          const local = Store.pages[id]; // indirme sırasında yazılmış olabilir
          const stamp = { fileId: f.id, rev: f.md5Checksum, base: Merge.sig(data) };
          if (local?.dirty) {
            // iki cihazda da değişmiş: tek sayfada birleştir
            const { page, clash } = Merge.pages(local, data);
            if (clash || !local.base) await Merge.keep(local);
            const dirty = Merge.stable(JSON.parse(this.payload({ ...page, updated: 0 }))) !== Merge.stable({ ...data, updated: 0 });
            this.put({ ...page, ...stamp, dirty });
            if (clash) toast(`"${page.title || 'Başlıksız'}": aynı satır iki cihazda değişmiş, ikisi de alt alta duruyor.`);
          } else this.put({ ...data, ...stamp, dirty: false });
          changed = true;
          // inen sayfalar hepsini beklemeden görünsün
          if (many && Date.now() - drawn > 1500) {
            drawn = Date.now();
            if (!current || Store.pages[current.id] !== current) refresh(); else drawTreeSoon();
          }
        });
        if (this.unpack()) changed = true;
        try { await Files.push(); }
        catch (e) { if (e.auth) throw e; console.warn(e); failed++; }
        const send = [];
        for (const p of Object.values(Store.pages)) {
          if (p.fileId && !seen.has(p.id)) { delete p.fileId; delete p.rev; p.dirty = true; }
          if (p.dirty) send.push(p);
        }
        failed += await this.pool(send, 'Gönderiliyor', p => this.upload(p));
        if (failed) throw new Error(`${failed} öge eşitlenemedi`);
        if (many) toast('Eşitleme tamamlandı');
        setStatus('ok');
      } catch (e) {
        console.warn(e);
        setStatus(e.auth ? 'auth' : navigator.onLine ? 'error' : 'offline');
      } finally {
        this.running = null;
        if (changed) refresh();
        if (this.again) { this.again = false; this.soon(); }
      }
    })();
  },
  soon() { clearTimeout(this.timer); this.timer = setTimeout(() => this.run(), 1500); }
};
