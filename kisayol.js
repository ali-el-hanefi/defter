'use strict';
/* Klavye kısayolları (Notion'daki düzen) ve küçük ipuçları. */
const Keys = {
  list: [
    ['Sayfa', [['Ara', 'Ctrl+K ya da Ctrl+P'], ['Yeni sayfa', 'Ctrl+Alt+N'], ['Geri / ileri git', 'Alt+← / Alt+→'], ['Üst sayfaya çık', 'Ctrl+Shift+U'],
      ['Kenar çubuğu', 'Ctrl+\\'], ['Açık / koyu', 'Ctrl+Shift+L'], ['Yapay zekâ', 'Ctrl+J'], ['Eşitle', 'Ctrl+S'], ['Bu liste', 'F1']]],
    ['Yazı', [['Kalın / italik / altı çizili', 'Ctrl+B / I / U'], ['Üstü çizili', 'Ctrl+Shift+S'], ['Yazıyı büyüt / küçült', 'Ctrl+Shift+> / <'], ['Vurgula', 'Ctrl+Shift+H'], ['Kod', 'Ctrl+E'], ['Bağlantı (yazı seçiliyken)', 'Ctrl+K'], ['Yorum', 'Ctrl+Shift+M'], ['Geri al / yinele', 'Ctrl+Z / Ctrl+Y']]],
    ['Blok', [['Metin, Başlık 1-3', 'Ctrl+Shift+0 … 3'], ['Yapılacak, madde, numara', 'Ctrl+Shift+4, 5, 6'], ['Açılır liste, kod, alt sayfa', 'Ctrl+Shift+7, 8, 9'],
      ['Blok menüsü', 'Ctrl+/'], ['Bloğu seç', 'Esc'], ['Seçimi gezdir / uzat', '↑ ↓ / Shift+↑ ↓'], ['Kopyala, kes, yapıştır', 'Ctrl+C, X, V'], ['Çoğalt', 'Ctrl+D'],
      ['Taşı', 'Ctrl+Shift+↑ ↓'], ['Girinti', 'Tab / Shift+Tab'], ['İşaretle, aç, sayfaya gir', 'Ctrl+Enter'], ['Bütün açılır listeler', 'Ctrl+Alt+T'], ['Her şeyi seç', 'Ctrl+A, Ctrl+A']]],
    ['Yazarken dönüşür', [['Başlık', '# ## ### ve boşluk'], ['Madde, numara, yapılacak', '-  1.  [] ve boşluk'], ['Alıntı, çizgi, kod', '>  ---  ```'], ['Kalın, italik', '**kalın**  *italik*'], ['Kod, üstü çizili', '`kod`  ~çizili~'], ['Komutlar, sayfa anma', '/  ve  @']]]
  ],
  help() {
    sheet(el('h3', { textContent: 'Klavye kısayolları' }), el('div', { className: 'keys' }, ...this.list.flatMap(([head, rows]) =>
      [el('h4', { textContent: head }), ...rows.map(([name, key]) => el('p', {}, el('span', { textContent: name }), el('kbd', { textContent: key })))])),
      el('p', { textContent: 'Kapatmak için Esc. İpuçlarını istemiyorsanız aşağıdan kapatın.' }),
      el('button', { className: 'line', textContent: ls.get('tips') === false ? 'İpuçlarını aç' : 'İpuçlarını kapat', onclick: () => { ls.set('tips', ls.get('tips') === false); $('#dlg').close(); } }));
  },
  tips: ['Boş satırda / yazınca bütün blok türleri açılır.', 'Esc bloğu seçer; sonra ↑ ↓ ile gezin, Ctrl+D ile çoğaltın.', 'Ctrl+Shift+1, 2, 3 satırı başlığa çevirir.',
    'Ctrl+Shift+↑ ↓ satırı yukarı aşağı taşır.', '**kalın** ve *italik* yazdıkça biçimlenir.', '@ yazıp sayfa adıyla başka sayfaya bağlantı verin.', 'Ayırıcı çizgiye tıklayın, Ctrl+C ile kopyalayın.', 'Ctrl+Enter yapılacak kutusunu işaretler.'],
  // oturum başına bir ipucu, yalnız klavyeli cihazlarda
  tip() {
    if (ls.get('tips') === false || YAN || !matchMedia('(pointer:fine)').matches || $('#dlg').open || !$('#toast').hidden) return;
    const n = ls.get('tipNo') || 0;
    ls.set('tipNo', n + 1);
    toast('İpucu: ' + this.tips[n % this.tips.length], 'Tüm kısayollar', () => this.help());
  },
  // yazılan ya da seçili bloklar
  target() {
    if (Multi.on) return Multi.blocks();
    if (Editor.selected.size) return Clip.selected();
    const row = document.activeElement?.closest?.('#blocks > .row');
    return row ? Editor.page.blocks.filter(b => b.id === row.dataset.id) : [];
  },
  caret() { const c = document.activeElement; if (!c?.matches?.('#blocks .content') || !getSelection().rangeCount) return null; return textOf(Editor.sides(c).before).replace(/\n/g, '').length; },
  // işlemden sonra imleç ya da blok seçimi yerinde kalsın
  keep(list, fn) {
    const sel = Editor.selected.size, at = this.caret();
    fn();
    Editor.render(Editor.page); Editor.save();
    const now = list.filter(b => Editor.rowOf(b.id));
    if (sel) now.forEach(b => { Editor.selected.add(b.id); Editor.rowOf(b.id).classList.add('selected'); }), Blocks.selectionBar();
    else if (now[0]) Editor.focus(now[0], at ?? 'end');
  },
  turn(list, type) {
    if (type === 'sub') return list.length === 1 && isText(list[0]) && Editor.convert(list[0], 'sub');
    const some = list.filter(isText);
    if (some.length) this.keep(some, () => some.forEach(b => { b.type = type; if (type === 'toggle') b.open = true; }));
  },
  move(list, d) {
    this.keep(list, () => {
      const all = Editor.page.blocks, set = new Set(list);
      for (const b of d < 0 ? list : [...list].reverse()) {
        const i = all.indexOf(b), other = all[i + d];
        if (other && !set.has(other)) { all[i] = other; all[i + d] = b; }
      }
    });
  },
  duplicate(list) {
    const copies = list.map(b => ({ ...structuredClone(b), id: uid(), g: undefined, type: b.type === 'sub' || b.type === 'db' ? 'link' : b.type }));
    this.keep(copies, () => Editor.page.blocks.splice(Editor.page.blocks.indexOf(list.at(-1)) + 1, 0, ...copies));
  },
  act(b) {
    const row = Editor.rowOf(b.id);
    if (b.type === 'todo') row.querySelector('input.mark').click();
    else if (b.type === 'toggle') row.querySelector('.tw').click();
    else if (b.page) go(b.page);
  },
  format(cmd) { Multi.on ? Multi.format(cmd) : document.execCommand(cmd); },
  code() {
    const s = getSelection();
    if (Multi.on || s.isCollapsed) return;
    const inside = elementOf(s.anchorNode).closest('code');
    if (inside) { inside.replaceWith(...inside.childNodes); document.activeElement.dispatchEvent(new Event('input')); }
    else document.execCommand('insertHTML', false, '<code>' + esc(s.toString()) + '</code>');
  },
  // true dönerse tuş bizimdir
  handle(e) {
    const mod = e.ctrlKey || e.metaKey, k = keyOf(e), s = getSelection();
    const inText = e.target.closest?.('#blocks .content, #title'), field = e.target.closest?.('input:not([type=checkbox]), textarea, select');
    if (e.key === 'F1') return this.help(), true;
    if ($('#dlg').open) return false;
    if (e.altKey && !mod && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) return history[e.key === 'ArrowLeft' ? 'back' : 'forward'](), true;
    const list = this.target();
    if (mod && e.altKey && !e.shiftKey && k === 't') {
      const t = Editor.page.blocks.filter(b => b.type === 'toggle'), open = !t.every(b => b.open);
      this.keep(list, () => t.forEach(b => b.open = open));
      return true;
    }
    // Ctrl+Alt Türkçe klavyede AltGr demektir: { [ ] } yazılabilsin diye dokunulmaz
    if (mod && e.altKey) return false;
    if (mod) {
      if (e.shiftKey) {
        const digit = /^Digit(\d)$/.exec(e.code);
        if (digit && list.length) return this.turn(list, ['p', 'h1', 'h2', 'h3', 'todo', 'bul', 'num', 'toggle', 'code', 'sub'][digit[1]]), true;
        if (k === 's' && inText) return this.format('strikeThrough'), true;
        if (k === 'l') return UI.theme(document.documentElement.classList.contains('dark') ? 'light' : 'dark'), true;
        if (k === 'u') { const up = current && Store.pages[current.parent]; if (up) go(up.id); return true; }
        if (k === 'm' && list.length) return Extras.comment(list[0]), true;
        if ((e.key === 'ArrowUp' || e.key === 'ArrowDown') && list.length && !Multi.on) return this.move(list, e.key === 'ArrowUp' ? -1 : 1), true;
      }
      if (e.key === '/' && list.length) return Editor.blockMenu(list[0], Editor.rowOf(list[0].id).querySelector('.handle')), true;
      if (e.key === '/') return this.help(), true;
      if (e.shiftKey) return false;
      if (field) return false;
      if ('biu'.includes(k) && inText && !Multi.on) return this.format({ b: 'bold', i: 'italic', u: 'underline' }[k]), true;
      if (k === 'e' && inText) return this.code(), true;
      if (k === 'k') return inText && !s.isCollapsed ? $('#fmt [title="Bağlantı"]')?.click() : Search.open(), true;
      if (k === 'p') return Search.open(), true;
      if (k === 'n') return newPage(), true;
      if (k === 'd' && list.length && !Multi.on) return this.duplicate(list), true;
      if (e.key === '\\' || e.code === 'Backslash') return $('#menu').click(), true;
      if (e.key === 'Enter' && list.length) return this.act(list[0]), true;
      return false;
    }
    if (field || !$('#pop').hidden || Multi.on) return false;
    // blok seçimi
    if (e.key === 'Escape' && inText && list.length) return Clip.only(list[0]), true;
    if (!Editor.selected.size) return false;
    const all = Editor.page.blocks, picked = Clip.selected();
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      const d = e.key === 'ArrowUp' ? -1 : 1, edge = d < 0 ? picked[0] : picked.at(-1), next = all[all.indexOf(edge) + d];
      if (!next) return true;
      if (!e.shiftKey) Editor.selected.clear();
      Blocks.toggleSelect(next);
      Editor.rowOf(next.id).scrollIntoView({ block: 'nearest' });
      return true;
    }
    if (e.key === 'Enter') { const b = picked[0]; Clip.drop(); if (isText(b)) Editor.focus(b); else this.act(b); return true; }
    return false;
  }
};
window.Keys = Keys;
addEventListener('keydown', e => {
  if (!Keys.handle(e)) return;
  e.preventDefault(); e.stopPropagation();
}, true);
setTimeout(() => Keys.tip(), 4000);
