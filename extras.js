'use strict';
/* küçük soru penceresi */
function ask(label, value = '', type = 'text') {
  return new Promise(ok => {
    const d = $('#dlg'), i = el('input', { type, value: value || '', dir: 'auto' });
    d.replaceChildren(el('form', { method: 'dialog' }, el('label', { textContent: label }), i,
      el('div', {}, el('button', { textContent: 'Vazgeç', value: 'no' }), el('button', { textContent: 'Tamam', value: 'ok', className: 'primary' }))));
    // ilk düğme Enter'ı yutmasın
    i.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); d.close('ok'); } };
    d.returnValue = '';
    d.onclose = () => ok(d.returnValue === 'ok' ? i.value : null);
    d.showModal();
    i.focus();
  });
}
function sheet(...nodes) {
  const d = $('#dlg');
  d.onclose = null;
  d.replaceChildren(...nodes, el('form', { method: 'dialog' }, el('div', {}, el('button', { textContent: 'Kapat' }))));
  d.showModal();
}

const TEMPLATES = {
  'Ders notu': '## Konu\n\n## İbare\n> \n## Notlar\n- \n## Sorular\n- [ ] ',
  'Günlük plan': '## Bugün tek şey\n- [ ] \n## Diğer işler\n- [ ] \n## Akşam muhasebesi\n',
  'Kitap okuma': '## Künye\n\n## Ana iddia\n\n## Alıntılar\n> \n## İtirazlarım\n- ',
  'Makale iskeleti': '## Problem\n\n## İddia\n\n## Deliller\n1. \n## Muhtemel itirazlar\n1. \n## Netice\n'
};

const Extras = {
  snaps: new Map(),
  /* sürüm geçmişi: en çok 10 dakikada bir, sayfa başına 20 kayıt (bu cihazda) */
  snapshot(p) {
    const now = Date.now();
    if (now - (this.snaps.get(p.id) || 0) < 600000) return;
    this.snaps.set(p.id, now);
    // yazma sırası korunduğu için burada okunan, değişiklikten ÖNCEKİ kayıttır
    Store.req('pages', 'readonly', s => s.get(p.id)).then(async old => {
      if (!old) { this.snaps.delete(p.id); return; }
      await Store.req('versions', 'readwrite', s => s.put({ id: p.id + '|' + now, data: { title: old.title, blocks: old.blocks, props: old.props } }));
      const keys = await Store.req('versions', 'readonly', s => s.getAllKeys(IDBKeyRange.bound(p.id + '|', p.id + '|~')));
      for (const k of keys.slice(0, -20)) await Store.req('versions', 'readwrite', s => s.delete(k));
    }).catch(() => {});
  },
  async history(p) {
    const list = await Store.req('versions', 'readonly', s => s.getAll(IDBKeyRange.bound(p.id + '|', p.id + '|~')));
    if (!list.length) return toast('Henüz eski sürüm yok');
    sheet(el('h3', { textContent: 'Sürüm geçmişi (bu cihaz)' }), ...list.reverse().map(v => el('button', {
      className: 'line', textContent: new Date(+v.id.split('|')[1]).toLocaleString('tr') + ' · ' + v.data.blocks.map(b => textOf(b.html)).join(' ').slice(0, 40),
      onclick: () => {
        this.snaps.delete(p.id); this.snapshot(p);
        Object.assign(p, structuredClone(v.data)); Store.touch(p); $('#dlg').close(); redraw(); toast('Sürüm geri yüklendi');
      }
    })));
  },
  header(p) {
    Files.release();
    const parent = Store.pages[p.parent];
    $('#props').replaceChildren(...(parent?.db ? parent.db.props.map(prop => el('label', {}, el('span', { textContent: prop.name }), DB.input(prop, p))) : []));
  },
  /* yorumlar ve geri bağlantılar */
  footer(p) {
    const out = [];
    const links = Store.live().filter(x => x !== p && x.blocks.some(b => b.page === p.id && b.type === 'link' || b.html?.includes(`href="#p=${p.id}"`)));
    if (links.length) out.push(el('h4', { textContent: 'Bu sayfaya bağlananlar' }), ...links.map(x => el('button', { className: 'line', textContent: `${x.icon} ${x.title || 'Başlıksız'}`, onclick: () => go(x.id) })));
    if (p.comments?.length) out.push(el('h4', { textContent: 'Yorumlar' }), ...p.comments.map(c => el('div', { className: 'yorum' },
      el('small', { textContent: new Date(c.at).toLocaleString('tr') + (c.quote ? ' · “' + c.quote + '”' : '') }),
      el('p', { textContent: c.text, dir: 'auto' }),
      el('button', { textContent: '✓ Çöz', onclick: () => { p.comments = p.comments.filter(x => x !== c); Store.touch(p); this.footer(p); } }))));
    $('#below').replaceChildren(...out);
    for (const c of document.querySelectorAll('#blocks > .row')) c.classList.toggle('commented', !!p.comments?.some(x => x.block === c.dataset.id));
  },
  async comment(b) {
    const p = current, text = await ask('Yorum');
    if (!text) return;
    p.comments = [...(p.comments || []), { id: uid(), block: b?.id, quote: b ? textOf(b.html).slice(0, 40) : '', text, at: Date.now() }];
    Store.touch(p); this.footer(p);
  },
  /* hatırlatıcı: uygulama kapalıyken de çalışsın diye Google Takvim'e yazılır */
  async remind(text) {
    const when = await ask('Ne zaman hatırlatayım?', '', 'datetime-local');
    if (!when) return;
    const f = d => d.toISOString().replace(/[-:]|\.\d{3}/g, '');
    const start = new Date(when);
    window.open('https://calendar.google.com/calendar/render?' + new URLSearchParams({ action: 'TEMPLATE', text: text || 'Defter', dates: f(start) + '/' + f(new Date(+start + 18e5)), details: location.href }), '_blank', 'noopener');
  },
  async html(p) {
    const parts = [];
    for (const b of p.blocks) {
      const h = clean(b.html);
      const tag = { h1: 'h2', h2: 'h3', h3: 'h4', quote: 'blockquote', callout: 'blockquote', code: 'pre' }[b.type];
      if (b.type === 'image') {
        const blob = await Files.get(b.fileId);
        if (blob) parts.push(`<img style="max-width:100%" src="${await new Promise(ok => { const r = new FileReader(); r.onload = () => ok(r.result); r.readAsDataURL(blob); })}">`);
      } else if (b.rows) parts.push('<table border="1" cellpadding="6" style="border-collapse:collapse">' + b.rows.map(r => '<tr>' + r.map(c => `<td dir="auto">${clean(c)}</td>`).join('') + '</tr>').join('') + '</table>');
      else if (b.type === 'hr') parts.push('<hr>');
      else if (tag) parts.push(`<${tag} dir="auto">${h}</${tag}>`);
      else {
        const mark = { bul: '• ', num: '– ', todo: b.checked ? '☑ ' : '☐ ', toggle: '▸ ' }[b.type] || '';
        parts.push(`<p dir="auto" style="margin-inline-start:${(b.indent || 0) * 24}px">${mark}${h || esc(textOf(toMarkdown({ icon: '', title: '', blocks: [b] }).split('\n\n')[1] || ''))}</p>`);
      }
    }
    return `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${esc(p.title)}</title><body style="max-width:720px;margin:auto;padding:16px;font:16px/1.6 system-ui"><h1 dir="auto">${esc(p.icon + ' ' + p.title)}</h1>${parts.join('\n')}`;
  },
  async share(p) {
    const name = (p.title || 'Sayfa').replace(/[\\/:*?"<>|]/g, ' ') + '.html';
    const html = await this.html(p);
    const file = new File([html], name, { type: 'text/html' });
    if (navigator.canShare?.({ files: [file] })) return navigator.share({ files: [file], title: p.title }).catch(() => {});
    download(name, html);
  },
  copyTree(src, parent, extra = {}) {
    const id = uid(), map = new Map();
    const blocks = src.blocks.map(b => {
      const n = { ...structuredClone(b), id: uid() };
      // alt sayfalar ve satır içi veritabanları da kopyalanır
      if ((b.type === 'sub' || b.type === 'db') && Store.pages[b.page]) n.page = this.copyTree(Store.pages[b.page], id).id;
      map.set(b.page, n.page);
      return n;
    });
    const p = { id, parent, title: src.title, icon: src.icon, cover: src.cover, font: src.font, full: src.full, blocks, created: Date.now(), ...(src.db && { db: structuredClone(src.db) }), ...(src.props && { props: structuredClone(src.props) }), ...extra };
    Store.touch(p);
    Store.children(src.id).filter(c => !map.has(c.id)).forEach(c => this.copyTree(c, id));
    return p;
  },
  newMenu(anchor) {
    openPop(anchor, [
      ['📄 Boş sayfa', () => newPage()],
      ['🗃 Veritabanı', () => go(DB.create(null).id)],
      '-', ['Şablondan başla', null, { head: true }],
      ...Object.entries(TEMPLATES).map(([name, md]) => ['✦ ' + name, () => go(Store.create(null, { title: name, blocks: fromMarkdown(md) }).id)]),
      ...Store.live().filter(p => p.template).map(t => ['★ ' + (t.title || 'Şablon'), () => go(this.copyTree(t, null).id)])
    ]);
  },
  pageMenu(anchor) {
    const p = current, set = (k, v) => () => { p[k] = v; Store.touch(p); UI.page(p); };
    openPop(anchor, [
      ['Sade yazı', set('font', null), { icon: 'type', on: p.font !== 'serif' }],
      ['Kitap yazısı', set('font', 'serif'), { icon: 'book-open', on: p.font === 'serif' }],
      ['Geniş sayfa', set('full', !p.full), { icon: 'maximize-2', on: !!p.full }],
      '-',
      ['＋ Alt sayfa', () => newPage(p.id)],
      ['Bölünmüş satırları birleştir', () => Wrap.page(), { icon: 'list' }],
      ...(Merge.original(p) ? [['⧉ Asıl sayfayla birleştir', () => Merge.copy(p)]] : []),
      ['⧉ Sayfayı çoğalt', () => go(this.copyTree(p, p.parent, { title: p.title + ' (kopya)' }).id)],
      ['↪ Taşı', () => pagePicker(anchor, t => { p.parent = t.id; Store.touch(p); redraw(); }, t => !subtree(p).includes(t) && !t.db)],
      ['⇱ En üste taşı', () => { p.parent = null; Store.touch(p); redraw(); }],
      '-',
      ['★ Şablon olarak kaydet', () => { this.copyTree(p, null, { template: true }); toast('"＋ Sayfa" menüsüne eklendi'); }],
      ...Store.live().filter(t => t.template).map(t => [`✕ "${t.title}" şablonunu sil`, () => subtree(t).forEach(x => { x.deleted = true; Store.touch(x); })]),
      '-',
      ['💬 Yorum ekle', () => this.comment()],
      ['⏰ Hatırlat', () => this.remind(p.title)],
      ['🕘 Sürüm geçmişi', () => this.history(p)],
      '-',
      ['↗ Paylaş', () => Share.open(p)],
      ['🖨 Yazdır / PDF', () => print()],
      ['✨ Yapay zekâ işlemleri', () => AI.menu(anchor, [])],
      ['⚙ Gemini ayarları', () => AI.setup()],
      ['⤒ Markdown indir', () => download((p.title || 'Sayfa').replace(/[\\/:*?"<>|]/g, ' ') + '.md', toMarkdown(p))],
      '-',
      ['🗑 Sayfayı sil', () => deletePage(p)]
    ]);
  },
  /* Android'de "Paylaş → Defter" ile gelen içerik */
  start() {
    const q = new URLSearchParams(location.search);
    // Android kabuğundan paylaşılan dosyalar
    const shared = JSON.parse(q.get('dosyalar') || '[]').filter(f => /^\d+$/.test(f.id));
    if (shared.length && Native.android) {
      history.replaceState(null, '', location.pathname);
      const p = Store.create(null, { title: q.get('title') || shared[0].name, icon: '📌' });
      go(p.id); route();
      (async () => {
        for (const f of shared) { const blob = await (await fetch('__yerel/' + f.id)).blob(); await Blocks.drop([new File([blob], f.name, { type: f.type })]); }
      })().catch(() => toast('Paylaşılan dosya alınamadı'));
      return;
    }
    const text = [q.get('text'), q.get('url')].filter(Boolean).join('\n');
    if (!text && !q.get('title')) return;
    history.replaceState(null, '', location.pathname);
    let box = Store.live().find(p => p.title === 'Kırpılanlar' && !p.parent);
    box ||= Store.create(null, { title: 'Kırpılanlar', icon: '📌' });
    const blocks = fromMarkdown(text).map(b => (b.html = b.html.replace(/(^|\s)(https?:\/\/[^\s<]+)/g, '$1<a href="$2">$2</a>'), b));
    go(Store.create(box.id, { title: q.get('title') || text.slice(0, 60), blocks: blocks.length ? blocks : [{ id: uid(), type: 'p', html: '' }] }).id);
  }
};
window.Extras = Extras;
