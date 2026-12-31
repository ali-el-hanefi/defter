'use strict';
/* Office tarzı biçim çubuğu: yazı tipi, boyut, yazı rengi, vurgu. Seçime, seçili bloklara ya da imlecin satırına uygulanır. */
const Fmt = {
  sizes: [8, 9, 10, 11, 12, 14, 16, 18, 20, 24, 28, 32, 36, 48, 72],
  fonts: [['Inter', 'Inter'], ['Source Serif', 'Kitap'], ['Amiri (Arapça)', 'Amiri'], ['Times New Roman', '"Times New Roman"'], ['Arial', 'Arial'], ['Calibri', 'Calibri'], ['Cambria', 'Cambria'], ['Georgia', 'Georgia'], ['Verdana', 'Verdana'], ['Courier New', '"Courier New"'], ['Traditional Arabic', '"Traditional Arabic"']],
  inks: ['#000000', '#5b615d', '#ffffff', '#c00000', '#ff0000', '#e36c09', '#b58900', '#00803c', '#00a6a6', '#0070c0', '#1f3864', '#7030a0', '#c2185b', '#795548'],
  marks: ['#fff176', '#ffd180', '#ffab91', '#f8bbd0', '#e1bee7', '#bbdefb', '#b2ebf2', '#c8e6c9', '#dcedc8', '#d7ccc8', '#e0e0e0', '#ffff00', '#00ff00', '#00ffff'],
  tags: ['a', 'span', 'b', 'i', 'u', 's', 'code'],
  saved: null, pending: null,

  // html <-> aynı biçimdeki yazı parçaları
  runs(html) {
    const out = [], doc = new DOMParser().parseFromString('<body>' + html, 'text/html');
    const walk = (node, ctx) => {
      for (const n of node.childNodes) {
        if (n.nodeType === 3) out.push({ t: n.nodeValue, ctx });
        else if (n.nodeName === 'BR') out.push({ br: true, t: '', ctx });
        else if (n.nodeType === 1) {
          const c = { ...ctx }, tag = { STRONG: 'b', EM: 'i' }[n.nodeName] || n.nodeName.toLowerCase();
          if (tag === 'a') c.a = n.getAttribute('href');
          else if (tag === 'span') { c.span = { ...ctx.span }; for (const p of STYLE_PROPS) { const v = n.style.getPropertyValue(p); if (v) c.span[p] = v; } }
          else if (this.tags.includes(tag)) c[tag] = true;
          walk(n, c);
        }
      }
    };
    walk(doc.body, {});
    return out;
  },
  build(runs, depth = 0) {
    const tag = this.tags[depth];
    if (!tag) return runs.map(r => r.br ? '<br>' : esc(r.t)).join('');
    const key = r => tag === 'span' ? Object.entries(r.ctx.span || {}).sort().map(([k, v]) => k + ':' + v).join(';') : String(r.ctx[tag] || '');
    let out = '';
    for (let i = 0, j; i < runs.length; i = j) {
      const k = key(runs[i]);
      for (j = i + 1; j < runs.length && key(runs[j]) === k; j++);
      const inner = this.build(runs.slice(i, j), depth + 1);
      out += !k ? inner : tag === 'span' ? `<span style="${esc(k)}">${inner}</span>` : tag === 'a' ? `<a href="${esc(k)}">${inner}</a>` : `<${tag}>${inner}</${tag}>`;
    }
    return out;
  },
  // a..z arasındaki karakterlerin biçimini değiştirir
  change(html, a, z, fn) {
    const out = [];
    let at = 0;
    for (const r of this.runs(html)) {
      const from = at, to = at += r.t.length;
      if (r.br || to <= a || from >= z) { out.push(r); continue; }
      const i = Math.max(a - from, 0), j = Math.min(z - from, r.t.length);
      if (i) out.push({ ...r, t: r.t.slice(0, i) });
      const ctx = { ...r.ctx, span: { ...r.ctx.span } };
      fn(ctx);
      out.push({ t: r.t.slice(i, j), ctx });
      if (j < r.t.length) out.push({ ...r, t: r.t.slice(j) });
    }
    return clean(this.build(out));
  },

  host: n => n && elementOf(n).closest('#blocks > .row > .content, #blocks td'),
  length: c => c.textContent.length,
  offset(c, node, off) { const r = document.createRange(); r.selectNodeContents(c); r.setEnd(node, off); return r.toString().length; },
  spot(c, n) {
    const w = document.createTreeWalker(c, NodeFilter.SHOW_TEXT);
    let t, l;
    while ((t = w.nextNode())) { l = t; if (n <= t.length) return [t, n]; n -= t.length; }
    return [l || c, l ? l.length : 0];
  },
  select(c, a, z) { c.focus(); getSelection().setBaseAndExtent(...this.spot(c, a), ...this.spot(c, z)); },
  remember() {
    const s = getSelection();
    if (!s.rangeCount) return;
    const r = s.getRangeAt(0), c = this.host(r.startContainer);
    if (c && c.contains(r.endContainer)) this.saved = { c, a: this.offset(c, r.startContainer, r.startOffset), z: this.offset(c, r.endContainer, r.endOffset) };
    else if (!document.activeElement?.closest?.('#ribbon, #swatches')) this.saved = null;
  },
  targets() {
    if (Editor.selected.size) return [...Editor.selected].flatMap(id => [...(Editor.rowOf(id)?.querySelectorAll(':scope > .content, td') || [])]).map(c => ({ c, a: 0, z: this.length(c) }));
    if (Multi.on) return Multi.picked().filter(x => x.c).map(x => { const a = textOf(x.pre).replace(/\n/g, '').length; return { c: x.c, a, z: a + textOf(x.mid).replace(/\n/g, '').length }; });
    const s = this.saved;
    if (!s?.c.isConnected) return [];
    return [s.a === s.z ? { c: s.c, a: 0, z: this.length(s.c), caret: s.a } : { ...s }];
  },
  apply(fn) {
    const list = this.targets().filter(x => !x.c.closest('.t-code'));
    if (!list.length) return toast('Önce yazıya tıkla ya da bir yer seç');
    const one = list.length === 1 && !Editor.selected.size && !Multi.on && list[0];
    // boş satır: biçim, yazılan ilk harften itibaren geçerli olur
    if (one && !this.length(one.c)) { this.pending = { c: one.c, fns: [...(this.pending?.c === one.c ? this.pending.fns : []), fn] }; this.select(one.c, 0, 0); return toast('Yazmaya başlayınca uygulanacak'); }
    Undo.cut();
    for (const x of list) this.write(x.c, this.change(x.c.innerHTML, x.a, x.z, fn));
    Undo.h.forEach(e => e.key = null);
    if (one) { if (one.caret === undefined) this.select(one.c, one.a, one.z); else this.select(one.c, one.caret, one.caret); this.remember(); }
    else if (Multi.on) { const a = list[0], b = list.at(-1); getSelection().setBaseAndExtent(...this.spot(a.c, a.a), ...this.spot(b.c, b.z)); }
    UI.buzz(6);
  },
  write(c, html) {
    c.innerHTML = html;
    if (c.tagName === 'TD') return c.dispatchEvent(new Event('input'));
    const b = Editor.page.blocks.find(x => x.id === c.closest('.row').dataset.id);
    b.html = html;
    Editor.save();
  },
  set(prop, value) { this.apply(ctx => { if (value) ctx.span[prop] = value; else delete ctx.span[prop]; }); },
  clear() { this.apply(ctx => { for (const k of ['span', 'b', 'i', 'u', 's', 'code']) delete ctx[k]; }); },
  toggle(cmd) {
    if (Multi.on) return Multi.format(cmd);
    const tag = { bold: 'b', italic: 'i', underline: 'u', strikeThrough: 's' }[cmd], list = this.targets();
    const on = list.every(x => { let at = 0; return this.runs(x.c.innerHTML).every(r => { const from = at, to = at += r.t.length; return r.br || to <= x.a || from >= x.z || r.ctx[tag]; }); });
    this.apply(ctx => { if (on) delete ctx[tag]; else ctx[tag] = true; });
  },
  size() {
    const x = this.targets()[0];
    if (!x) return 12;
    const [n] = this.spot(x.c, x.a + (x.z > x.a ? 1 : 0));
    return Math.round(parseFloat(getComputedStyle(elementOf(n)).fontSize) * 0.75);
  },
  step(up) {
    const now = this.size();
    const next = up ? this.sizes.find(n => n > now) || this.sizes.at(-1) : [...this.sizes].reverse().find(n => n < now) || this.sizes[0];
    this.set('font-size', next + 'pt');
    $('#fmtSize').value = next;
  },

  ink(prop) { return ls.get(prop) || (prop === 'color' ? '#c00000' : '#fff176'); },
  paint(prop, value) {
    if (value) { ls.set(prop, value); $('#ribbon').style.setProperty('--' + prop, value); }
    this.set(prop, value);
  },
  swatches(prop, anchor) {
    const box = $('#swatches');
    if (!box.hidden && box.dataset.prop === prop) return box.hidden = true;
    const dot = v => { const b = el('button', { className: 'dot', title: v }); b.style.background = v; b.onclick = () => { box.hidden = true; this.paint(prop, v); }; return b; };
    const custom = el('input', { type: 'color', value: this.ink(prop) });
    custom.onchange = () => { box.hidden = true; this.paint(prop, custom.value); };
    box.dataset.prop = prop;
    box.replaceChildren(
      el('button', { className: 'none', textContent: prop === 'color' ? 'Otomatik renk' : 'Vurgu yok', onclick: () => { box.hidden = true; this.paint(prop, ''); } }),
      el('div', { className: 'dots' }, ...(prop === 'color' ? this.inks : this.marks).map(dot)),
      el('label', {}, custom, 'İstediğin renk…'));
    box.hidden = false;
    const r = anchor.getBoundingClientRect();
    box.style.top = r.bottom + 6 + 'px';
    box.style.left = Math.max(8, Math.min(r.left - 40, innerWidth - box.offsetWidth - 8)) + 'px';
  },

  mount() {
    const bar = $('#ribbon');
    const btn = (label, title, fn, extra = {}) => { const b = el('button', { title, ariaLabel: title, ...extra }, label); b.onclick = () => fn(b); return b; };
    const font = el('select', { id: 'fmtFont', title: 'Yazı tipi' }, el('option', { value: '-', textContent: 'Yazı tipi', hidden: true }), el('option', { value: '', textContent: 'Varsayılan' }),
      ...this.fonts.map(([t, v]) => el('option', { value: v, textContent: t })), el('option', { value: '+', textContent: 'Başka yazı tipi…' }));
    font.onchange = async () => {
      let v = font.value;
      font.value = '-';
      if (v === '+') { const name = (await ask('Cihazında kurulu yazı tipinin adı'))?.replace(/["';<>]/g, '').trim(); if (!name) return; v = `"${name}"`; }
      this.set('font-family', v && v + ', Amiri, sans-serif');
    };
    const size = el('select', { id: 'fmtSize', title: 'Yazı boyutu (punto)' }, el('option', { value: '-', textContent: 'Boyut', hidden: true }), el('option', { value: '', textContent: 'Oto' }),
      ...this.sizes.map(n => el('option', { value: n, textContent: n })));
    size.onchange = () => this.set('font-size', size.value && size.value + 'pt');
    const split = (prop, name, title) => el('span', { className: 'split ' + prop },
      btn(icon(name), title, () => this.paint(prop, this.ink(prop))), btn(icon('chevron-down'), title + ' seç', b => this.swatches(prop, b), { className: 'arrow' }));
    bar.replaceChildren(font, size,
      btn('A−', 'Küçült (Ctrl+Shift+<)', () => this.step(false)), btn('A+', 'Büyüt (Ctrl+Shift+>)', () => this.step(true)), el('i'),
      btn(icon('bold'), 'Kalın', () => this.toggle('bold')), btn(icon('italic'), 'İtalik', () => this.toggle('italic')),
      btn(icon('underline'), 'Altı çizili', () => this.toggle('underline')), btn(icon('strikethrough'), 'Üstü çizili', () => this.toggle('strikeThrough')), el('i'),
      split('color', 'baseline', 'Yazı rengi'), split('background-color', 'highlighter', 'Vurgu rengi (Ctrl+Shift+H)'), btn(icon('remove-formatting'), 'Biçimi temizle', () => this.clear()));
    for (const p of ['color', 'background-color']) bar.style.setProperty('--' + p, this.ink(p));
    // düğmeye basınca yazıdaki seçim kaybolmasın
    bar.onmousedown = e => { if (e.target.tagName !== 'SELECT') e.preventDefault(); };
    $('#swatches').onmousedown = e => { if (e.target.tagName !== 'INPUT') e.preventDefault(); };
    const open = $('#fmtBtn'), show = on => { bar.hidden = !on; open.classList.toggle('on', on); $('#swatches').hidden = true; };
    open.replaceChildren(icon('a-large-small'));
    open.onmousedown = e => e.preventDefault();
    open.onclick = () => { ls.set('ribbon', bar.hidden ? '1' : '0'); show(bar.hidden); };
    show(ls.get('ribbon') !== '0');
    document.addEventListener('selectionchange', () => this.remember());
    addEventListener('pointerdown', e => { if (!e.target.closest('#swatches, #ribbon')) $('#swatches').hidden = true; }, true);
    document.addEventListener('input', e => {
      const p = this.pending;
      if (!p || e.target !== p.c || !this.length(p.c)) return;
      this.pending = null;
      const end = this.length(p.c);
      this.write(p.c, p.fns.reduce((h, fn) => this.change(h, 0, end, fn), p.c.innerHTML));
      this.select(p.c, end, end);
    });
    addEventListener('keydown', e => {
      if (!(e.ctrlKey || e.metaKey) || !e.shiftKey || e.altKey || $('#dlg').open) return;
      const fn = { Period: () => this.step(true), Comma: () => this.step(false), KeyH: () => this.paint('background-color', this.ink('background-color')) }[e.code];
      if (!fn) return;
      e.preventDefault(); e.stopPropagation();
      this.remember(); fn();
    }, true);
  }
};
window.Fmt = Fmt;
Fmt.mount();
