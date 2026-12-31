'use strict';
// tür, ad, simge, açıklama
const TYPES = [
  ['p', 'Metin', 'type', 'Düz yazı'], ['h1', 'Başlık 1', 'heading-1', 'Büyük bölüm başlığı · # + boşluk'], ['h2', 'Başlık 2', 'heading-2', 'Orta boy başlık · ## + boşluk'], ['h3', 'Başlık 3', 'heading-3', 'Küçük başlık · ### + boşluk'],
  ['bul', 'Madde listesi', 'list', 'İşaretli liste · - + boşluk'], ['num', 'Numaralı liste', 'list-ordered', 'Sıralı liste · 1. + boşluk'], ['todo', 'Yapılacak', 'list-todo', 'Tiklenebilir iş · [] + boşluk'],
  ['quote', 'Alıntı', 'quote', 'İbare veya söz · > + boşluk'], ['callout', 'Not kutusu', 'lightbulb', 'Öne çıkan not'], ['code', 'Kod', 'code', 'Kod parçası · ``` yazın'],
  ['toggle', 'Açılır liste', 'circle-chevron-down', 'İçini gizler, açınca gösterir'], ['table', 'Tablo', 'table-2', 'Basit tablo'], ['columns', 'Sütunlar', 'columns-2', 'Yan yana metin'],
  ['image', 'Resim', 'image', 'Cihazından yükle'], ['file', 'Dosya', 'paperclip', 'Ses, video, PDF veya başka dosya'], ['link', 'Sayfa bağlantısı', 'arrow-up-right', 'Var olan bir sayfaya git'],
  ['toc', 'İçindekiler', 'list', 'Başlıklardan oluşan dizin'],
  ['hr', 'Ayırıcı', 'minus', 'Bölümleri ayıran çizgi · --- yazın'], ['sub', 'Alt sayfa', 'file-text', 'Bu sayfanın içinde yeni sayfa'], ['db', 'Veritabanı', 'square-kanban', 'Tablo, pano ve takvim']
];
const TEXT = ['p', 'h1', 'h2', 'h3', 'bul', 'num', 'todo', 'quote', 'callout', 'code', 'toggle'];
const isText = b => TEXT.includes(b.type);
const SHORTCUTS = [[/^### /, 'h3'], [/^## /, 'h2'], [/^# /, 'h1'], [/^[-*] /, 'bul'], [/^1[.)] /, 'num'],
  [/^\[ ?\] /, 'todo'], [/^> /, 'quote'], [/^``` ?$/, 'code'], [/^--- ?$/, 'hr']];
const LISTS = ['bul', 'num', 'todo'];

const Editor = {
  page: null,
  render(page) {
    this.page = page;
    closePop();
    $('#blocks').replaceChildren(...page.blocks.map(b => this.row(b)));
    this.number();
    this.selected.clear();
    Blocks.selectionBar();
  },
  row(b) {
    const row = el('div', { className: 'row t-' + b.type });
    row.dataset.id = b.id;
    row.style.setProperty('--ind', b.indent || 0);
    const handle = el('button', { className: 'handle', tabIndex: -1, title: 'Sürükle ya da menü için tıkla' });
    handle.append(icon('grip-vertical'));
    Blocks.handle(handle, b);
    row.append(handle);
    if (b.type === 'hr') row.append(el('hr'));
    else if (Blocks.custom[b.type]) row.append(Blocks.custom[b.type](b, this.page));
    else if (b.type === 'sub') {
      const p = Store.pages[b.page];
      const a = el('button', { className: 'sublink', dir: 'auto', textContent: p && !p.deleted ? `${p.icon} ${p.title || 'Başlıksız'}` : '🗑 Silinmiş sayfa' });
      a.onclick = () => p && !p.deleted && go(p.id);
      row.append(a);
    } else {
      if (b.type === 'todo') {
        const c = el('input', { type: 'checkbox', checked: !!b.checked, className: 'mark' });
        c.onchange = () => { b.checked = c.checked; UI.buzz(c.checked ? [8, 30, 14] : 8); row.classList.toggle('done', c.checked); this.save(); };
        row.append(c);
        row.classList.toggle('done', !!b.checked);
      } else if (b.type === 'toggle') {
        const t = el('button', { className: 'mark tw' + (b.open ? ' open' : ''), textContent: '▸' });
        t.onclick = () => { b.open = !b.open; t.classList.toggle('open', b.open); UI.buzz(); this.visibility(); this.save(); };
        row.append(t);
      } else if (b.type === 'bul' || b.type === 'num' || b.type === 'callout') {
        row.append(el('span', { className: 'mark', textContent: b.type === 'bul' ? '•' : '' }, ...(b.type === 'callout' ? [icon('lightbulb')] : [])));
      }
      const c = el('div', { className: 'content', contentEditable: 'true', dir: b.type === 'code' ? 'ltr' : 'auto', spellcheck: b.type !== 'code' });
      c.innerHTML = clean(b.html);
      c.dataset.ph = b.type === 'p' ? "Yaz, ya da komutlar için '/'" : TYPES.find(t => t[0] === b.type)?.[1] || '';
      c.addEventListener('beforeinput', e => this.before(e, b, c));
      c.addEventListener('input', () => this.input(b, c));
      c.addEventListener('keydown', e => this.key(e, b, c));
      c.addEventListener('paste', e => this.paste(e, b, c));
      row.append(c);
    }
    return row;
  },
  selected: new Set(),
  // kapalı açılır listenin altındaki girintili satırlar gizlenir
  visibility() {
    // yan yana satırlar: aynı gruptaki ardışık satırlar eni paylaşır
    const all = this.page.blocks;
    for (let i = 0; i < all.length;) {
      let j = i + 1;
      if (all[i].g) while (j < all.length && all[j].g === all[i].g) j++;
      for (let k = i; k < j; k++) { const row = this.rowOf(all[k].id); if (row) { row.style.setProperty('--w', 100 / (j - i) + '%'); row.classList.toggle('yanli', j - i > 1); } }
      i = j;
    }
    let limit = null;
    for (const b of this.page.blocks) {
      const d = b.indent || 0;
      if (limit !== null && d <= limit) limit = null;
      const row = this.rowOf(b.id);
      if (row) row.hidden = limit !== null;
      if (limit === null && b.type === 'toggle' && !b.open) limit = d;
    }
  },
  // bir satır ve (kapalı açılır listeyse) gizlediği satırlar
  group(b) {
    const all = this.page.blocks, i = all.indexOf(b);
    let j = i + 1;
    if (b.type === 'toggle' && !b.open) while (j < all.length && (all[j].indent || 0) > (b.indent || 0)) j++;
    return all.slice(i, j);
  },
  number() {
    this.visibility();
    const n = [];
    this.page.blocks.forEach(b => {
      const d = b.indent || 0;
      n.length = d + 1;
      if (b.type !== 'num') { n[d] = 0; return; }
      n[d] = (n[d] || 0) + 1;
      const m = this.rowOf(b.id)?.querySelector('.mark');
      if (m) m.textContent = n[d] + '.';
    });
  },
  rowOf(id) { return $(`#blocks [data-id="${CSS.escape(id)}"]`); },
  index(b) { return this.page.blocks.indexOf(b); },
  save() { Store.touch(this.page); },
  redraw(b) { this.rowOf(b.id).replaceWith(this.row(b)); this.number(); },
  insert(at, b) {
    // yan yana duran satırların arasına giren yeni satır grubun altına iner
    const list = this.page.blocks;
    if (!b.g) while (at > 0 && list[at]?.g && list[at - 1].g === list[at].g) at++;
    this.page.blocks.splice(at, 0, b);
    const next = this.page.blocks[at + 1];
    $('#blocks').insertBefore(this.row(b), next ? this.rowOf(next.id) : null);
    this.number();
  },
  remove(b) {
    this.page.blocks.splice(this.index(b), 1);
    this.rowOf(b.id).remove();
    this.number();
  },
  focus(b, where = 'end') {
    const c = b && this.rowOf(b.id)?.querySelector('.content');
    if (!c) return;
    c.focus();
    const r = document.createRange();
    if (typeof where === 'number') {
      // where: karakter konumu
      let left = where, w = document.createTreeWalker(c, NodeFilter.SHOW_TEXT), n;
      r.selectNodeContents(c);
      r.collapse(false);
      while ((n = w.nextNode())) {
        if (left <= n.length) { r.setStart(n, left); r.collapse(true); break; }
        left -= n.length;
      }
    } else {
      r.selectNodeContents(c);
      r.collapse(where === 'start');
    }
    getSelection().removeAllRanges();
    getSelection().addRange(r);
  },
  neighbor(b, dir) {
    for (let i = this.index(b) + dir; i >= 0 && i < this.page.blocks.length; i += dir) {
      const x = this.page.blocks[i];
      if (isText(x) && !this.rowOf(x.id).hidden) return x;
    }
  },
  sides(c) {
    const s = getSelection().getRangeAt(0);
    const a = document.createRange(), z = document.createRange();
    a.selectNodeContents(c); a.setEnd(s.startContainer, s.startOffset);
    z.selectNodeContents(c); z.setStart(s.endContainer, s.endOffset);
    const html = r => { const d = el('div'); d.append(r.cloneContents()); return clean(d.innerHTML); };
    return { before: html(a), after: html(z), atStart: a.toString() === '' && !a.cloneContents().querySelector('br') };
  },
  // Android klavyeleri Enter/Backspace için güvenilir keydown göndermez; beforeinput kullanılır
  before(e, b, c) {
    if (b.type === 'p' && e.data === ' ' && e.inputType === 'insertText' && !c.textContent) {
      e.preventDefault();
      AI.menu(c, [b]);
      return;
    }
    if (e.inputType === 'insertParagraph' || (e.inputType === 'insertLineBreak' && b.type === 'code')) {
      e.preventDefault();
      if (this.pickFirst()) return;
      if (b.type === 'code') {
        const { after } = this.sides(c);
        // boş son satırda Enter: koddan çık
        if (!after.replace(/<br>/g, '') && /<br><br>$/.test(c.innerHTML)) {
          b.html = clean(c.innerHTML).replace(/(<br>)+$/, ''); this.redraw(b); this.after(b, 'p'); return;
        }
        document.execCommand('insertLineBreak');
        return;
      }
      this.split(b, c);
    } else if (e.inputType === 'deleteContentBackward' && getSelection().isCollapsed && this.sides(c).atStart) {
      e.preventDefault();
      this.backspace(b, c);
    }
  },
  after(b, type) {
    const n = { id: uid(), type, html: '', indent: b.indent || 0 };
    this.insert(this.index(b) + 1, n);
    this.focus(n);
    this.save();
  },
  split(b, c) {
    const { before, after, atStart } = this.sides(c);
    const empty = !c.textContent;
    if (empty && b.type !== 'p') {
      if (b.indent) b.indent--; else b.type = 'p';
      this.redraw(b); this.focus(b); this.save(); return;
    }
    const n = { id: uid(), type: LISTS.includes(b.type) || b.type === 'toggle' ? b.type : 'p', html: after, indent: b.indent || 0 };
    let at = this.index(b) + 1;
    if (b.type === 'toggle' && !atStart) {
      if (b.open) { n.type = 'p'; n.indent = Math.min(5, (b.indent || 0) + 1); }
      else at = this.index(b) + this.group(b).length;
    }
    if (atStart && !empty) { n.type = b.type; n.html = ''; this.insert(this.index(b), n); this.focus(b, 'start'); }
    else { b.html = before; c.innerHTML = before; this.insert(at, n); this.focus(n, 'start'); }
    this.save();
  },
  backspace(b, c) {
    if (b.type !== 'p') { b.type = 'p'; this.redraw(b); this.focus(b, 'start'); this.save(); return; }
    if (b.indent) { this.indent(b, -1); return; }
    const i = this.index(b), prev = this.page.blocks[i - 1];
    if (!prev) return;
    if (prev.type === 'hr') { this.remove(prev); this.save(); return; }
    if (!isText(prev)) { if (!c.textContent) { this.remove(b); this.save(); } return; }
    if (this.rowOf(prev.id).hidden) return;
    const at = textOf(prev.html).replace(/\n/g, '').length;
    prev.html = clean(prev.html + clean(c.innerHTML));
    this.remove(b); this.redraw(prev); this.focus(prev, at); this.save();
  },
  input(b, c) {
    if (!c.textContent && !c.querySelector('br + br')) c.innerHTML = '';
    if (b.type !== 'code') this.marks(c);
    b.html = clean(c.innerHTML);
    const text = c.textContent.replace(/\u00a0/g, ' ');
    // başlık, alıntı vb. kısayolları madde içinde de çalışır
    if (b.type === 'p' || LISTS.includes(b.type)) {
      const hit = SHORTCUTS.find(([re]) => re.test(text));
      if (hit && hit[1] !== b.type) {
        const rest = text.replace(hit[0], '');
        this.convert(b, hit[1], esc(rest));
        return;
      }
    }
    if (/^\/[^\s/]{0,20}$/.test(text)) this.slash(b, c, text.slice(1));
    else if (!Blocks.mention(b, c)) closePop();
    this.save();
  },
  marks(c) {
    const s = getSelection(), n = s.anchorNode;
    if (!s.isCollapsed || n?.nodeType !== 3 || !c.contains(n) || elementOf(n).closest('code')) return;
    const head = n.data.slice(0, s.anchorOffset);
    for (const [re, tag, cmd] of [[/\*\*([^*]+)\*\*$/u, 'b', 'bold'], [/(?<![*\p{L}\p{N}])\*([^*\s](?:[^*]*[^*\s])?)\*$/u, 'i', 'italic'], [/`([^`]+)`$/u, 'code'], [/(?<![~\p{L}\p{N}])~([^~\s](?:[^~]*[^~\s])?)~$/u, 's', 'strikeThrough']]) {
      const m = head.match(re);
      if (!m) continue;
      const r = document.createRange(), node = el(tag, { textContent: m[1] }), after = document.createTextNode('\u200B');
      r.setStart(n, m.index); r.setEnd(n, s.anchorOffset); r.deleteContents();
      r.insertNode(node); node.after(after);
      s.collapse(after, 1);
      if (cmd && document.queryCommandState(cmd)) document.execCommand(cmd); // devamı düz yazılsın
      return;
    }
  },
  convert(b, type, html) {
    if (html !== undefined) b.html = html;
    if (type === 'sub') {
      const child = Store.create(this.page.id, { title: textOf(b.html) });
      Object.assign(b, { type: 'sub', page: child.id, html: '' });
      this.redraw(b); this.save(); go(child.id); return;
    }
    if (!TEXT.includes(type) && type !== 'hr') return Blocks.make(b, type);
    b.type = type;
    if (type === 'hr') { b.html = ''; this.redraw(b); this.after(b, 'p'); return; }
    if (type === 'toggle') b.open = true;
    delete b.page;
    this.redraw(b); this.number(); this.focus(b); this.save();
  },
  slash(b, c, q) {
    const hits = TYPES.filter(t => fold(t[1]).includes(fold(q)) || t[0].startsWith(q.toLowerCase()));
    if (!hits.length) return closePop();
    openPop(c, hits.map(([type, name, ic, desc]) => [name, () => this.convert(b, type, ''), { icon: ic, desc }]), 'slash');
  },
  pickFirst() {
    const pop = $('#pop');
    if (pop.hidden || !['slash', 'mention'].includes(pop.dataset.kind)) return false;
    (pop.querySelector('.sel') || pop.querySelector('button')).click();
    return true;
  },
  key(e, b, c) {
    const pop = $('#pop');
    if (!pop.hidden && ['ArrowDown', 'ArrowUp', 'Escape'].includes(e.key)) {
      e.preventDefault();
      if (e.key === 'Escape') return closePop();
      const items = [...pop.querySelectorAll('button')];
      let i = items.findIndex(x => x.classList.contains('sel'));
      items[i]?.classList.remove('sel');
      i = (i + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length;
      items[i].classList.add('sel');
      items[i].scrollIntoView({ block: 'nearest' });
      return;
    }
    if ((e.ctrlKey || e.metaKey) && keyOf(e) === 'a') {
      const s = getSelection();
      if (!c.textContent || s.toString().trim().length >= c.innerText.trim().length) { e.preventDefault(); e.stopPropagation(); return Multi.all(); }
      return;
    }
    if (e.key === 'Tab') { e.preventDefault(); this.indent(b, e.shiftKey ? -1 : 1); }
    else if (e.altKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) { e.preventDefault(); this.move(b, e.key === 'ArrowUp' ? -1 : 1); }
    else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      const caret = getSelection().getRangeAt(0).getBoundingClientRect(), box = c.getBoundingClientRect();
      const up = e.key === 'ArrowUp';
      const edge = !caret.height || (up ? caret.top - box.top < caret.height : box.bottom - caret.bottom < caret.height);
      if (e.shiftKey) {
        const f = getSelection(), q = document.createRange();
        q.setStart(f.focusNode, f.focusOffset);
        const spot = q.getBoundingClientRect(), last = !spot.height || (up ? spot.top - box.top < spot.height : box.bottom - spot.bottom < spot.height);
        if (last && Multi.extend(up ? -1 : 1)) e.preventDefault();
        return;
      }
      const n = edge && this.neighbor(b, up ? -1 : 1);
      if (n) { e.preventDefault(); this.focus(n, up ? 'end' : 'start'); }
    } else if (e.key === 'Delete' && getSelection().isCollapsed && !this.sides(c).after) {
      const n = this.page.blocks[this.index(b) + 1];
      if (n && isText(n) && !this.rowOf(n.id).hidden) {
        e.preventDefault();
        const at = c.textContent.length;
        b.html = clean(b.html + n.html); this.remove(n); this.redraw(b); this.focus(b, at); this.save();
      }
    }
  },
  indent(b, d) {
    b.indent = Math.max(0, Math.min(5, (b.indent || 0) + d));
    this.rowOf(b.id).style.setProperty('--ind', b.indent);
    this.number(); this.save();
  },
  move(b, d) {
    const g = this.group(b), i = this.index(b), all = this.page.blocks;
    let j = i + d;
    while (j >= 0 && j < all.length && this.rowOf(all[j].id).hidden && !g.includes(all[j])) j += d;
    if (j < 0 || i + d < 0 || (d > 0 && i + g.length >= all.length)) return;
    if (d > 0) j = i + g.length + this.group(all[i + g.length]).length - g.length;
    all.splice(i, g.length);
    all.splice(Math.max(0, j), 0, ...g);
    this.render(this.page); this.focus(b); this.save();
  },
  paste(e, b, c) {
    e.preventDefault();
    if (e.clipboardData.files.length && !e.clipboardData.getData('text/plain')) return Blocks.drop([...e.clipboardData.files], b);
const own = e.clipboardData.getData('application/x-defter');
    if (own && b.type !== 'code') {
      try {
        const list = Clip.fresh(JSON.parse(own));
        if (list.length > 1 || !isText(list[0])) return this.pasteBlocks(b, c, list);
      } catch {}
    }
    const text = e.clipboardData.getData('text/plain').replace(/\r/g, '').replace(/[\u2028\u2029\f\v]/g, '\n');
    if (!text.includes('\n') || b.type === 'code') { document.execCommand('insertText', false, text); return; }
    const raw = text.replace(/\n+$/, ''), w = Wrap.text(raw);
    const page = this.page, before = structuredClone(page.blocks), at = this.index(b), caret = textOf(this.sides(c).before).replace(/\n/g, '').length;
    const one = w.text.split('\n').filter(l => l.trim());
    // tek paragrafa indiyse satır içine, olduğu yere yazılır
    if (one.length === 1 && !Wrap.mark.test(one[0])) document.execCommand('insertText', false, one[0].trim());
    else this.pasteBlocks(b, c, fromMarkdown(w.text));
    if (w.joined) toast(`${w.joined} satır sonu birleştirildi`, 'Ayrı satır yap', () => {
      if (this.page !== page) return;
      page.blocks = before;
      this.render(page);
      const x = page.blocks[at], cc = this.rowOf(x.id).querySelector('.content');
      this.focus(x, caret);
      this.pasteBlocks(x, cc, fromMarkdown(raw));
    });
  },
  pasteBlocks(b, c, parsed) {
    const { before, after } = this.sides(c);
    if (!parsed.length) return;
    b.html = before;
    let at = this.index(b) + 1;
    parsed.forEach(n => this.insert(at++, n));
    if (after) this.insert(at, { id: uid(), type: 'p', html: after });
    if (before) this.redraw(b); else this.remove(b);
    this.focus(parsed.at(-1));
    this.save();
  },
  removeMany(list) {
    const page = this.page, before = page.blocks.slice();
    page.blocks = before.filter(x => !list.includes(x));
    if (!page.blocks.length) page.blocks.push({ id: uid(), type: 'p', html: '' });
    this.render(page); this.save();
    toast(list.length > 1 ? list.length + ' satır silindi' : 'Satır silindi', 'Geri al', () => {
      page.blocks = before; Store.touch(page); if (this.page === page) this.render(page);
    });
  },
  // b satırını t'nin sağına (after) veya soluna koyar
  beside(b, t, after) {
    const all = this.page.blocks, g = t.g || uid();
    if (b === t || all.filter(x => x.g === g && x !== b).length >= 4) return toast('Bir sırada en çok dört öge olabilir');
    if ([b, t].some(x => x.type === 'toggle')) return toast('Açılır liste yan yana konamaz');
    all.splice(all.indexOf(b), 1);
    t.g = b.g = g;
    b.indent = t.indent || 0;
    all.splice(all.indexOf(t) + (after ? 1 : 0), 0, b);
    this.render(this.page); this.save(); UI.buzz(10);
  },
  blockMenu(b, anchor) {
    const items = [
      ['↑ Yukarı taşı', () => this.move(b, -1), { note: 'Ctrl+Shift+↑' }],
      ['↓ Aşağı taşı', () => this.move(b, 1), { note: 'Ctrl+Shift+↓' }],
      ['→ Girintile', () => this.indent(b, 1), { note: 'Tab' }],
      ['← Girintiyi azalt', () => this.indent(b, -1), { note: 'Shift+Tab' }],
      ...(this.index(b) > 0 ? [['Üsttekinin yanına al', () => this.beside(b, this.page.blocks[this.index(b) - 1], true), { icon: 'columns-2' }]] : []),
      ...(b.g ? [['Kendi satırına al', () => { delete b.g; this.render(this.page); this.save(); }, { icon: 'list' }]] : []),
      ['＋ Altına satır', () => this.after(b, 'p')],
      '-',
      ['☑ Seç', () => Blocks.toggleSelect(b), { note: 'Esc' }],
      ['✨ Yapay zekâya sor', () => AI.menu(this.rowOf(b.id), this.group(b))],
      ['💬 Yorum ekle', () => Extras.comment(b)],
      ['⏰ Hatırlat', () => Extras.remind(textOf(b.html) || this.page.title)],
      ['Kopyala', () => Clip.copy(this.group(b).map(x => structuredClone(x))), { icon: 'copy', note: 'Ctrl+C' }],
      ['⧉ Çoğalt', () => { this.insert(this.index(b) + this.group(b).length, { ...structuredClone(b), id: uid() }); this.save(); }, { note: 'Ctrl+D' }],
      '-',
      ['🗑 Sil', () => this.removeMany(this.group(b))]
    ];
    if (b.type === 'sub' || b.type === 'db') items.splice(items.findIndex(x => x[0].startsWith('⧉')), 1);
    Blocks.extraMenu(b, items);
    if (isText(b)) {
      items.push('-', ['Şuna dönüştür', null, { head: true }]);
      TYPES.filter(t => t[0] !== b.type && TEXT.includes(t[0]))
        .forEach(([type, name, ic]) => items.push([name, () => this.convert(b, type), { icon: ic }]));
    }
    openPop(anchor, items);
  }
};

function fromMarkdown(md) {
  const out = [];
  let code = null;
  const inline = s => clean(esc(s)
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>')
    .replace(/(^|[^*])\*([^*\s][^*]*)\*/g, '$1<i>$2</i>')
    .replace(/\[([^\]]+)\]\((https?:[^)\s]+)\)/g, '<a href="$2">$1</a>'));
  const add = (type, text, extra) => out.push({ id: uid(), type, html: inline(text), ...extra });
  for (const line of md.split('\n')) {
    if (line.trim().startsWith('```')) {
      if (code) { out.push({ id: uid(), type: 'code', html: code.map(esc).join('<br>') }); code = null; }
      else code = [];
      continue;
    }
    if (code) { code.push(line); continue; }
    if (!line.trim()) continue;
    const indent = Math.min(5, Math.floor(line.match(/^\s*/)[0].replace(/\t/g, '    ').length / 4));
    const t = line.trim();
    let m;
    if (t.length > 1 && t.startsWith('|') && t.endsWith('|')) {
      const cells = t.slice(1, -1).split('|').map(x => x.trim());
      if (cells.every(x => /^:?-+:?$/.test(x))) continue;
      const prev = out.at(-1);
      if (prev?.type === 'table' && prev.open_) prev.rows.push(cells.map(inline));
      else out.push({ id: uid(), type: 'table', html: '', rows: [cells.map(inline)], open_: true });
      continue;
    }
    if (out.at(-1)?.open_) delete out.at(-1).open_;
    if ((m = t.match(/^(#{1,3}) (.*)/))) add('h' + m[1].length, m[2]);
    else if ((m = t.match(/^[-*] \[([ xX])\] (.*)/))) add('todo', m[2], { checked: m[1] !== ' ', indent });
    else if ((m = t.match(/^[-*+] (.*)/))) add('bul', m[1], { indent });
    else if ((m = t.match(/^\d+[.)] (.*)/))) add('num', m[1], { indent });
    else if ((m = t.match(/^> ?(.*)/))) add('quote', m[1]);
    else if (/^(---|\*\*\*)$/.test(t)) out.push({ id: uid(), type: 'hr', html: '' });
    else add('p', t, { indent });
  }
  if (code) out.push({ id: uid(), type: 'code', html: code.map(esc).join('<br>') });
  out.forEach(b => delete b.open_);
  return out;
}

function toMarkdown(p) {
  let n = 0;
  const lines = p.blocks.map(b => {
    const pad = '    '.repeat(b.indent || 0), t = textOf(b.html);
    n = b.type === 'num' ? n + 1 : 0;
    switch (b.type) {
      case 'h1': return '# ' + t;
      case 'h2': return '## ' + t;
      case 'h3': return '### ' + t;
      case 'bul': return pad + '- ' + t;
      case 'num': return pad + n + '. ' + t;
      case 'todo': return pad + (b.checked ? '- [x] ' : '- [ ] ') + t;
      case 'quote': case 'callout': return '> ' + t.replace(/\n/g, '\n> ');
      case 'code': return '```\n' + t + '\n```';
      case 'hr': return '---';
      case 'table': case 'columns': return (b.rows || []).map((r, i) => '| ' + r.map(x => textOf(x).replace(/\n/g, ' ')).join(' | ') + ' |' + (i ? '' : '\n|' + ' --- |'.repeat(r.length))).join('\n');
      case 'image': case 'file': return '📎 ' + (b.name || 'dosya');
      case 'link': case 'db': return '📄 ' + (Store.pages[b.page]?.title || 'Sayfa');
      case 'toggle': return pad + '- ' + t;
      case 'sub': return '📄 ' + (Store.pages[b.page]?.title || 'Alt sayfa');
      default: return pad + t;
    }
  });
  return `# ${p.icon} ${p.title || 'Başlıksız'}\n\n${lines.join('\n\n')}\n`;
}
