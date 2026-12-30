'use strict';
/* Notion'un HTML dışa aktarımını (.zip) Defter sayfalarına çevirir. Her şey cihazda olur. */
const Zip = {
  // Dosyayı belleğe almadan dizinini okur; içerik gerektikçe açılır
  async open(blob) {
    const tail = blob.slice(Math.max(0, blob.size - 66000));
    const t = new DataView(await tail.arrayBuffer());
    let e = t.byteLength - 22;
    while (e >= 0 && t.getUint32(e, true) !== 0x06054b50) e--;
    if (e < 0) throw new Error('Bu bir zip dosyası değil veya yarım inmiş');
    let size = t.getUint32(e + 12, true), at = t.getUint32(e + 16, true);
    if ((at === 0xffffffff || size === 0xffffffff) && e >= 20 && t.getUint32(e - 20, true) === 0x07064b50) {
      const p = Number(t.getBigUint64(e - 20 + 8, true)), z = new DataView(await blob.slice(p, p + 56).arrayBuffer());
      size = Number(z.getBigUint64(40, true)); at = Number(z.getBigUint64(48, true));
    }
    const d = new DataView(await blob.slice(at, at + size).arrayBuffer()), out = new Map(), dec = new TextDecoder();
    for (let i = 0; i + 46 <= d.byteLength && d.getUint32(i, true) === 0x02014b50;) {
      const n = d.getUint16(i + 28, true), x = d.getUint16(i + 30, true), c = d.getUint16(i + 32, true);
      const f = { method: d.getUint16(i + 10, true), packed: d.getUint32(i + 20, true), size: d.getUint32(i + 24, true), at: d.getUint32(i + 42, true), blob };
      const name = dec.decode(new Uint8Array(d.buffer, i + 46, n)).normalize('NFC');
      for (let k = i + 46 + n; k + 4 <= i + 46 + n + x;) {
        const id = d.getUint16(k, true), len = d.getUint16(k + 2, true);
        if (id === 1) {
          let q = k + 4;
          for (const key of ['size', 'packed', 'at']) if (f[key] === 0xffffffff) { f[key] = Number(d.getBigUint64(q, true)); q += 8; }
        }
        k += 4 + len;
      }
      if (!name.endsWith('/')) out.set(name, f);
      i += 46 + n + x + c;
    }
    return out;
  },
  async read(f, type = '') {
    const h = new DataView(await f.blob.slice(f.at, f.at + 30).arrayBuffer());
    const from = f.at + 30 + h.getUint16(26, true) + h.getUint16(28, true), raw = f.blob.slice(from, from + f.packed, type);
    if (f.method === 0) return raw;
    if (f.method !== 8) throw new Error('Desteklenmeyen zip sıkıştırması');
    const b = await new Response(raw.stream().pipeThrough(new DecompressionStream('deflate-raw'))).blob();
    return new Blob([b], { type });
  }
};

const Notion = {
  ID: /[ -]?([0-9a-f]{32})(?=\.html$|$)/i,
  async files(blob) {
    const all = await Zip.open(blob);
    for (const [name, f] of [...all]) {
      if (!/\.zip$/i.test(name) || !/(^|\/)(ExportBlock|Export|Part)[^/]*\.zip$/i.test(name)) continue;
      all.delete(name); // büyük aktarımlar iç içe zip gelir
      for (const [n, x] of await this.files(await Zip.read(f))) all.set(n, x);
    }
    return all;
  },
  words: s => (s || '').normalize('NFC').match(/[\p{L}\p{M}\p{N}]+/gu) || [],
  months: { january: 1, february: 2, march: 3, april: 4, may: 5, june: 6, july: 7, august: 8, september: 9, october: 10, november: 11, december: 12, ocak: 1, şubat: 2, mart: 3, nisan: 4, mayıs: 5, haziran: 6, temmuz: 7, ağustos: 8, eylül: 9, ekim: 10, kasım: 11, aralık: 12 },
  date(s) {
    s = s.replace(/^@/, '').trim();
    let m;
    const iso = (y, a, g) => a && +g ? `${y}-${String(a).padStart(2, '0')}-${String(g).padStart(2, '0')}` : null;
    if ((m = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/))) return iso(m[1], +m[2], m[3]);
    if ((m = s.match(/^(\p{L}+) (\d{1,2}), (\d{4})$/u))) return iso(m[3], this.months[m[1].toLowerCase()], m[2]);
    if ((m = s.match(/^(\d{1,2}) (\p{L}+) (\d{4})$/u))) return iso(m[3], this.months[m[2].toLocaleLowerCase('tr')], m[1]);
    return null;
  },

  async run(blob, progress) {
    try { new DecompressionStream('deflate-raw'); } catch { throw new Error('Bu cihazın web motoru eski. Aktarımı bilgisayarda yapın, sayfalar eşitlemeyle buraya da gelir'); }
    const files = await this.files(blob), pages = new Map(), lost = [];
    const htmls = [...files.keys()].filter(n => /\.html$/i.test(n) && this.ID.test(n));
    if (!htmls.length) throw new Error([...files.keys()].some(n => /\.md$/i.test(n)) ? 'Bu dosya Markdown biçiminde. Notion\'da biçim olarak HTML seçip yeniden dışa aktarın' : 'İçinde Notion sayfası bulunamadı');
    for (const path of htmls) pages.set(path, { path, key: this.ID.exec(path)[1].toLowerCase(), id: 'n-' + this.ID.exec(path)[1].toLowerCase() });
    this.parents(pages);
    const byKey = new Map([...pages.values()].map(p => [p.key, p]));
    const report = { pages: 0, skipped: 0, files: 0, rows: 0, warn: [], ids: [] };
    let order = Date.now() - pages.size * 1000, n = 0;
    const index = [...files.keys()].find(x => /(^|\/)index\.html$/i.test(x));
    if (index) this.order(new DOMParser().parseFromString(await (await Zip.read(files.get(index))).text(), 'text/html'), index, byKey, x => x.rank ??= order++);
    // önce hepsi çevrilir, sonra tek seferde yazılır: yarıda kalırsa defter bozulmaz
    const made = [];
    for (const p of pages.values()) {
      progress(++n, pages.size, p.path.split('/').pop().replace(this.ID, '').replace(/\.html$/i, ''));
      if (Store.pages[p.id] && !Store.pages[p.id].deleted) { report.skipped++; continue; }
      const doc = new DOMParser().parseFromString(await (await Zip.read(files.get(p.path))).text(), 'text/html');
      try { made.push(await this.page(p, doc, { files, pages, byKey, report, next: () => order++ })); }
      catch (e) { console.error(p.path, e); report.warn.push([p, 'çevrilemedi: ' + e.message]); }
      if (n % 5 === 0) await new Promise(r => setTimeout(r));
    }
    this.rows(made, byKey);
    for (const x of made) {
      const missing = this.missing(x);
      if (missing.length) report.warn.push([x.src, missing.length + ' kelime eksik: ' + missing.slice(0, 12).join(' ')]);
      const page = x.page;
      page.created = x.src.rank ?? order++;
      Store.write({ ...page, updated: Date.now(), dirty: true });
      report.ids.push(page.id);
      report.pages++;
    }
    return report;
  },
  // klasör yapısından üst sayfayı bulur: "A <kimlik>/B.html" ya da "A/B.html"
  parents(pages) {
    const full = new Map(), short = new Map();
    for (const p of pages.values()) {
      const base = p.path.replace(/\.html$/i, '');
      full.set(base, p);
      const s = base.replace(this.ID, '');
      short.set(s, short.has(s) ? null : p);
    }
    for (const p of pages.values()) {
      let dir = p.path;
      while (dir.includes('/')) {
        dir = dir.slice(0, dir.lastIndexOf('/'));
        const up = full.get(dir) || short.get(dir);
        if (up && up !== p) { p.parent = up; break; }
      }
    }
  },
  resolve(href, from) {
    if (!href || /^[a-z][a-z0-9+.-]*:|^#/i.test(href)) return null;
    try { href = decodeURIComponent(href.split(/[?#]/)[0]); } catch { return null; }
    const out = from.split('/').slice(0, -1);
    for (const s of href.split('/')) s === '..' ? out.pop() : s !== '.' && s && out.push(s);
    return out.join('/').normalize('NFC');
  },
  target(href, from, byKey, pages) {
    const path = this.resolve(href, from);
    if (path !== null) return pages?.get(path) || (this.ID.test(path) ? byKey.get(this.ID.exec(path)[1].toLowerCase()) : null);
    const m = /^https:\/\/(?:www\.|app\.)?notion\.(?:so|com|site)\/.*?([0-9a-f]{32})/i.exec(href || '');
    return m ? byKey.get(m[1].toLowerCase()) : null;
  },
  order(doc, from, byKey, fn) { for (const a of doc.querySelectorAll('a[href]')) { const t = this.target(a.getAttribute('href'), from, byKey); if (t) fn(t); } },

  async page(src, doc, ctx) {
    const art = doc.querySelector('article') || doc.body, head = art.querySelector('header');
    const title = (head?.querySelector('.page-title') || doc.querySelector('title'))?.textContent.trim() || '';
    const ic = head?.querySelector('.page-header-icon .icon'), emoji = this.emoji(ic || head?.querySelector('.page-header-icon'));
    const page = { id: src.id, parent: src.parent?.id || null, title, icon: emoji || '📄', blocks: [] };
    const cover = head?.querySelector('img.page-cover-image')?.getAttribute('src');
    if (cover) { const f = await this.file(cover, src, ctx); if (f) page.cover = { file: f.fileId }; }
    // Notion'daki sıra: önce tek başına duran alt sayfa satırları, sonra metin içi bağlantılar
    for (const p of art.querySelectorAll('p,figure')) { const a = this.only(p), t = a && this.target(a.getAttribute('href'), src.path, ctx.byKey); if (t && t.parent === src) t.rank ??= ctx.next(); }
    this.order(art, src.path, ctx.byKey, t => { if (t.parent === src) t.rank ??= ctx.next(); });
    const props = [...art.querySelectorAll('table.properties tr')].map(tr => ({
      name: this.label(tr.querySelector('th')), type: (/property-row-([a-z_]+)/.exec(tr.className) || [])[1] || 'text', cell: tr.querySelector('td')
    })).filter(x => x.cell);
    const desc = head?.querySelector('.page-description');
    const body = art.querySelector('.page-body') || art, x = { src, page, props, art, tables: [] };
    const out = page.blocks, env = { ...ctx, src, x };
    if (desc?.textContent.trim()) out.push(this.block('p', this.inline(desc, env)));
    await this.walk(body, out, 0, env);
    // tam sayfa veritabanı: tablo doğrudan makalenin içindedir
    if (body !== art) for (const t of art.querySelectorAll('table.collection-content')) if (!body.contains(t)) await this.walkOne(t, out, 0, env);
    if (!out.length) out.push(this.block('p', ''));
    return x;
  },
  // simge metin, alt yazı ya da resim adında (1f4d2.svg gibi) olabilir
  emoji(n) {
    if (!n) return '';
    const img = n.tagName === 'IMG' ? n : n.querySelector('img'), t = [n.textContent.trim(), img?.getAttribute('alt') || ''].find(x => /\p{Extended_Pictographic}|\p{Regional_Indicator}/u.test(x));
    if (t) return t.trim();
    const m = /(?:^|[\/_-])((?:1f[0-9a-f]{3}|2[0-9a-f]{3})(?:-[0-9a-f]{4,5})*)\.(?:svg|png)/i.exec(img?.getAttribute('src') || '');
    return m ? String.fromCodePoint(...m[1].split('-').map(h => parseInt(h, 16))) : '';
  },
  label(th) { if (!th) return ''; const c = th.cloneNode(true); c.querySelectorAll('.icon,svg').forEach(i => i.remove()); return c.textContent.trim(); },
  block: (type, html, indent = 0, extra) => ({ id: uid(), type, html, ...(indent && { indent: Math.min(5, indent) }), ...extra }),

  // satır içi içerik: bağlantılar Defter sayfalarına çevrilir, blok öğeler atlanır
  BLOCKS: new Set(['UL', 'OL', 'P', 'DIV', 'TABLE', 'FIGURE', 'DETAILS', 'BLOCKQUOTE', 'PRE', 'H1', 'H2', 'H3', 'H4', 'HR', 'NAV', 'ASIDE', 'SECTION', 'ARTICLE']),
  inline(node, env, skip = () => false) {
    const go = n => {
      if (n.nodeType === 3) return esc(n.nodeValue);
      if (n.nodeType !== 1 || skip(n) || ['STYLE', 'SCRIPT', 'svg'].includes(n.tagName)) return '';
      const kids = () => [...n.childNodes].map(go).join('');
      const tag = n.tagName;
      if (tag === 'BR') return '<br>';
      if (tag === 'IMG') return n.classList.contains('icon') ? '' : esc(n.getAttribute('alt') || '');
      if (n.classList.contains('notion-text-equation-token') || n.classList.contains('katex')) { const t = n.querySelector('annotation'); return `<code>${esc(t ? t.textContent : n.textContent)}</code>`; }
      if (tag === 'A') {
        const href = n.getAttribute('href') || '', t = this.target(href, env.src.path, env.byKey, env.pages), text = kids();
        if (t) return `<a href="#p=${t.id}">${text || 'Sayfa'}</a>`;
        return /^(https?:|mailto:)/i.test(href) ? `<a href="${esc(href)}">${text || esc(href)}</a>` : text;
      }
      const keep = { STRONG: 'b', B: 'b', EM: 'i', I: 'i', U: 'u', DEL: 's', S: 's', CODE: 'code' }[tag];
      if (keep) return `<${keep}>${kids()}</${keep}>`;
      if (/border-bottom/.test(n.getAttribute('style') || '')) return `<u>${kids()}</u>`;
      return kids();
    };
    return clean([...node.childNodes].map(go).join('')).replace(/^(\s|<br>)+|(\s|<br>)+$/g, '');
  },
  async file(href, src, ctx) {
    const path = this.resolve(href, src.path), f = path !== null && ctx.files.get(path);
    if (!f || /\.html$/i.test(path)) return null;
    const name = path.split('/').pop(), mime = MIME[name.split('.').pop().toLowerCase()] || ({ gif: 'image/gif', webp: 'image/webp', svg: 'image/svg+xml' })[name.split('.').pop().toLowerCase()] || '';
    const id = uid(), blob = await Zip.read(f, mime);
    await Store.req('files', 'readwrite', s => s.put({ id, blob: new Blob([blob], { type: mime }), name, synced: false }));
    ctx.report.files++;
    return { fileId: id, name, mime, size: blob.size };
  },
  async walk(root, out, depth, env) {
    let text = [];
    const flush = () => {
      if (!text.length) return;
      const w = document.createElement('div');
      text.forEach(n => w.append(n.cloneNode(true)));
      const h = this.inline(w, env);
      if (h) out.push(this.block('p', h, depth));
      text = [];
    };
    for (const n of [...root.childNodes]) {
      if (n.nodeType === 3 || (n.nodeType === 1 && !this.BLOCKS.has(n.tagName) && !n.querySelector?.('ul,ol,p,div,table,figure,details,blockquote,pre,img:not(.icon)') && n.tagName !== 'IMG')) { text.push(n); continue; }
      if (n.nodeType !== 1) continue;
      flush();
      await this.walkOne(n, out, depth, env);
    }
    flush();
  },
  async item(li, type, out, depth, env, extra) {
    const isBlock = n => this.BLOCKS.has(n.tagName) && !n.classList.contains('checkbox');
    const kids = [...li.childNodes].filter(n => n.nodeType === 1 && isBlock(n));
    out.push(this.block(type, this.inline(li, env, n => isBlock(n) && li === n.parentNode || n.classList?.contains('checkbox') || n.tagName === 'INPUT'), depth, extra));
    for (const k of kids) await this.walkOne(k, out, depth + 1, env);
  },
  async walkOne(n, out, depth, env) {
    const tag = n.tagName, c = n.classList, add = (type, html, extra) => out.push(this.block(type, html, depth, extra));
    if (['STYLE', 'SCRIPT', 'HEADER'].includes(tag) || (tag === 'TABLE' && c.contains('properties'))) return;
    if (/^H[1-6]$/.test(tag)) return add('h' + Math.min(3, +tag[1]), this.inline(n, env));
    if (tag === 'HR') return add('hr', '');
    if (tag === 'NAV') return c.contains('table_of_contents') ? add('toc', '') : this.walk(n, out, depth, env);
    if (tag === 'PRE') { const code = n.cloneNode(true); return add('code', esc(code.textContent.replace(/\n$/, '')).replace(/\n/g, '<br>')); }
    if (tag === 'UL' || tag === 'OL') {
      for (const li of n.children) {
        const d = li.querySelector(':scope > details');
        if (c.contains('toggle') || (d && li.children.length === 1)) { if (d) await this.walkOne(d, out, depth, env); else await this.walk(li, out, depth, env); continue; }
        const box = li.querySelector(':scope > .checkbox, :scope > input[type=checkbox]');
        if (c.contains('to-do-list') || box) await this.item(li, 'todo', out, depth, env, { checked: !!box && (box.classList.contains('checkbox-on') || box.hasAttribute('checked')) });
        else await this.item(li, tag === 'OL' ? 'num' : 'bul', out, depth, env);
      }
      return;
    }
    if (tag === 'DETAILS') {
      const s = n.querySelector(':scope > summary');
      add('toggle', s ? this.inline(s, env) : '', { open: false });
      const rest = n.cloneNode(true);
      rest.querySelector(':scope > summary')?.remove();
      rest.querySelectorAll(':scope > .indented').forEach(d => d.replaceWith(...d.childNodes));
      return this.walk(rest, out, depth + 1, env);
    }
    if (tag === 'BLOCKQUOTE') return this.item(n, 'quote', out, depth, env);
    if (c.contains('callout')) {
      const parts = [...n.children], body = parts.length > 1 ? parts.at(-1) : n, ic = parts.length > 1 ? parts[0].textContent.trim() : '';
      const ps = [...body.children].filter(k => this.BLOCKS.has(k.tagName)), first = ps[0]?.tagName === 'P' ? ps.shift() : null;
      const own = first ? this.inline(first, env) : this.inline(body, env, k => ps.includes(k));
      add('callout', [ic && ic !== '💡' ? esc(ic) : '', own].filter(Boolean).join(' '));
      for (const k of ps) await this.walkOne(k, out, depth + 1, env);
      return;
    }
    if (tag === 'TABLE') {
      if (c.contains('collection-content')) { env.x.tables.push(n); return add('ndb', '', { table: env.x.tables.length - 1 }); }
      const rows = [...n.querySelectorAll('tr')].map(tr => [...tr.children].map(td => this.inline(td, env)));
      const w = Math.max(0, ...rows.map(r => r.length));
      if (w) add('table', '', { rows: rows.map(r => [...r, ...Array(w - r.length).fill('')]) });
      return;
    }
    const link = tag === 'P' || tag === 'FIGURE' || tag === 'DIV' ? this.only(n) : null;
    if (link) {
      const t = this.target(link.getAttribute('href'), env.src.path, env.byKey, env.pages);
      if (t) return add(t.parent === env.src ? 'sub' : 'link', '', { page: t.id });
      const f = await this.file(link.getAttribute('href'), env.src, env);
      if (f) {
        out.push(this.block(/^image\//.test(f.mime) ? 'image' : 'file', '', depth, f));
        const cap = n.querySelector('figcaption');
        if (cap?.textContent.trim()) add('p', this.inline(cap, env));
        return;
      }
    }
    const mark = n.querySelector?.(':scope > a.bookmark');
    if (mark) {
      const url = mark.getAttribute('href') || '', t = [...mark.querySelectorAll('.bookmark-title,.bookmark-description')].map(e => e.textContent.trim()).filter(Boolean).join(' · ');
      add('p', /^https?:/i.test(url) ? `<a href="${esc(url)}">${esc(t || url)}</a>${t ? ' ' + esc(url) : ''}` : esc(t));
      const cap = n.querySelector('figcaption');
      if (cap?.textContent.trim()) add('p', this.inline(cap, env));
      return;
    }
    if (tag === 'IMG') {
      const f = await this.file(n.getAttribute('src'), env.src, env);
      if (f) add('image', '', f);
      else if (/^https?:/i.test(n.getAttribute('src') || '')) add('p', `<a href="${esc(n.getAttribute('src'))}">Resim bağlantısı</a>`);
      return;
    }
    if (tag === 'P') {
      if (!n.querySelector('ul,ol,p,div,table,figure,details,blockquote,pre,img:not(.icon)')) return add('p', this.inline(n, env));
      return this.item(n, 'p', out, depth, env);
    }
    return this.walk(n, out, c.contains('indented') ? depth + 1 : depth, env); // sütunlar alt alta açılır
  },
  // içinde tek bağlantı olan satır (alt sayfa, dosya, resim)
  only(n) {
    const a = n.querySelectorAll('a[href]');
    if (a.length !== 1) return null;
    const rest = n.cloneNode(true);
    rest.querySelectorAll('a[href],figcaption,.icon').forEach(x => x.remove());
    return rest.textContent.trim() ? null : a[0];
  },

  /* veritabanları: satırların özellikleri kendi sayfalarından, yoksa tablodan okunur */
  value(cell, type) {
    if (type === 'checkbox') return !!cell.querySelector('.checkbox-on,input[checked]');
    const tags = [...cell.querySelectorAll('.selected-value')].map(s => s.textContent.trim());
    if (tags.length) return tags.join(', ');
    const br = cell.cloneNode(true);
    br.querySelectorAll('br').forEach(b => b.replaceWith(' '));
    return br.textContent.replace(/\s+/g, ' ').trim();
  },
  rows(made, byKey) {
    const byId = new Map(made.map(x => [x.page.id, x]));
    for (const x of made) {
      const kept = [];
      for (const b of x.page.blocks) {
        if (b.type !== 'ndb') { kept.push(b); continue; }
        const t = x.tables[b.table], heads = [...t.querySelectorAll('thead th')].map(th => ({ name: this.label(th) }));
        const body = [...t.querySelectorAll('tbody tr')], lone = x.page.blocks.length === 1 && !x.page.db;
        const host = lone ? x : { src: x.src, page: { id: x.page.id + '-db' + b.table, parent: x.page.id, title: '', icon: '🗃', blocks: [] }, props: [], art: null, extra: true };
        if (!lone) {
          const h = t.previousElementSibling;
          if (h && /collection-title/.test(h.className)) host.page.title = h.textContent.trim();
          made.push(host);
          kept.push({ id: b.id, type: 'db', html: '', page: host.page.id });
        } else if (host.page.icon === '📄') host.page.icon = '🗃';
        const items = body.map(tr => {
          const a = tr.querySelector('a[href]'), hit = a && this.target(a.getAttribute('href'), x.src.path, byKey), cells = [...tr.children];
          let r = hit && byId.get(hit.id);
          const at = Math.max(0, cells.findIndex(c => /cell-title/.test(c.className) || c.contains(a)));
          if (!r && !(hit && Store.pages[hit.id])) {
            r = { src: x.src, extra: true, props: [], page: { id: `${host.page.id}-r${body.indexOf(tr)}`, parent: host.page.id, title: cells[at]?.textContent.trim() || '', icon: '📄', blocks: [this.block('p', '')] } };
            made.push(r);
          }
          return { r, cells, at };
        }).filter(i => i.r);
        const titleAt = items[0]?.at ?? 0, props = [];
        // tablo görünümünde gizli olan özellikler satır sayfalarında bulunur
        for (const it of items) for (const p of it.r.props) if (p.name && !heads.some(h => h.name === p.name)) heads.push({ name: p.name });
        heads.forEach((h, i) => {
          if (i === titleAt || !h.name) return;
          const own = items.map(it => it.r.props.find(p => p.name === h.name)).find(Boolean);
          let type = own?.type || '';
          const cells = items.map(it => it.cells[i]).filter(Boolean);
          if (!type) type = cells.some(c => c.querySelector('.checkbox')) ? 'checkbox' : cells.some(c => c.querySelector('time')) ? 'date' : cells.some(c => c.querySelector('.selected-value')) ? 'multi_select' : 'text';
          const vals = items.map(it => { const p = it.r.props.find(q => q.name === h.name); return p ? this.value(p.cell, type) : it.cells[i] ? this.value(it.cells[i], type) : ''; });
          const some = vals.filter(v => v !== '' && v !== false);
          const kind = type === 'checkbox' ? 'check'
            : ['select', 'status', 'multi_select'].includes(type) && some.every(v => !v.includes(',')) ? 'select'
            : ['date', 'created_time', 'last_edited_time'].includes(type) && some.every(v => this.date(v)) ? 'date'
            : type === 'number' && some.every(v => /^-?\d+(\.\d+)?$/.test(v)) ? 'number' : type === 'url' ? 'url' : 'text';
          const prop = { id: `p${i}-${host.page.id}`, name: h.name, type: kind };
          if (kind === 'select') prop.options = [...new Set(some)];
          props.push(prop);
          items.forEach((it, k) => { const v = kind === 'date' ? this.date(vals[k] || '') : vals[k]; if (v !== '' && v != null) (it.r.page.props ||= {})[prop.id] = v; });
        });
        host.page.db = { view: 'table', props };
        items.forEach(it => { it.r.page.parent = host.page.id; it.r.inDb = true; });
      }
      x.page.blocks = kept;
      // veritabanına bağlanamayan özellikler kaybolmasın
    }
    for (const x of made) {
      if (x.props.length && !x.inDb) {
        x.page.blocks.unshift(this.block('table', '', 0, { rows: x.props.map(p => [esc(p.name), esc(String(p.type === 'checkbox' ? (this.value(p.cell, 'checkbox') ? '✓' : '—') : this.value(p.cell, p.type)))]) }));
      }
      if (x.page.db && x.page.blocks.length) x.page.blocks = x.page.blocks.filter(b => b.html || b.rows || b.page);
    }
    this.made = byId; this.all = made;
  },
  // kaynakta olup Defter'e geçmeyen kelimeler
  missing(x) {
    if (!x.art) return [];
    const src = x.art.cloneNode(true);
    src.querySelectorAll('style,script,.icon,svg,table.collection-content,.page-header-icon,.katex-html,nav').forEach(e => e.remove());
    src.querySelectorAll('td,th,p,li,div,h1,h2,h3,summary,figcaption,br,span.selected-value,a').forEach(e => { e.append(' '); e.before(' '); });
    src.querySelectorAll('ul,ol,figure,details,blockquote,pre,table').forEach(e => { e.before(' '); e.after(' '); });
    const have = new Map(), put = s => this.words(s).forEach(w => have.set(w, (have.get(w) || 0) + 1));
    put(x.page.title);
    const linked = id => put(this.made.get(id)?.page.title || Store.pages[id]?.title);
    for (const b of x.page.blocks) { put(textOf(b.html || '')); (b.rows || []).flat().forEach(c => put(textOf(c))); put(b.name); if (b.page) linked(b.page); }
    x.props.forEach(p => put(p.name + ' ' + p.cell.textContent));
    return this.words(src.textContent).filter(w => { const n = have.get(w) || 0; if (n) { have.set(w, n - 1); return false; } return true; });
  },

  pick() {
    pickFile('.zip,application/zip', async f => {
      const line = el('p', { textContent: 'Dosya açılıyor…' });
      const d = $('#dlg');
      d.onclose = null;
      d.oncancel = e => e.preventDefault();
      d.replaceChildren(el('h3', { textContent: 'Notion aktarılıyor' }), line, el('p', { textContent: 'Bitene kadar pencereyi kapatmayın.' }));
      d.showModal();
      try {
        const r = await this.run(f, (i, n, name) => { line.textContent = `${i} / ${n}: ${name}`; });
        const undo = () => { r.ids.forEach(id => { const p = Store.pages[id]; if (p) { p.deleted = true; Store.touch(p); } }); d.close(); go(null); route(); toast('Aktarım geri alındı'); };
        const at = r.warn.slice(0, 200).map(([p, why]) => el('button', { className: 'line', textContent: `${Store.pages[p.id]?.title || p.path.split('/').pop()}: ${why}`, onclick: () => { d.close(); go(p.id); } }));
        d.oncancel = null;
        sheet(el('h3', { textContent: 'Aktarım bitti' }),
          el('p', { textContent: `${r.pages} sayfa ve ${r.files} dosya geldi.` + (r.skipped ? ` ${r.skipped} sayfa daha önce aktarıldığı için atlandı.` : '') }),
          el('p', { textContent: r.warn.length ? `${r.warn.length} sayfada kontrol edilecek yer var:` : 'Kelime kelime karşılaştırıldı, eksik metin yok.' }),
          ...at, ...(r.ids.length ? [el('button', { className: 'line', textContent: '↺ Bu aktarımı geri al', onclick: undo })] : []));
        if (r.ids.length) go(r.ids.map(id => Store.pages[id]).find(p => !p.parent)?.id || r.ids[0]);
        onLocalChange();
        route();
      } catch (e) {
        d.oncancel = null;
        sheet(el('h3', { textContent: 'Aktarılamadı' }), el('p', { textContent: e.message }));
      }
    });
  }
};
window.Notion = Notion;
