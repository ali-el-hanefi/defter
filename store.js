'use strict';
const $ = s => document.querySelector(s);
const el = (tag, props = {}, ...kids) => {
  const e = Object.assign(document.createElement(tag), props);
  if (props.textContent && /^(BUTTON|H3|H4|B|DIV)$/.test(e.tagName) && window.glyphs) e.replaceChildren(...glyphs(props.textContent));
  e.append(...kids);
  return e;
};
const uid = () => crypto.randomUUID();

const ls = {
  get(k) { try { return JSON.parse(localStorage.getItem('defter.' + k)); } catch { return null; } },
  set(k, v) { try { localStorage.setItem('defter.' + k, JSON.stringify(v)); } catch {} }
};

const Store = {
  pages: {},
  db: null,
  async open() {
    this.db = await new Promise((ok, no) => {
      const r = indexedDB.open('defter', 2);
      r.onupgradeneeded = () => {
        for (const n of ['pages', 'files', 'versions'])
          if (!r.result.objectStoreNames.contains(n)) r.result.createObjectStore(n, { keyPath: 'id' });
      };
      r.onsuccess = () => ok(r.result);
      r.onerror = () => no(r.error);
    });
    const all = await new Promise((ok, no) => {
      const r = this.db.transaction('pages').objectStore('pages').getAll();
      r.onsuccess = () => ok(r.result);
      r.onerror = () => no(r.error);
    });
    this.pages = Object.fromEntries(all.map(p => [p.id, p]));
  },
  // dosyalar ve sürümler belleğe toptan alınmaz, gerektikçe okunur
  req(name, mode, fn) {
    return new Promise((ok, no) => {
      const t = this.db.transaction(name, mode), r = fn(t.objectStore(name));
      t.oncomplete = () => ok(r?.result);
      t.onerror = t.onabort = () => no(t.error);
    });
  },
  write(p) {
    this.pages[p.id] = p;
    const t = this.db.transaction('pages', 'readwrite');
    t.objectStore('pages').put(p);
    t.onerror = t.onabort = () => window.toast && toast('Cihaza kaydedilemedi! Depolama dolu olabilir.');
  },
  // kullanıcı değişikliği: zaman damgala, eşitlenecek diye işaretle
  touch(p) {
    window.Extras?.snapshot(p);
    p.updated = Math.max(Date.now(), (p.updated || 0) + 1);
    p.dirty = true;
    this.write(p);
    window.Undo?.note(p);
    window.onLocalChange && onLocalChange();
  },
  create(parent = null, extra = {}) {
    const p = { id: uid(), parent, title: '', icon: '📄', blocks: [{ id: uid(), type: 'p', html: '' }], created: Date.now(), ...extra };
    this.touch(p);
    return p;
  },
  live() { return Object.values(this.pages).filter(p => !p.deleted); },
  children(id) {
    return this.live()
      .filter(p => (this.pages[p.parent] && !this.pages[p.parent].deleted ? p.parent : null) === id)
      .sort((a, b) => a.created - b.created);
  },
  async clear() {
    for (const n of ['pages', 'files', 'versions']) await this.req(n, 'readwrite', s => s.clear());
    this.pages = {};
  }
};

// yalnızca basit biçimlendirme etiketlerine izin ver
const STYLE_PROPS = ['color', 'background-color', 'font-family', 'font-size'];
const OK_TAGS = new Set(['B', 'STRONG', 'I', 'EM', 'U', 'S', 'CODE', 'BR', 'A']);
function clean(html) {
  const doc = new DOMParser().parseFromString('<body>' + (html || ''), 'text/html');
  const walk = node => {
    let out = '';
    for (const n of node.childNodes) {
      if (n.nodeType === 3) out += esc(n.nodeValue);
      else if (n.nodeType === 1 && !['SCRIPT', 'STYLE'].includes(n.tagName)) {
        // tarayıcı üstü çiziliyi <strike> olarak üretir
        const inner = walk(n), tag = n.tagName === 'STRIKE' ? 'S' : n.tagName, t = tag.toLowerCase();
        if (n.tagName === 'SPAN' || n.tagName === 'FONT') {
          // yalnız renk, vurgu, yazı tipi ve boyut kalır
          const css = STYLE_PROPS.map(p => [p, n.style.getPropertyValue(p) || (p === 'color' && n.getAttribute('color')) || (p === 'font-family' && n.getAttribute('face'))])
            .filter(([, v]) => v && v !== 'transparent' && v !== 'inherit' && v !== 'initial').map(([p, v]) => p + ':' + v).join(';');
          out += css && inner ? `<span style="${esc(css)}">${inner}</span>` : inner;
        }
        else if (!OK_TAGS.has(tag)) out += inner;
        else if (t === 'br') out += '<br>';
        else if (t === 'a') {
          const h = n.getAttribute('href') || '';
          out += /^(https?:|mailto:|#p=)/i.test(h) ? `<a href="${esc(h)}" target="_blank" rel="noopener">${inner}</a>` : inner;
        } else out += `<${t}>${inner}</${t}>`;
      }
    }
    return out;
  };
  return walk(doc.body);
}
function esc(s) {
  return s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
}
function textOf(html) {
  return new DOMParser().parseFromString('<body>' + clean(html).replace(/<br>/g, '\n'), 'text/html').body.textContent;
}
// Arapça aramada hareke ve tatvil dikkate alınmaz
// Ctrl+harf: klavye Arapçadayken e.key Arapça harf olur; o zaman tuşun yeri esas alınır
const keyOf = e => /^[a-z0-9]$/i.test(e.key) ? e.key.toLowerCase() : /^Key[A-Z]$/.test(e.code) ? e.code[3].toLowerCase() : e.key.toLowerCase();
const fold = s => (s || '').toLocaleLowerCase('tr').replace(/[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640\u200B]/g, '')
  .replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه');
