'use strict';
/* Veritabanı = db alanı olan sayfa; her kayıt onun alt sayfasıdır (içine yazı da yazılır) */
const PROP_TYPES = { text: 'Metin', number: 'Sayı', select: 'Seçim', check: 'Onay', date: 'Tarih', url: 'Bağlantı', rel: 'İlişki' };
const month = new Map();
const DB = {
  create(parent) {
    return Store.create(parent, { icon: '🗃', blocks: [], db: { view: 'table', props: [
      { id: uid(), name: 'Durum', type: 'select', options: ['Yapılacak', 'Sürüyor', 'Bitti'] },
      { id: uid(), name: 'Tarih', type: 'date' }] } });
  },
  rows(p) {
    let rows = Store.children(p.id).filter(r => !r.template);
    const { filter, sort } = p.db;
    const val = (r, id) => id === 'title' ? r.title : this.label(p.db.props.find(x => x.id === id), r.props?.[id]);
    if (filter?.q) rows = rows.filter(r => fold(val(r, filter.prop)).includes(fold(filter.q)));
    if (sort?.prop) rows.sort((a, b) => String(val(a, sort.prop)).localeCompare(String(val(b, sort.prop)), 'tr', { numeric: true }) * (sort.desc ? -1 : 1));
    return rows;
  },
  label(prop, v) {
    if (!prop || v == null) return '';
    if (prop.type === 'rel') return Store.pages[v]?.title || '';
    if (prop.type === 'check') return v ? '✓' : '';
    return String(v);
  },
  add(p, props = {}) {
    const r = Store.create(p.id, { props });
    return r;
  },
  set(row, prop, v) { row.props = { ...row.props, [prop.id]: v }; Store.touch(row); },
  // tek bir özellik için girdi alanı
  input(prop, row, after) {
    const v = row.props?.[prop.id];
    let e;
    if (prop.type === 'select' || prop.type === 'rel') {
      const opts = prop.type === 'select' ? prop.options.map(o => [o, o]) : Store.children(prop.target).map(r => [r.id, r.title || 'Başlıksız']);
      e = el('select', {}, el('option', { value: '', textContent: '—' }), ...opts.map(([value, textContent]) => el('option', { value, textContent })));
      e.value = v || '';
      const paint = () => { e.className = e.value ? 'chip' : 'chip none'; e.dataset.c = prop.type === 'select' ? Math.max(0, prop.options.indexOf(e.value)) % 7 : 0; };
      paint(); e.addEventListener('change', paint);
    } else if (prop.type === 'check') e = el('input', { type: 'checkbox', checked: !!v });
    else e = el('input', { type: { number: 'number', date: 'date', url: 'url' }[prop.type] || 'text', value: v ?? '', dir: 'auto' });
    if (prop.type === 'date') { const f = () => e.classList.toggle('none', !e.value); f(); e.addEventListener('change', f); }
    e.onchange = () => { this.set(row, prop, prop.type === 'check' ? e.checked : e.value); after?.(); };
    return e;
  },
  view(p, inline) {
    const box = el('div', { className: 'db' });
    const draw = () => {
      const bar = el('div', { className: 'dbbar' });
      if (inline) {
        const name = el('button', { className: 'dbname', textContent: `${p.icon} ${p.title || 'Adsız veritabanı'} ↗`, onclick: () => go(p.id) });
        bar.append(name);
      }
      for (const [v, t, ic] of [['table', 'Tablo', 'table-2'], ['board', 'Pano', 'square-kanban'], ['calendar', 'Takvim', 'calendar']])
        bar.append(el('button', { textContent: t, className: p.db.view === v ? 'on' : '', onclick: () => { p.db.view = v; Store.touch(p); draw(); UI.buzz(); UI.enter(box.querySelector('.scroll')); } }, icon(ic)));
      const menu = (textContent, fn) => { const b = el('button', { textContent, className: 'opens' }); b.onclick = () => fn(b); bar.append(b); };
      const fields = [{ id: 'title', name: 'Ad' }, ...p.db.props];
      menu(p.db.filter?.q ? `Filtre: ${p.db.filter.q}` : 'Filtre', b => openPop(b, [...fields.map(f => [f.name, async () => {
        const q = await ask(`"${f.name}" içinde ara`, p.db.filter?.q);
        if (q !== null) { p.db.filter = { prop: f.id, q }; Store.touch(p); draw(); }
      }]), ['✕ Filtreyi kaldır', () => { delete p.db.filter; Store.touch(p); draw(); }]]));
      menu('Sırala', b => openPop(b, [...fields.flatMap(f => [false, true].map(desc => [`${f.name} ${desc ? '↓' : '↑'}`, () => { p.db.sort = { prop: f.id, desc }; Store.touch(p); draw(); }])),
        ['✕ Sıralamayı kaldır', () => { delete p.db.sort; Store.touch(p); draw(); }]]));
      bar.append(el('button', { textContent: '＋ Kayıt', className: 'primary', onclick: () => { this.add(p); draw(); } }));
      box.replaceChildren(bar, el('div', { className: 'scroll' }, this[p.db.view](p, draw)));
    };
    draw();
    return box;
  },
  open: r => el('button', { className: 'open', textContent: '↗', title: 'Kaydı aç', onclick: () => go(r.id) }),
  name(r) {
    const i = el('input', { value: r.title, placeholder: 'Başlıksız', dir: 'auto' });
    i.onchange = () => { r.title = i.value; Store.touch(r); };
    return i;
  },
  table(p, draw) {
    const head = el('tr', {}, el('th', { textContent: 'Ad' }));
    for (const prop of p.db.props) {
      const b = el('button', { textContent: prop.name, className: 'opens' });
      b.prepend(icon({ number: 'hash', select: 'circle-chevron-down', check: 'square-check-big', date: 'calendar', url: 'link', rel: 'arrow-up-right' }[prop.type] || 'type'));
      b.onclick = () => openPop(b, this.propMenu(p, prop, draw));
      head.append(el('th', {}, b));
    }
    const plus = el('button', { textContent: '＋', title: 'Özellik ekle', className: 'opens' });
    plus.onclick = () => openPop(plus, Object.entries(PROP_TYPES).map(([type, label]) => [label, () => this.addProp(p, type, label, plus, draw)]));
    head.append(el('th', {}, plus));
    return el('table', { className: 'grid' }, head, ...this.rows(p).map(r => el('tr', {},
      el('td', { className: 'first' }, el('div', {}, this.name(r), this.open(r))),
      ...p.db.props.map(prop => el('td', {}, this.input(prop, r))), el('td'))));
  },
  async addProp(p, type, label, anchor, draw) {
    const prop = { id: uid(), name: await ask('Özelliğin adı', label), type };
    if (!prop.name) return;
    const done = () => { p.db.props.push(prop); Store.touch(p); draw(); };
    if (type === 'select') {
      const o = await ask('Seçenekler (virgülle ayır)', 'Bir, İki');
      if (o === null) return;
      prop.options = o.split(',').map(x => x.trim()).filter(Boolean);
      done();
    } else if (type === 'rel') {
      const dbs = Store.live().filter(x => x.db);
      openPop(anchor.isConnected ? anchor : $('#more'), dbs.map(d => [`${d.icon} ${d.title || 'Adsız veritabanı'}`, () => { prop.target = d.id; done(); }]));
    } else done();
  },
  propMenu(p, prop, draw) {
    const items = [['✎ Adını değiştir', async () => { const n = await ask('Yeni ad', prop.name); if (n) { prop.name = n; Store.touch(p); draw(); } }]];
    if (prop.type === 'select') items.push(['✎ Seçenekler', async () => {
      const o = await ask('Seçenekler (virgülle ayır)', prop.options.join(', '));
      if (o !== null) { prop.options = o.split(',').map(x => x.trim()).filter(Boolean); Store.touch(p); draw(); }
    }]);
    if (!['rel', 'check'].includes(prop.type)) items.push(['✨ Yapay zekâyla doldur', () => AI.fill(p, prop, draw)]);
    items.push(['🗑 Özelliği kaldır', () => { p.db.props = p.db.props.filter(x => x !== prop); Store.touch(p); draw(); }]);
    return items;
  },
  board(p, draw) {
    const prop = p.db.props.find(x => x.type === 'select');
    if (!prop) return el('p', { textContent: 'Pano için "Seçim" türünde bir özellik ekle (Tablo görünümünde ＋).' });
    const rows = this.rows(p);
    return el('div', { className: 'board' }, ...['', ...prop.options].map(opt => {
      const col = el('div', { className: 'col' }, el('b', { textContent: opt || 'Boş', className: opt ? 'chip' : 'chip none' }));
      col.firstChild.dataset.c = Math.max(0, prop.options.indexOf(opt)) % 7;
      col.ondragover = e => e.preventDefault();
      col.ondrop = e => {
        const r = Store.pages[e.dataTransfer.getData('text/plain')];
        if (r?.parent === p.id) { this.set(r, prop, opt); draw(); }
      };
      for (const r of rows.filter(x => (prop.options.includes(x.props?.[prop.id]) ? x.props[prop.id] : '') === opt)) {
        const card = el('div', { className: 'kart', draggable: true }, el('div', {}, this.name(r), this.open(r)), this.input(prop, r, draw));
        card.ondragstart = e => e.dataTransfer.setData('text/plain', r.id);
        col.append(card);
      }
      col.append(el('button', { textContent: '＋', onclick: () => { this.add(p, { [prop.id]: opt }); draw(); } }));
      return col;
    }));
  },
  calendar(p, draw) {
    const prop = p.db.props.find(x => x.type === 'date');
    if (!prop) return el('p', { textContent: 'Takvim için "Tarih" türünde bir özellik ekle (Tablo görünümünde ＋).' });
    const m = month.get(p.id) || new Date(new Date().getFullYear(), new Date().getMonth(), 1);
    const go_ = d => { month.set(p.id, new Date(m.getFullYear(), m.getMonth() + d, 1)); draw(); };
    const rows = this.rows(p), grid = el('div', { className: 'cal' });
    ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'].forEach(d => grid.append(el('b', { textContent: d })));
    for (let i = (m.getDay() + 6) % 7; i > 0; i--) grid.append(el('span'));
    const days = new Date(m.getFullYear(), m.getMonth() + 1, 0).getDate();
    for (let d = 1; d <= days; d++) {
      const iso = `${m.getFullYear()}-${String(m.getMonth() + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      const cell = el('div', {}, el('button', { textContent: d, title: 'Bu güne kayıt ekle', onclick: () => go(this.add(p, { [prop.id]: iso }).id) }));
      rows.filter(r => r.props?.[prop.id] === iso).forEach(r => cell.append(el('button', { className: 'ev', textContent: r.title || 'Başlıksız', dir: 'auto', onclick: () => go(r.id) })));
      grid.append(cell);
    }
    return el('div', {}, el('div', { className: 'dbbar' },
      el('button', { textContent: '‹', onclick: () => go_(-1) }),
      el('b', { textContent: m.toLocaleDateString('tr', { month: 'long', year: 'numeric' }) }),
      el('button', { textContent: '›', onclick: () => go_(1) })), grid);
  }
};
