'use strict';
let current = null;
const openSet = new Set(ls.get('open') || []);
const ICONS = '📚 📖 🕌 🕋 ☪️ 🤲 ⚖️ 🖋️ 📌 ⭐ 🔥 💡 🎯 📅 🗂️ 📦 🧠 🔎 🏠 💻 💰 ✈️ 🏋️ 🎬 🌙 ☀️'.split(' ');

/* küçük parçalar */
function closePop() { $('#pop').hidden = true; }
function openPop(anchor, items, kind = 'menu') {
  const pop = $('#pop');
  pop.dataset.kind = kind;
  let first = true;
  pop.replaceChildren(...items.map(it => {
    if (it === '-') return el('hr');
    const [label, fn, o = {}] = it;
    if (o.head) return el('div', { className: 'pop-head', textContent: label });
    const b = el('button', { textContent: label, className: (kind === 'slash' && first ? 'sel' : '') + (o.desc ? ' rich' : '') + (/^🗑/.test(label) ? ' danger' : '') });
    first = false;
    if (o.icon) b.prepend(icon(o.icon));
    if (o.swatch) { const sw = el('i', { className: 'swatch' }); sw.style.backgroundImage = o.swatch; b.prepend(sw); }
    if (o.desc) { b.replaceChildren(el('span', { className: 'tile' }, icon(o.icon)), el('span', {}, label, el('small', { textContent: o.desc }))); }
    if (o.note) b.append(el('small', { className: 'note', textContent: o.note }));
    if (o.on) b.append(el('span', { className: 'on-mark' }, icon('check')));
    b.onmousedown = e => e.preventDefault();
    b.onclick = () => { UI.buzz(); closePop(); fn(); };
    return b;
  }));
  pop.hidden = false;
  const r = anchor.getBoundingClientRect(), vh = window.visualViewport?.height || innerHeight;
  const h = Math.min(pop.scrollHeight, vh * (kind === 'menu' ? .75 : .5));
  pop.style.maxHeight = h + 'px';
  pop.style.left = Math.max(8, Math.min(r.left, innerWidth - pop.offsetWidth - 8)) + 'px';
  pop.style.top = Math.max(8, r.bottom + h + 8 <= vh ? r.bottom + 4 : r.top - h - 4 >= 8 ? r.top - h - 4 : vh - h - 8) + 'px';
}
let toastTimer;
function toast(msg, action, fn) {
  const t = $('#toast');
  t.replaceChildren(msg);
  if (action) t.append(el('button', { textContent: action, onclick: () => { t.hidden = true; fn(); } }));
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.hidden = true, 6000);
}
function setStatus(s) {
  const map = { local: '○ Yalnız cihazda', offline: '○ Çevrimdışı', auth: '⚠ Eşitlemek için dokun', busy: '↻ Eşitleniyor', ok: '✓ Eşitlendi', error: '⚠ Tekrar dene', pending: '• Kaydedildi' };
  const pic = { local: 'cloud-off', offline: 'cloud-off', auth: 'triangle-alert', busy: 'refresh-cw', ok: 'check', error: 'triangle-alert', pending: 'cloud' };
  $('#status').replaceChildren(icon(pic[s]), el('span', { textContent: map[s].slice(2) }));
  $('#status').dataset.s = s;
  $('#account').textContent = Sync.signedIn ? '⎋ Çıkış' : 'Giriş yap';
  $('#account').title = ls.get('email') || '';
}
window.onLocalChange = () => {
  setStatus(Sync.signedIn ? (Sync.token ? 'pending' : 'auth') : 'local');
  if (Sync.signedIn) Sync.soon();
  drawTreeSoon();
};

/* gezinme */
function go(id) { location.hash = id ? 'p=' + id : ''; document.body.classList.remove('nav'); }
function route() {
  if (location.hash.startsWith('#s=')) return location.reload();
  const id = location.hash.slice(3);
  let p = Store.pages[id];
  if (!p || p.deleted) p = Store.pages[ls.get('last')];
  if (!p || p.deleted) p = Store.children(null).find(x => !x.template);
  show(p);
}
function show(p) {
  Multi.stop();
  if (current && current !== p && current.id !== p?.id) AI.autoIcon(current);
  const fresh = p && p !== current && p.id !== current?.id;
  current = p || null;
  $('#page').hidden = !p;
  $('#empty').hidden = !!p;
  $('#more').hidden = $('#share').hidden = $('#fav').hidden = !p;
  if (p) {
    if (!YAN) ls.set('last', p.id);
    for (let a = Store.pages[p.parent], n = 0; a && n < 50; a = Store.pages[a.parent], n++) openSet.add(a.id);
    $('#title').textContent = p.title;
    UI.page(p);
    drawFav();
    Extras.header(p);
    $('#blocks').hidden = $('#tail').hidden = !!p.db;
    $('#dbmain').replaceChildren(...(p.db ? [DB.view(p)] : []));
    Editor.render(p);
    Extras.footer(p);
    window.Undo?.watch(p);
    if (fresh && window.Merge?.original(p)) toast('Bu, eski bir eşitlemeden kalan kopya.', 'Asıl sayfayla birleştir', () => Merge.copy(p));
    if (fresh) { $('#page').scrollTop = 0; UI.enter($('.paper')); }
  }
  drawCrumbs();
  drawTree();
}
// eşitlemeden sonra: yazarken imleci kaçırma
function refresh() {
  if (!current) return route();
  const now = Store.pages[current.id];
  if (now !== current || current?.db || current?.blocks.some(b => b.type === 'db')) show(now && !now.deleted ? now : Store.children(null)[0]);
  else drawTree();
}
// yazı alanında değilsek görünümü tazele
function redraw() { const y = $('#page').scrollTop; show(current && Store.pages[current.id]); $('#page').scrollTop = y; }
function drawCrumbs() {
  const path = [];
  for (let p = current, n = 0; p && n < 20; p = Store.pages[p.parent], n++) path.unshift(p);
  $('#crumbs').replaceChildren(...path.map(p => el('button', { dir: 'auto', textContent: `${p.icon} ${p.title || 'Başlıksız'}`, onclick: () => go(p.id) })));
}
function drawFav() { $('#fav').replaceChildren(icon('star')); $('#fav').classList.toggle('on', !!current?.fav); $('#fav').setAttribute('aria-pressed', !!current?.fav); }
let treeTimer, justOpened = null, treeMax = 120;
function drawTreeSoon() { clearTimeout(treeTimer); treeTimer = setTimeout(drawTree, 250); }
function item(p, depth, hasKids) {
  const row = el('div', { className: 'item' + (p === current ? ' on' : ''), draggable: true });
  row.dataset.id = p.id;
  row.style.paddingLeft = depth * 14 + 4 + 'px';
  const tw = el('button', { className: 'tw', textContent: hasKids ? '▸' : '' });
  tw.classList.toggle('open', hasKids && openSet.has(p.id));
  tw.setAttribute('aria-label', 'Alt sayfaları aç veya kapat');
  tw.onclick = () => { openSet.has(p.id) ? openSet.delete(p.id) : (openSet.add(p.id), justOpened = p.id); UI.buzz(); ls.set('open', [...openSet]); drawTree(); };
  const name = el('button', { className: 'name', dir: 'auto', textContent: `${p.icon} ${p.title || 'Başlıksız'}`, onclick: () => go(p.id) });
  const add = el('button', { className: 'add plus', title: 'Alt sayfa ekle' });
  add.onclick = () => newPage(p.id);
  const dots = el('button', { className: 'add dots opens', title: 'Diğer' });
  dots.onclick = () => openPop(dots, [
    [p.fav ? '★ Sık kullanılanlardan çıkar' : '★ Sık kullanılanlara ekle', () => { p.fav = !p.fav; Store.touch(p); drawTree(); drawFav(); }],
    ['Yanda aç', () => Split.open(p.id), { icon: 'columns-2', note: 'Alt+tık' }],
    ['⧉ Çoğalt', () => go(Extras.copyTree(p, p.parent, { title: p.title + ' (kopya)' }).id)],
    '-', ['🗑 Sil', () => deletePage(p)]
  ]);
  row.append(tw, name, dots, add);
  return row;
}
function drawTree() {
  const out = [];
  const walk = (id, depth) => {
    if (depth > 20) return;
    for (const p of Store.children(id)) {
      if (Store.pages[p.parent]?.db || p.template) continue;
      const kids = !p.db && Store.children(p.id).length > 0;
      const it = item(p, depth, kids);
      if (id && id === justOpened) it.classList.add('grow');
      out.push(it);
      if (kids && openSet.has(p.id)) walk(p.id, depth + 1);
    }
  };
  walk(null, 0);
  justOpened = null;
  const favs = Store.live().filter(p => p.fav && !p.template);
  const label = textContent => el('div', { className: 'side-label', textContent });
  // binlerce sayfada bellek şişmesin: kenar çubuğu parça parça çizilir
  if (out.length > treeMax) {
    const rest = out.length - treeMax;
    out.length = treeMax;
    out.push(el('button', { className: 'line more', textContent: `${rest} sayfa daha göster`, onclick: () => { treeMax += 200; drawTree(); } }));
  }
  $('#tree').replaceChildren(...(favs.length ? [label('Sık kullanılanlar'), ...favs.map(p => item(p, 0, false))] : []), label('Sayfalar'), ...out);
}

/* sayfa işlemleri */
function newPage(parent = null) {
  const p = Store.create(parent);
  go(p.id);
  setTimeout(() => $('#title').focus(), 60);
}
function subtree(p, out = [], seen = new Set()) {
  if (seen.has(p.id)) return out;
  seen.add(p.id); out.push(p);
  Store.children(p.id).forEach(c => subtree(c, out, seen));
  return out;
}
function deletePage(p) {
  UI.buzz([12, 40, 18]);
  const all = subtree(p);
  all.forEach(x => { x.deleted = true; Store.touch(x); });
  go(p.parent); route();
  const restore = () => {
    all.forEach(x => { const c = Store.pages[x.id]; c.deleted = false; Store.touch(c); });
    go(p.id); route();
  };
  if (window.Undo) { Undo.gone = restore; Undo.buttons(); }
  toast(all.length > 1 ? `${all.length} sayfa çöpe taşındı` : 'Sayfa çöpe taşındı', 'Geri al', () => { Undo.gone = null; restore(); });
}
function download(name, text) {
  if (Native.android) return Native.save(new Blob([text], { type: /html$/.test(name) ? 'text/html' : 'text/markdown' }), name);
  const a = el('a', { href: URL.createObjectURL(new Blob([text], { type: 'text/markdown' })), download: name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

for (const [id, name, text] of [['newPage', 'square-pen'], ['findSide', 'search', 'Ara'], ['aiSide', 'sparkles', 'Yapay zekâ'], ['trashBtn', 'trash-2', 'Çöp'], ['setBtn', 'settings', 'Ayarlar'],
  ['menu', 'panel-left'], ['find', 'search'], ['aiBtn', 'sparkles'], ['more', 'ellipsis'], ['yanKapat', 'x'], ['addIcon', 'smile-plus', 'Simge ekle'], ['addCover', 'image', 'Kapak ekle'], ['addNote', 'message-square', 'Yorum ekle']])
  $('#' + id).replaceChildren(icon(name), ...(text ? [text] : []));
$('#findSide').append(el('small', { textContent: 'Ctrl+K' }));
$('#aiSide').append(el('small', { textContent: 'Ctrl+J' }));
$('#selai').replaceChildren(icon('sparkles'), 'Yapay zekâ');
UI.format();
$('#aiSide').onclick = () => { document.body.classList.remove('nav'); AI.panel(); };
$('#setBtn').onclick = () => UI.settings($('#setBtn'));
$('#yanKapat').onclick = () => Split.close();
$('#fav').onclick = () => { current.fav = !current.fav; Store.touch(current); drawFav(); drawTree(); UI.buzz(); };
$('#addCover').onclick = () => UI.setCover({ key: Object.keys(UI.COVERS)[Math.floor(Math.random() * 6)] });
$('#editCover').onclick = () => UI.coverMenu($('#editCover'));
$('#addNote').onclick = () => Extras.comment();
const hasFiles = e => current && !current.db && [...(e.dataTransfer?.types || [])].includes('Files');
$('#page').addEventListener('dragover', e => { if (hasFiles(e)) { e.preventDefault(); $('#page').classList.add('dropping'); } });
$('#page').addEventListener('dragleave', e => { if (!$('#page').contains(e.relatedTarget)) $('#page').classList.remove('dropping'); });
$('#page').addEventListener('drop', e => {
  $('#page').classList.remove('dropping');
  if (!hasFiles(e)) return;
  e.preventDefault();
  const row = e.target.closest?.('#blocks > .row');
  Blocks.drop([...e.dataTransfer.files], row && current.blocks.find(b => b.id === row.dataset.id));
});
$('#emptyNew').onclick = () => newPage();
$('#find').onclick = $('#findSide').onclick = () => { document.body.classList.remove('nav'); Search.open(); };
$('#aiBtn').onclick = () => AI.panel();
$('#selai').onpointerdown = e => e.preventDefault();
$('#selai').onclick = () => {
  if (Multi.on) { const list = Multi.blocks(); Multi.stop(); $('#fmt').hidden = true; return AI.menu($('#aiBtn'), list); }
  const range = getSelection().getRangeAt(0).cloneRange();
  const id = elementOf(range.startContainer).closest('.row').dataset.id;
  $('#fmt').hidden = true;
  AI.menu($('#aiBtn'), current.blocks.filter(b => b.id === id), range);
};
$('#menu').onclick = () => document.body.classList.toggle(innerWidth <= 720 ? 'nav' : 'wide');
$('#scrim').onclick = () => document.body.classList.remove('nav');
$('#share').onclick = () => Share.open(current);
$('#more').onclick = () => Extras.pageMenu($('#more'));
$('#newPage').onclick = () => Extras.newMenu($('#newPage'));
const pickIcon = a => openPop(a, [...ICONS, '✨', '✕'].map(i => [i, () => {
  if (i === '✨') return AI.icons([current]);
  current.icon = i === '✕' ? (current.db ? '🗃' : '📄') : i; Store.touch(current); UI.page(current); drawCrumbs(); drawTree(); }]), 'icons');
$('#icon').onclick = () => pickIcon($('#icon'));
$('#addIcon').onclick = () => pickIcon($('#addIcon'));
const title = $('#title');
title.addEventListener('input', () => { current.title = title.textContent.replace(/\n/g, ' '); Store.touch(current); drawCrumbs(); });
title.addEventListener('paste', e => { e.preventDefault(); document.execCommand('insertText', false, e.clipboardData.getData('text/plain').replace(/\s+/g, ' ')); });
function intoBody() {
  let b = current.blocks[0];
  if (!b || !isText(b)) { b = { id: uid(), type: 'p', html: '' }; Editor.insert(0, b); Editor.save(); }
  Editor.focus(b, 'start');
}
title.addEventListener('beforeinput', e => { if (['insertParagraph', 'insertLineBreak'].includes(e.inputType)) { e.preventDefault(); intoBody(); } });
$('#tail').onclick = () => {
  const last = current.blocks.at(-1);
  if (last && last.type === 'p' && !last.html) return Editor.focus(last);
  const b = { id: uid(), type: 'p', html: '' };
  Editor.insert(current.blocks.length, b); Editor.focus(b); Editor.save();
};
$('#blocks').addEventListener('click', e => {
  const a = e.target.closest('a');
  if (!a) return;
  e.preventDefault();
  const h = a.getAttribute('href');
  h.startsWith('#p=') ? go(h.slice(3)) : window.open(a.href, '_blank', 'noopener');
});

$('#trashBtn').onclick = () => {
  const dead = Object.values(Store.pages).filter(p => p.deleted && !p.purged).sort((a, b) => b.updated - a.updated);
  if (!dead.length) return toast('Çöp boş');
  openPop($('#trashBtn'), dead.map(p => [`↺ ${p.icon} ${p.title || 'Başlıksız'}`, () => { p.deleted = false; Store.touch(p); go(p.id); route(); }]));
};
$('#exportBtn').onclick = () => download('defter-yedek-' + new Date().toISOString().slice(0, 10) + '.md', Store.live().map(toMarkdown).join('\n\n\n'));
$('#importBtn').onclick = () => $('#file').click();
$('#file').onchange = async e => {
  let last;
  for (const f of e.target.files) {
    let md = await f.text();
    let name = f.name.replace(/\.(md|txt)$/i, '').replace(/ [0-9a-f]{32}$/i, '');
    const h = md.match(/^\uFEFF?# (.+)\r?\n/);
    if (h) { name = h[1].trim(); md = md.slice(h[0].length); }
    const blocks = fromMarkdown(md.replace(/\r/g, ''));
    last = Store.create(null, { title: name, blocks: blocks.length ? blocks : [{ id: uid(), type: 'p', html: '' }] });
  }
  e.target.value = '';
  if (last) { go(last.id); toast('İçe aktarıldı'); }
};

/* hesap */
async function doLogin() {
  try {
    await Sync.login();
    $('#gate').hidden = true;
    await Sync.run();
    route();
  } catch (e) {
    toast('Giriş olmadı: ' + e.message);
    setStatus(Sync.signedIn ? 'auth' : 'local');
  }
}
function showGate() {
  $('#gate').hidden = false;
  $('#cid').hidden = !!window.CLIENT_ID;
  $('#cid').value = ls.get('clientId') || '';
  if (Sync.clientId) Sync.loadGoogle().catch(() => {});
}
$('#cid').onchange = () => { ls.set('clientId', $('#cid').value.trim()); Sync.loadGoogle().catch(() => {}); };
$('#login').onclick = () => { if (!window.CLIENT_ID) ls.set('clientId', $('#cid').value.trim()); doLogin(); };
$('#skip').onclick = () => { ls.set('skip', true); $('#gate').hidden = true; };
$('#status').onclick = () => !Sync.signedIn ? showGate() : Sync.token ? Sync.run() : doLogin();
$('#account').onclick = async () => {
  if (!Sync.signedIn) return showGate();
  await Sync.run();
  const unsent = Object.values(Store.pages).filter(p => p.dirty).length;
  const warn = unsent ? `DİKKAT: ${unsent} sayfa henüz Drive'a gönderilmedi ve KAYBOLACAK. ` : '';
  if (!confirm(warn + 'Çıkış yapılıp bu cihazdaki kopya silinsin mi?')) return;
  if (Sync.running) await Sync.running;
  await Store.clear();
  Bus?.postMessage('sil');
  if (Native.on) Native.signOut();
  ['token', 'email', 'owner', 'last', 'skip', 'open', 'gemini', 'model', 'aiAll'].forEach(k => ls.set(k, null));
  location.hash = '';
  location.reload();
};

document.addEventListener('keydown', e => {
  const mod = e.ctrlKey || e.metaKey;
  if (mod && keyOf(e) === 'j') { e.preventDefault(); AI.panel(); }
  else if (mod && e.altKey && e.code === 'KeyN') { e.preventDefault(); newPage(); }
  else if (mod && !e.shiftKey && keyOf(e) === 's') { e.preventDefault(); Sync.run(); }
  else if (e.key === 'Escape') { closePop(); document.body.classList.remove('nav'); }
});
document.addEventListener('pointerdown', e => { if (!e.target.closest('#pop, .handle, #more, #icon, #trashBtn, #setBtn, #newPage, .opens, #selbar')) closePop(); });
addEventListener('hashchange', route);
addEventListener('online', () => Sync.run());
addEventListener('offline', () => setStatus('offline'));
if (!YAN) addEventListener('focus', () => Sync.run());
document.addEventListener('visibilitychange', () => Sync.run());
setInterval(() => { if (!YAN && !document.hidden) Sync.run(); }, 60000);

(async () => {
  if (location.hash.startsWith('#s=')) { addEventListener('hashchange', () => location.reload()); return Share.view(); }
  await Store.open();
  if (!Store.live().length && !Object.keys(Store.pages).length && !Sync.signedIn) {
    // karşılama sayfası: düzenlenmedikçe Drive'a gönderilmez
    Store.write({ id: uid(), parent: null, title: 'Hoş geldin', icon: '📚', cover: { key: 'zumrut' }, created: Date.now(), updated: Date.now(), dirty: false, blocks: fromMarkdown(
      "Boş bir satırda **/** yazınca blok menüsü açılır.\n## Kısayollar\n- # ve boşluk: başlık\n- - ve boşluk: madde\n- [] ve boşluk: yapılacak\n- > ve boşluk: alıntı\n- [ ] Beni işaretle\n> العلم صيد والكتابة قيد") });
  }
  route();
  if (YAN) return setStatus(Sync.signedIn ? 'ok' : 'local');
  setStatus(!Sync.signedIn ? 'local' : Sync.token ? 'ok' : 'auth');
  if (!Sync.signedIn && !ls.get('skip')) showGate();
  else if (Sync.signedIn) { Sync.loadGoogle().catch(() => {}); Sync.run(); }
  Extras.start();
  navigator.storage?.persist?.();
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
})();
