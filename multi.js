'use strict';
/* Birden çok satırda metin seçimi. Her satır ayrı yazı alanı olduğu için tarayıcı bunu tek başına yapamaz:
   seçim ikinci satıra geçince alanlar geçici olarak kilitlenir, seçim bütün sayfada serbest dolaşır. */
const Multi = {
  on: false, press: null, last: null,
  rows: () => [...document.querySelectorAll('#blocks > .row:not([hidden])')],
  host: n => n && elementOf(n)?.closest('#blocks > .row > .content'),
  // ekrandaki noktaya en yakın yazı konumu
  point(x, y) {
    const rows = this.rows();
    if (!rows.length) return null;
    const near = rows.map(r => [r, r.getBoundingClientRect()]).map(([r, b]) => [r, b, Math.max(b.top - y, y - b.bottom, 0) * 1000 + Math.max(b.left - x, x - b.right, 0)]).sort((a, b) => a[2] - b[2])[0];
    const c = near[0].querySelector(':scope > .content');
    if (!c) return { node: near[0], offset: y > near[1].top + near[1].height / 2 ? near[0].childNodes.length : 0 };
    const b = c.getBoundingClientRect(), r = document.caretRangeFromPoint(Math.min(b.right - 2, Math.max(b.left + 2, x)), Math.min(b.bottom - 5, Math.max(b.top + 5, y)));
    if (r && c.contains(r.startContainer)) return { node: r.startContainer, offset: r.startOffset };
    return { node: c, offset: y > b.top + b.height / 2 ? c.childNodes.length : 0 };
  },
  start() {
    if (this.on) return;
    this.on = true;
    document.activeElement?.blur?.();
    document.querySelectorAll('#blocks > .row > .content').forEach(c => { c.contentEditable = 'false'; });
    document.body.classList.add('multi');
  },
  stop() {
    if (!this.on) return;
    this.on = false;
    document.querySelectorAll('#blocks > .row > .content').forEach(c => { c.contentEditable = 'true'; });
    document.body.classList.remove('multi');
    $('#fmt').hidden = true;
  },
  select(a, f) { if (a && f) getSelection().setBaseAndExtent(a.node, a.offset, f.node, f.offset); },
  // seçimdeki satırlar: [blok, öncesi, seçili, sonrası] (html)
  parts() {
    const s = getSelection();
    if (!s.rangeCount) return [];
    const r = s.getRangeAt(0), all = Editor.page.blocks;
    return this.rows().filter(w => r.intersectsNode(w)).map(w => {
      const b = all.find(x => x.id === w.dataset.id), c = w.querySelector(':scope > .content');
      if (!c) return { b, c: null };
      const html = (sn, so, en, eo) => { const q = document.createRange(); q.selectNodeContents(c); if (sn) q.setStart(sn, so); if (en) q.setEnd(en, eo); const d = el('div'); d.append(q.cloneContents()); return clean(d.innerHTML); };
      const from = c.contains(r.startContainer), to = c.contains(r.endContainer);
      return { b, c, pre: from ? html(null, 0, r.startContainer, r.startOffset) : '', mid: html(from && r.startContainer, r.startOffset, to && r.endContainer, r.endOffset), post: to ? html(r.endContainer, r.endOffset) : '' };
    });
  },
  // sonda yalnız başlangıcına değen satır sayılmaz
  picked() { const p = this.parts(); if (p.length > 1 && p.at(-1).c && !textOf(p.at(-1).mid) && textOf(p.at(-1).post)) p.pop(); return p; },
  blocks() { return this.picked().map(x => x.b); },
  // işlem bitince sayfanın damgası kaydedilir; araya yazı girerse Ctrl+Z tarayıcınındır
  remember() { const l = this.last = { page: Editor.page, blocks: structuredClone(Editor.page.blocks) }; setTimeout(() => { l.stamp = l.page.updated; }); },
  undo() {
    const l = this.last;
    if (!l || l.page !== Editor.page) return false;
    this.last = null;
    this.stop();
    l.page.blocks = l.blocks;
    Editor.render(l.page); Editor.save();
    return true;
  },
  // seçileni siler, kalan iki ucu birleştirir ve imleci oraya koyar
  remove() {
    const p = this.parts();
    if (!p.length) return null;
    this.remember();
    const first = p.find(x => x.c), last = [...p].reverse().find(x => x.c), all = Editor.page.blocks;
    let keep = first?.b;
    const at = all.indexOf(p[0].b), gone = new Set(p.map(x => x.b));
    if (!keep) keep = { id: uid(), type: 'p', html: '' };
    const caret = textOf(first?.pre || '').replace(/\n/g, '').length;
    keep.html = clean((first?.pre || '') + (last?.post || ''));
    if (!first?.pre && p.length > 1) keep.type = keep.type === 'code' ? 'p' : keep.type;
    Editor.page.blocks = all.filter(b => !gone.has(b));
    Editor.page.blocks.splice(at, 0, keep);
    this.stop();
    Editor.render(Editor.page); Editor.focus(keep, caret); Editor.save();
    return keep;
  },
  copy(e) {
    const p = this.picked();
    Clip.put(e, p.map(x => x.c ? { ...structuredClone(x.b), html: x.mid } : structuredClone(x.b)));
  },
  // kalın, italik gibi biçimler her satıra ayrı uygulanır
  format(cmd) {
    const len = h => textOf(h).replace(/\n/g, '').length;
    const p = this.picked().filter(x => x.c && x.b.type !== 'code').map(x => ({ b: x.b, a: len(x.pre), z: len(x.pre) + len(x.mid) })).filter(x => x.z > x.a);
    if (!p.length) return;
    this.remember();
    this.stop();
    const spot = (c, n) => { const w = document.createTreeWalker(c, NodeFilter.SHOW_TEXT); let t, l; while ((t = w.nextNode())) { l = t; if (n <= t.length) return { node: t, offset: n }; n -= t.length; } return { node: l || c, offset: l ? l.length : 0 }; };
    const content = b => Editor.rowOf(b.id).querySelector('.content');
    const pick = x => { const c = content(x.b); c.focus(); this.select(spot(c, x.a), spot(c, x.z)); };
    const have = p.map(x => { pick(x); return document.queryCommandState(cmd); }), want = !have.every(Boolean);
    p.forEach((x, i) => { if (have[i] !== want) { pick(x); document.execCommand(cmd); x.b.html = clean(content(x.b).innerHTML); } });
    const kept = this.last;
    Editor.save();
    this.start();
    this.select(spot(content(p[0].b), p[0].a), spot(content(p.at(-1).b), p.at(-1).z));
    this.last = kept;
  },
  // seçili satırları tek paragraf yapar
  join(list = this.blocks()) {
    const t = list.filter(isText);
    if (t.length < 2) return toast('Birleştirmek için en az iki yazı satırı seç');
    this.remember();
    this.stop();
    t[0].html = t.map(b => b.html.trim()).filter(Boolean).reduce((a, h) => a ? Wrap.glue(a, h) : h, '');
    const gone = new Set(t.slice(1));
    Editor.page.blocks = Editor.page.blocks.filter(b => !gone.has(b));
    Editor.render(Editor.page); Editor.focus(t[0]); Editor.save();
    toast(t.length + ' satır birleştirildi', 'Geri al', () => this.undo());
  },
  all() { const c = this.rows(); if (!c.length) return; this.start(); this.select({ node: c[0], offset: 0 }, { node: c.at(-1), offset: c.at(-1).childNodes.length }); },
  // klavyeyle başlatma: Shift+ok satırın ucundayken
  extend(dir) {
    const s = getSelection(), a = { node: s.anchorNode, offset: s.anchorOffset }, f = { node: s.focusNode, offset: s.focusOffset };
    const next = this.step(this.host(f.node), dir);
    if (!next) return false;
    this.start();
    this.select(a, next);
    return true;
  },
  step(c, dir) {
    const rows = this.rows(), r = rows[rows.indexOf(c?.closest('.row')) + dir];
    if (!r) return null;
    const n = r.querySelector(':scope > .content') || r;
    return { node: n, offset: dir > 0 ? n.childNodes.length : 0 };
  }
};
window.Multi = Multi;

/* kopyalanan metindeki sahte satır sonları (PDF, tarama, dar sütun) paragrafa çevrilir */
const Wrap = {
  glue: (a, h) => /[\p{L}]-$/u.test(a) && /^\p{Ll}/u.test(h) ? a.slice(0, -1) + h : a + ' ' + h,
  size: t => t.replace(/[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g, '').length,
  mark: /^\s*([-*+•◦▪–]\s|\(?\d{1,3}[.)-]\s|#{1,3} |[>|]|```|\[[ xX]?\])/,
  // satırların hangileri bir öncekinin devamı?
  follows(lines) {
    const len = lines.map(l => this.size(l.trim())), full = len.filter(Boolean).sort((a, b) => a - b);
    if (full.length < 2) return lines.map(() => false);
    const max = full[Math.min(full.length - 1, Math.floor(full.length * .92))];
    // çok kısa satırlar (şiir, liste) ve zaten paragraf olan uzun satırlar ellenmez
    if (max < 38 || max > 170) return lines.map(() => false);
    return lines.map((l, i) => {
      const a = (lines[i - 1] || '').trim(), t = l.trim();
      if (!i || !a || !t || this.mark.test(t) || /^#{1,3} /.test(a)) return false;
      const ended = /[.!?؟۔:؛…]["»”’)\]\d]*$/.test(a);
      if (/[,،;-]$/.test(a) || (/^\p{Ll}/u.test(t) && len[i - 1] >= max * .5)) return true;
      return len[i - 1] >= max * (ended ? .93 : .7);
    });
  },
  text(text) {
    if (text.includes('```')) return { text, joined: 0 };
    const lines = text.split('\n'), f = this.follows(lines), out = [];
    let joined = 0;
    lines.forEach((l, i) => { if (f[i]) { out[out.length - 1] = this.glue(out.at(-1).trimEnd(), l.trim()); joined++; } else out.push(l); });
    return { text: out.join('\n'), joined };
  },
  // açık sayfadaki bölünmüş satırları toparlar
  page() {
    const src = Editor.page.blocks, plain = b => b.type === 'p' && !b.g, out = [];
    let joined = 0;
    for (let i = 0; i < src.length;) {
      let j = i;
      while (j < src.length && plain(src[j]) && (src[j].indent || 0) === (src[i].indent || 0) && textOf(src[j].html).trim()) j++;
      if (j - i < 2) { out.push(src[i++]); continue; }
      const run = src.slice(i, j), f = this.follows(run.map(b => textOf(b.html).replace(/\n/g, ' ')));
      run.forEach((b, k) => { if (f[k]) { const p = out.at(-1); out[out.length - 1] = { ...p, html: clean(this.glue(p.html.trimEnd(), b.html.trimStart())) }; joined++; } else out.push(b); });
      i = j;
    }
    if (!joined) return toast('Bölünmüş satır bulunamadı');
    Multi.remember();
    Editor.page.blocks = out;
    Editor.render(Editor.page); Editor.save();
    toast(joined + ' satır birleştirildi', 'Geri al', () => Multi.undo());
  }
};
window.Wrap = Wrap;

document.addEventListener('pointerdown', e => {
  if (Multi.on && !e.target.closest('#fmt,#pop,dialog,#toast')) {
    if (e.shiftKey && e.target.closest('#page')) { // Shift+tık: seçimi buraya uzat
      e.preventDefault();
      const s = getSelection();
      return Multi.select({ node: s.anchorNode, offset: s.anchorOffset }, Multi.point(e.clientX, e.clientY));
    }
    Multi.stop();
    getSelection().removeAllRanges();
  }
  Multi.press = null;
  if (e.button || e.pointerType === 'touch' || !e.target.closest('#page') || $('#blocks').hidden) return;
  const inText = e.target.closest('#blocks > .row > .content');
  if (e.shiftKey && inText && Multi.host(getSelection().anchorNode) && Multi.host(getSelection().anchorNode) !== inText) {
    e.preventDefault();
    const s = getSelection(), a = { node: s.anchorNode, offset: s.anchorOffset };
    Multi.start();
    return Multi.select(a, Multi.point(e.clientX, e.clientY));
  }
  if (!inText && e.target.closest('button,input,select,td,a,img,audio,video,iframe,h1,#props,#dbmain,#below,.db')) return;
  Multi.press = { x: e.clientX, y: e.clientY, at: inText ? Multi.point(e.clientX, e.clientY) : null, row: inText };
}, true);
document.addEventListener('pointermove', e => {
  const p = Multi.press;
  if (!p || !(e.buttons & 1)) { Multi.press = null; return; }
  if (!Multi.on) {
    if (Math.hypot(e.clientX - p.x, e.clientY - p.y) < 6) return;
    if (p.row) { const b = p.row.getBoundingClientRect(); if (e.clientY >= b.top - 1 && e.clientY <= b.bottom + 1 && (e.target === p.row || p.row.contains(e.target) || !e.target.closest('#blocks > .row > .content'))) return; }
    p.at ||= Multi.point(p.x, p.y);
    Multi.start();
  }
  e.preventDefault();
  const box = $('#page').getBoundingClientRect();
  if (e.clientY < box.top + 40) $('#page').scrollTop -= 16;
  if (e.clientY > box.bottom - 40) $('#page').scrollTop += 16;
  Multi.select(p.at, Multi.point(e.clientX, e.clientY));
}, true);
document.addEventListener('pointerup', () => {
  if (Multi.press && Multi.on) {
    Multi.dragged = Date.now();
    if (getSelection().isCollapsed) Multi.stop();
  }
  Multi.press = null;
}, true);
// sürükleme bitince boş alana tıklanmış sayılmasın
document.addEventListener('click', e => { if (Date.now() - (Multi.dragged || 0) < 80) { e.stopPropagation(); e.preventDefault(); } }, true);

document.addEventListener('keydown', e => {
  const mod = e.ctrlKey || e.metaKey, k = keyOf(e);
  if (!Multi.on) {
    if (mod && !e.shiftKey && k === 'z' && Multi.last && Multi.last.stamp === Multi.last.page.updated && Multi.undo()) e.preventDefault();
    return;
  }
  if ($('#dlg').open || e.target.closest?.('input,textarea')) return;
  const eat = () => { e.preventDefault(); e.stopPropagation(); };
  if (mod && k === 'a') { eat(); return Multi.all(); }
  if (mod && 'biu'.includes(k)) { eat(); return Multi.format({ b: 'bold', i: 'italic', u: 'underline' }[k]); }
  if (mod && k === 'z') { eat(); return Multi.undo(); }
  if (mod || ['Shift', 'Control', 'Alt', 'Meta', 'CapsLock'].includes(e.key)) return;
  if (e.key === 'Escape') { eat(); Multi.stop(); return getSelection().removeAllRanges(); }
  if (e.key === 'Backspace' || e.key === 'Delete') { eat(); return Multi.remove(); }
  if (e.key === 'Tab') {
    eat();
    const list = Multi.blocks();
    list.forEach(b => { b.indent = Math.max(0, Math.min(5, (b.indent || 0) + (e.shiftKey ? -1 : 1))); Editor.rowOf(b.id).style.setProperty('--ind', b.indent); });
    Editor.number(); return Editor.save();
  }
  if (e.key.startsWith('Arrow')) {
    eat();
    const s = getSelection(), up = e.key === 'ArrowUp' || e.key === 'ArrowLeft';
    if (e.shiftKey) {
      if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
        const f = Multi.step(elementOf(s.focusNode).closest('#blocks > .row')?.querySelector(':scope > .content') || elementOf(s.focusNode), up ? -1 : 1);
        if (f) Multi.select({ node: s.anchorNode, offset: s.anchorOffset }, f);
      } else s.modify('extend', e.key === 'ArrowLeft' ? 'left' : 'right', mod ? 'word' : 'character');
      return;
    }
    const list = Multi.picked().filter(x => x.c), x = up ? list[0] : list.at(-1);
    if (!x) return Multi.stop();
    const n = textOf(up ? x.pre : x.pre + x.mid).replace(/\n/g, '').length;
    Multi.stop();
    return Editor.focus(x.b, n);
  }
  if (e.key === 'Enter') { eat(); const b = Multi.remove(); if (b && isText(b)) Editor.split(b, Editor.rowOf(b.id).querySelector('.content')); return; }
  if (e.key.length === 1) Multi.remove(); // harf, silinen yere yazılır
}, true);
document.addEventListener('copy', e => { if (Multi.on) Multi.copy(e); });
document.addEventListener('cut', e => { if (Multi.on) { Multi.copy(e); Multi.remove(); } });
document.addEventListener('paste', e => {
  if (!Multi.on) return;
  const b = Multi.remove();
  if (b) Editor.paste(e, b, Editor.rowOf(b.id).querySelector('.content'));
});

/* Blok kopyalama: yazısı olmayan bloklar (çizgi, tablo, resim, sayfa bağlantısı) da panoya gider. */
const Clip = {
  plain(b) {
    const mark = { bul: '- ', num: '1. ', todo: b.checked ? '[x] ' : '[ ] ' }[b.type];
    const body = isText(b) ? (mark || '') + textOf(b.html) : toMarkdown({ icon: '', title: '', blocks: [b] }).split('\n\n').slice(1).join('\n\n').trim();
    return '    '.repeat(b.indent || 0) + body;
  },
  html(b) {
    if (b.type === 'hr') return '<hr>';
    if (b.rows) return '<table>' + b.rows.map(r => '<tr>' + r.map(c => `<td dir="auto">${clean(c)}</td>`).join('') + '</tr>').join('') + '</table>';
    if (!isText(b)) return `<p dir="auto">${esc(this.plain(b))}</p>`;
    const t = { h1: 'h1', h2: 'h2', h3: 'h3', quote: 'blockquote', code: 'pre' }[b.type] || 'p';
    const mark = { bul: '• ', num: '1. ', todo: b.checked ? '☑ ' : '☐ ' }[b.type] || '';
    return `<${t} dir="auto">${mark}${clean(b.html)}</${t}>`;
  },
  put(e, list) {
    e.clipboardData.setData('text/plain', list.map(b => this.plain(b)).join('\n'));
    e.clipboardData.setData('text/html', list.map(b => this.html(b)).join(''));
    e.clipboardData.setData('application/x-defter', JSON.stringify(list));
    e.preventDefault();
  },
  // düğme ve menüden kopyalama
  copy(list) {
    const once = e => { e.stopImmediatePropagation(); this.put(e, list); };
    addEventListener('copy', once, { capture: true, once: true });
    document.execCommand('copy');
    removeEventListener('copy', once, true);
    toast(list.length > 1 ? list.length + ' satır kopyalandı' : 'Kopyalandı');
  },
  selected: () => Editor.page ? Editor.page.blocks.filter(b => Editor.selected.has(b.id)) : [],
  // seçili bloklara klavye: yazı alanında değilken
  free: e => Editor.selected.size && !Multi.on && !$('#dlg').open && !e.target.closest?.('input,textarea,[contenteditable=true]'),
  only(b) {
    document.activeElement?.blur?.();
    Editor.selected.clear();
    getSelection().removeAllRanges();
    Blocks.toggleSelect(b);
  },
  drop() {
    Editor.selected.clear();
    document.querySelectorAll('#blocks > .row.selected').forEach(r => r.classList.remove('selected'));
    Blocks.selectionBar();
  }
};
window.Clip = Clip;
document.addEventListener('copy', e => { if (Clip.free(e)) Clip.put(e, Clip.selected()); });
document.addEventListener('cut', e => { if (Clip.free(e)) { const l = Clip.selected(); Clip.put(e, l); Editor.removeMany(l); } });
document.addEventListener('paste', e => {
  if (!Clip.free(e)) return;
  let list;
  try { list = JSON.parse(e.clipboardData.getData('application/x-defter')); } catch {}
  list ||= fromMarkdown(e.clipboardData.getData('text/plain').replace(/\r/g, ''));
  if (!list.length) return;
  e.preventDefault();
  const at = Editor.page.blocks.indexOf(Clip.selected().at(-1)) + 1;
  Editor.page.blocks.splice(at, 0, ...Clip.fresh(list));
  Editor.render(Editor.page); Editor.save();
});
Clip.fresh = list => list.map(x => ({ ...x, id: uid(), g: undefined, type: x.type === 'sub' || x.type === 'db' ? 'link' : x.type, html: clean(x.html || ''), ...(x.rows ? { rows: x.rows.map(r => r.map(clean)) } : {}) }));
document.addEventListener('keydown', e => {
  if (!Clip.free(e) || e.ctrlKey || e.metaKey) return;
  if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); Editor.removeMany(Clip.selected()); }
  else if (e.key === 'Escape') Clip.drop();
});
// çizgiye, resme, içindekilere tıklamak o bloğu seçer
document.addEventListener('click', e => {
  const row = e.target.closest?.('#blocks > .row');
  if (!row || e.target.closest('.handle,button,a') || !(row.matches('.t-hr, .t-toc') || (row.matches('.t-image') && e.target.matches('img')))) return;
  const b = Editor.page.blocks.find(x => x.id === row.dataset.id);
  if (b) Clip.only(b);
});
document.addEventListener('pointerdown', e => {
  if (Editor.selected.size && !e.ctrlKey && !e.metaKey && !e.shiftKey && !e.target.closest('.row.selected,.handle,#selbar,#pop,dialog,#toast,header')) Clip.drop();
}, true);
