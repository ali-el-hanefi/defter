'use strict';
/* Geri al / yinele. Sayfanın her kullanıcı değişikliğinden önceki hâli bellekte tutulur.
   Eşitleme ya da öteki pencere sayfayı değiştirirse geçmiş sıfırlanır: uzaktan gelen ezilmez. */
const Undo = {
  h: new Map(), gone: null,
  keys: ['title', 'icon', 'cover', 'blocks', 'props', 'db'],
  state(p) { return JSON.stringify(Object.fromEntries(this.keys.filter(k => p[k] !== undefined).map(k => [k, p[k]]))); },
  watch(p) {
    const s = this.state(p), e = this.h.get(p.id);
    if (!e || e.last !== s) this.h.set(p.id, { last: s, undo: [], redo: [] });
    this.buttons();
  },
  // yazarken her harf ayrı adım olmasın: hangi tek metin değişti?
  typed(a, b) {
    const x = JSON.parse(a), y = JSON.parse(b), rest = o => JSON.stringify({ ...o, title: 0, blocks: (o.blocks || []).map(q => ({ ...q, html: 0 })) });
    if (rest(x) !== rest(y)) return null;
    const changed = (y.blocks || []).filter((q, i) => q.html !== x.blocks[i].html);
    if (x.title !== y.title) return changed.length ? null : 'title';
    return changed.length === 1 ? changed[0].id : null;
  },
  note(p) {
    const e = this.h.get(p.id);
    if (!e) return;
    const s = this.state(p);
    if (s === e.last) return;
    this.gone = null;
    const now = Date.now(), key = this.typed(e.last, s);
    // aynı anda yapılan iki kayıt tek adımdır; kesintisiz yazı 4 saniyede bir bölünür
    const same = e.tick || (key && key === e.key && now - e.at < 1000 && now - e.start < 4000);
    if (!same) {
      e.undo.push(e.last);
      e.start = now;
      let size = e.undo.reduce((n, v) => n + v.length, 0);
      while (e.undo.length > 1 && (e.undo.length > 100 || size > 4e6)) size -= e.undo.shift().length;
    }
    Object.assign(e, { last: s, redo: [], key, at: now, tick: true });
    setTimeout(() => e.tick = false);
    this.buttons();
  },
  // biçim değişikliği kendi başına bir adımdır; yazıyla birleşmesin
  cut() { this.h.forEach(e => { e.key = null; e.tick = false; }); },
  can(back) {
    if (back && this.gone) return true;
    const e = current && this.h.get(current.id);
    return !!e && (back ? e.undo : e.redo).length > 0;
  },
  step(back) {
    Multi.stop();
    if (back && this.gone) { const restore = this.gone; this.gone = null; restore(); return this.buttons(); }
    const p = current && Store.pages[current.id], e = p && this.h.get(p.id);
    if (!e) return;
    if (this.state(p) !== e.last) return this.watch(p);
    const target = (back ? e.undo : e.redo).pop();
    if (!target) return;
    (back ? e.redo : e.undo).push(e.last);
    const before = JSON.parse(e.last), after = JSON.parse(target);
    e.last = target; e.key = null;
    this.keys.forEach(k => k in after ? p[k] = JSON.parse(JSON.stringify(after[k])) : delete p[k]);
    Store.touch(p);
    const y = $('#page').scrollTop, typing = document.activeElement?.isContentEditable;
    redraw();
    $('#page').scrollTop = y;
    // imleç değişen satıra gitsin (dokunmatikte klavye kendiliğinden açılmasın)
    const old = new Map((before.blocks || []).map(b => [b.id, JSON.stringify(b)]));
    const hit = (after.blocks || []).find(b => old.get(b.id) !== JSON.stringify(b));
    if (hit && (typing || !matchMedia('(pointer:coarse)').matches)) Editor.focus(hit);
    UI.buzz(8);
    this.buttons();
  },
  buttons() {
    for (const [id, back] of [['undoBtn', true], ['redoBtn', false]]) { const b = $('#' + id); if (b) b.disabled = !this.can(back); }
  }
};
window.Undo = Undo;

// her yeni tuş ya da dokunuş yeni adımdır (hızlı tuşta zamanlayıcı geç kalabiliyor)
for (const t of ['keydown', 'pointerdown']) addEventListener(t, () => Undo.h.forEach(e => e.tick = false), true);

// metin kutuları (arama, yapay zekâ, hücre) kendi geri almasını kullanır
const ownUndo = t => t?.closest?.('textarea, select, input:not([type=checkbox])') || $('#dlg').open;
addEventListener('keydown', e => {
  if (!(e.ctrlKey || e.metaKey) || e.altKey || ownUndo(e.target)) return;
  const k = keyOf(e), back = k === 'z' && !e.shiftKey, fwd = (k === 'z' && e.shiftKey) || k === 'y';
  if (!back && !fwd) return;
  e.preventDefault(); e.stopPropagation();
  Undo.step(back);
}, true);
// klavyedeki ya da sağ tık menüsündeki "Geri al"
addEventListener('beforeinput', e => {
  if (!/^history(Undo|Redo)$/.test(e.inputType) || ownUndo(e.target) || !e.cancelable) return;
  e.preventDefault();
  Undo.step(e.inputType === 'historyUndo');
}, true);
for (const [id, name, back] of [['undoBtn', 'undo-2', true], ['redoBtn', 'redo-2', false]]) {
  const b = $('#' + id);
  b.replaceChildren(icon(name));
  b.onpointerdown = e => e.preventDefault(); // imleç yazıda kalsın
  b.onclick = () => Undo.step(back);
}
Undo.buttons();
