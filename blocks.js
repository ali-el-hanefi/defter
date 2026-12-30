'use strict';
/* Dosyalar: ayrı depoda durur, yalnız ekranda gerekince okunur (RAM için) */
const Files = {
  remote: new Map(), urls: new Map(),
  async add(file) {
    if (file.size > 25e6) { toast('25 MB üstü dosya eklenemez'); return null; }
    let blob = file;
    // büyük fotoğrafları küçült
    if (/^image\/(jpeg|png|webp)$/.test(file.type) && file.size > 400e3) {
      const img = await createImageBitmap(file), k = Math.min(1, 1600 / Math.max(img.width, img.height));
      const c = el('canvas', { width: img.width * k, height: img.height * k });
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      img.close();
      const small = await new Promise(ok => c.toBlob(ok, 'image/webp', .85));
      if (small && small.size < file.size) blob = small;
    }
    const id = uid();
    await Store.req('files', 'readwrite', s => s.put({ id, blob, name: file.name, synced: false }));
    return { fileId: id, name: file.name };
  },
  async get(id) {
    const rec = await Store.req('files', 'readonly', s => s.get(id));
    if (rec) return rec.blob;
    if (!Sync.token) return null;
    if (!this.remote.has(id)) await Sync.run();
    const driveId = this.remote.get(id);
    if (!driveId) return null;
    const blob = await (await Sync.api(`https://www.googleapis.com/drive/v3/files/${driveId}?alt=media`)).blob();
    await Store.req('files', 'readwrite', s => s.put({ id, blob, synced: true }));
    return blob;
  },
  async url(id) {
    if (!this.urls.has(id)) {
      const blob = await this.get(id);
      if (!blob) return null;
      this.urls.set(id, URL.createObjectURL(blob));
    }
    return this.urls.get(id);
  },
  release() { this.urls.forEach(u => URL.revokeObjectURL(u)); this.urls.clear(); },
  async push() {
    const keys = await Store.req('files', 'readonly', s => s.getAllKeys());
    for (const id of keys) {
      const rec = await Store.req('files', 'readonly', s => s.get(id));
      if (rec.synced) continue;
      if (!this.remote.has(id)) {
        const start = await Sync.api('https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable', {
          method: 'POST', headers: { 'Content-Type': 'application/json; charset=UTF-8' },
          body: JSON.stringify({ name: 'blob-' + id, parents: ['appDataFolder'] })
        });
        const done = await (await Sync.api(start.headers.get('Location'), { method: 'PUT', body: rec.blob })).json();
        this.remote.set(id, done.id);
      }
      await Store.req('files', 'readwrite', s => s.put({ ...rec, synced: true }));
    }
  }
};

function pickFile(accept, fn) {
  const i = el('input', { type: 'file', accept });
  i.onchange = () => i.files[0] && fn(i.files[0]);
  i.click();
}
function pagePicker(anchor, fn, filter = () => true) {
  const list = Store.live().filter(p => p !== Editor.page && !p.template && filter(p)).sort((a, b) => b.updated - a.updated);
  if (!list.length) return toast('Bağlanacak sayfa yok');
  openPop(anchor, list.slice(0, 60).map(p => [`${p.icon} ${p.title || 'Başlıksız'}`, () => fn(p)]));
}

const Blocks = {
  custom: {
    table: b => Blocks.grid(b, false),
    columns: b => Blocks.grid(b, true),
    image(b) {
      const img = el('img', { alt: b.name || '', loading: 'lazy' });
      img.style.width = (b.width || 100) + '%';
      Files.url(b.fileId).then(u => u ? img.src = u : img.alt = '🖼 Resim henüz indirilemedi').catch(() => {});
      return el('div', { className: 'media' }, img);
    },
    file(b) {
      const a = el('button', { className: 'sublink', textContent: '📎 ' + b.name, dir: 'auto' });
      a.onclick = async () => {
        const u = await Files.url(b.fileId);
        if (!u) return toast('Dosya henüz indirilemedi');
        el('a', { href: u, download: b.name }).click();
      };
      return a;
    },
    sub: b => Blocks.pageLink(b),
    link: b => Blocks.pageLink(b),
    db(b) {
      const p = Store.pages[b.page];
      return p && !p.deleted ? DB.view(p, true) : el('div', { textContent: '🗑 Silinmiş veritabanı' });
    }
  },
  pageLink(b) {
    const p = Store.pages[b.page], ok = p && !p.deleted;
    const a = el('button', { className: 'sublink', dir: 'auto', textContent: ok ? `${p.icon} ${p.title || 'Başlıksız'}` : '🗑 Silinmiş sayfa' });
    a.onclick = () => ok && go(p.id);
    return a;
  },
  grid(b, plain) {
    const table = el('table', { className: plain ? 'cols' : 'grid' });
    b.rows.forEach((row, i) => table.append(el('tr', {}, ...row.map((html, j) => {
      const td = el('td', { contentEditable: 'true', dir: 'auto' });
      td.innerHTML = clean(html);
      td.oninput = () => { b.rows[i][j] = clean(td.innerHTML); Editor.save(); };
      td.onpaste = e => { e.preventDefault(); document.execCommand('insertText', false, e.clipboardData.getData('text/plain')); };
      td.onfocus = () => Blocks.cell = { b, i, j };
      td.onkeydown = e => {
        if (e.key !== 'Tab') return;
        e.preventDefault();
        const all = [...table.querySelectorAll('td')];
        all[(all.indexOf(td) + (e.shiftKey ? -1 : 1) + all.length) % all.length].focus();
      };
      return td;
    }))));
    return el('div', { className: 'scroll' }, table);
  },
  // metin olmayan blok oluştur
  make(b, type) {
    const done = extra => {
      Object.assign(b, { type, html: '' }, extra);
      Editor.redraw(b);
      const next = Editor.page.blocks[Editor.index(b) + 1];
      if (next && isText(next)) { Editor.save(); Editor.focus(next, 'start'); } else Editor.after(b, 'p');
    };
    const reset = () => { b.html = ''; Editor.redraw(b); Editor.save(); Editor.focus(b); };
    if (type === 'table') done({ rows: [['', '', ''], ['', '', ''], ['', '', '']] });
    else if (type === 'columns') done({ rows: [['', '']] });
    else if (type === 'db') done({ page: DB.create(Editor.page.id).id });
    else {
      reset();
      const page = Editor.page, apply = x => { if (Editor.page === page) done(x); };
      if (type === 'link') pagePicker(Editor.rowOf(b.id), p => apply({ page: p.id }));
      else pickFile(type === 'image' ? 'image/*' : '', async f => { const x = await Files.add(f); if (x) apply(x); });
    }
  },
  extraMenu(b, items) {
    const redo = () => { Editor.redraw(b); Editor.save(); };
    if (b.type === 'table' || b.type === 'columns') {
      items.unshift(['＋ Sütun', () => { b.rows.forEach(r => r.push('')); redo(); }],
        ['− Son sütun', () => { if (b.rows[0].length > 1) b.rows.forEach(r => r.pop()); redo(); }]);
      if (b.type === 'table') items.unshift(['＋ Satır', () => { b.rows.push(b.rows[0].map(() => '')); redo(); }],
        ['− Son satır', () => { if (b.rows.length > 1) b.rows.pop(); redo(); }]);
    }
    if (b.type === 'image') [100, 66, 40].forEach(w => items.unshift([`↔ Genişlik %${w}`, () => { b.width = w; redo(); }]));
  },
  /* [[ ya da @ ile sayfa anma */
  mention(b, c) {
    const s = getSelection(), n = s.anchorNode;
    if (!n || n.nodeType !== 3 || !c.contains(n)) return false;
    const m = n.data.slice(0, s.anchorOffset).match(/(\[\[|(?<=^|\s)@)([^\[\]@]{0,30})$/);
    if (!m) return false;
    const q = fold(m[2]), from = m.index, to = s.anchorOffset;
    const hits = Store.live().filter(p => p !== Editor.page && !p.template && fold(p.title).includes(q)).slice(0, 8);
    if (!hits.length) return false;
    openPop(c, hits.map(p => [`${p.icon} ${p.title || 'Başlıksız'}`, () => {
      const r = document.createRange();
      r.setStart(n, from); r.setEnd(n, to); r.deleteContents();
      const a = el('a', { href: '#p=' + p.id, textContent: p.title || 'Başlıksız' }), space = document.createTextNode('\u00a0');
      r.insertNode(a); a.after(space);
      s.collapse(space, 1);
      b.html = clean(c.innerHTML); Editor.save();
    }]), 'mention');
    return true;
  },
  /* sürükle bırak (fare ve parmak) */
  handle(h, b) {
    h.onpointerdown = e => {
      if (e.button) return;
      const y0 = e.clientY;
      let drag = false, target = null, after = false;
      const clearMark = () => target?.classList.remove('drop-before', 'drop-after');
      h.setPointerCapture(e.pointerId);
      h.onpointermove = m => {
        if (!drag && Math.abs(m.clientY - y0) < 8) return;
        if (!drag) UI.buzz(15);
        drag = true;
        const box = $('#page').getBoundingClientRect();
        if (m.clientY < box.top + 50) $('#page').scrollTop -= 14;
        if (m.clientY > box.bottom - 50) $('#page').scrollTop += 14;
        clearMark();
        target = [...document.querySelectorAll('#blocks > .row:not([hidden])')].find(r => m.clientY < r.getBoundingClientRect().bottom) || $('#blocks').lastElementChild;
        const t = target.getBoundingClientRect();
        after = m.clientY > t.top + t.height / 2;
        target.classList.add(after ? 'drop-after' : 'drop-before');
      };
      h.onpointerup = h.onpointercancel = u => {
        h.onpointermove = h.onpointerup = h.onpointercancel = null;
        clearMark();
        if (!drag) { if (u.type === 'pointerup') (u.ctrlKey || u.shiftKey || Editor.selected.size) ? Blocks.toggleSelect(b) : Editor.blockMenu(b, h); return; }
        const all = Editor.page.blocks, g = Editor.group(b), t = all.find(x => x.id === target?.dataset.id);
        if (!t || g.includes(t) || u.type !== 'pointerup') return;
        all.splice(all.indexOf(b), g.length);
        all.splice(all.indexOf(t) + (after ? Editor.group(t).length : 0), 0, ...g);
        Editor.render(Editor.page); Editor.save(); UI.buzz(10);
      };
    };
    h.onclick = e => { if (!e.detail) Editor.blockMenu(b, h); }; // klavye
  },
  /* çoklu seçim */
  toggleSelect(b) {
    const s = Editor.selected;
    for (const x of Editor.group(b)) s.has(x.id) ? s.delete(x.id) : s.add(x.id);
    Editor.rowOf(b.id) && document.querySelectorAll('#blocks > .row').forEach(r => r.classList.toggle('selected', s.has(r.dataset.id)));
    this.selectionBar();
  },
  selectionBar() {
    const bar = $('#selbar'), n = Editor.selected.size;
    bar.hidden = !n;
    if (!n) return;
    const list = () => Editor.page.blocks.filter(x => Editor.selected.has(x.id));
    const btn = (textContent, fn) => el('button', { textContent, onclick: fn });
    const keep = fn => () => {
      const ids = [...Editor.selected];
      fn(list()); Editor.save(); Editor.render(Editor.page);
      ids.forEach(id => { Editor.selected.add(id); Editor.rowOf(id)?.classList.add('selected'); });
      this.selectionBar();
    };
    const shift = d => keep(sel => {
      const all = Editor.page.blocks;
      for (const x of d < 0 ? sel : sel.reverse()) {
        const i = all.indexOf(x), o = all[i + d];
        if (o && !Editor.selected.has(o.id)) { all[i] = o; all[i + d] = x; }
      }
    });
    bar.replaceChildren(el('b', { textContent: n + ' seçili' }),
      btn('↑', shift(-1)), btn('↓', shift(1)),
      btn('→', keep(sel => sel.forEach(x => x.indent = Math.min(5, (x.indent || 0) + 1)))),
      btn('←', keep(sel => sel.forEach(x => x.indent = Math.max(0, (x.indent || 0) - 1)))),
      btn('✨', () => AI.menu($('#selbar'), list())),
      btn('Kopyala', () => navigator.clipboard.writeText(toMarkdown({ icon: '', title: '', blocks: list() }).replace(/^#\s+Başlıksız\n\n/, '')).then(() => toast('Kopyalandı'))),
      btn('Sil', () => Editor.removeMany(list())),
      btn('✕', () => Editor.render(Editor.page)));
  }
};
