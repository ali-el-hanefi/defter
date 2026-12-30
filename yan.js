'use strict';
/* Yan yana sayfa: ikinci sayfa, aynı uygulamanın küçük bir kopyasında açılır; iki taraf birbirini anında haberdar eder */
const YAN = new URLSearchParams(location.search).has('yan') && parent !== window;
Object.assign(window, { Sync, Files, Native }); // yandaki pencere bunlara erişir
const Bus = 'BroadcastChannel' in window ? new BroadcastChannel('defter') : null;
if (YAN) {
  document.body.classList.add('yan');
  // eşitleme, dosya ve program köprüsü tek elden: ana pencereden
  Sync.run = () => parent.Sync.run();
  Sync.soon = () => parent.Sync.soon();
  Files.get = id => parent.Files.get(id);
  if (parent.Native.on) { Native.tauri = parent.Native.tauri; Native.android = parent.Native.android; Native.open = u => parent.Native.open(u); window.open = u => { Native.open(String(u)); return null; }; }
}
const write0 = Store.write;
Store.write = function (p) { write0.call(this, p); Bus?.postMessage(p); };
let busTimer;
if (Bus) Bus.onmessage = ({ data: p }) => {
  if (p === 'sil') return YAN ? null : location.reload();
  const mine = Store.pages[p.id];
  if (!mine) Store.pages[p.id] = p;
  else if (p.updated > mine.updated) {
    // aynı nesne korunur ki açık düzenleyici eski kopyaya yazmasın
    const { fileId, rev } = mine;
    for (const k of Object.keys(mine)) delete mine[k];
    Object.assign(mine, p, { fileId: p.fileId || fileId, rev: p.rev || rev });
  } else {
    if (p.fileId) mine.fileId = p.fileId;
    if (p.rev) mine.rev = p.rev;
    if (p.updated === mine.updated) mine.dirty = p.dirty;
    return;
  }
  drawTreeSoon();
  clearTimeout(busTimer);
  busTimer = setTimeout(() => { if (current && (current.id === p.id || current.db || current.blocks.some(b => b.page === p.id)) && !Multi.on && !document.hasFocus()) redraw(); }, 150);
};

const Split = {
  open(id) {
    if (YAN) return parent.Split.open(id);
    if (innerWidth < 760) { toast('Ekran dar olduğu için sayfa burada açıldı'); return go(id); }
    document.body.classList.remove('nav');
    const box = $('#yan'), old = box.querySelector('iframe');
    if (old) old.contentWindow.location.hash = 'p=' + id;
    else {
      box.append(el('iframe', { src: '?yan=1#p=' + id, title: 'Yandaki sayfa' }));
      box.hidden = false;
      document.body.classList.add('bolunmus');
      box.style.width = (ls.get('yanW') || 50) + '%';
    }
    if (current?.id === id) toast('Aynı sayfa iki yanda da açık');
  },
  close() { if (YAN) return parent.Split.close(); const box = $('#yan'); box.querySelector('iframe')?.remove(); box.hidden = true; document.body.classList.remove('bolunmus'); }
};
window.Split = Split;
if (!YAN) {
  const grip = $('#yan .tutamac');
  grip.onpointerdown = e => {
    grip.setPointerCapture(e.pointerId);
    document.body.classList.add('boyut');
    const wrap = $('#yan').parentElement.getBoundingClientRect(), left = $('main').getBoundingClientRect().left;
    let w = 50;
    grip.onpointermove = m => { w = Math.max(25, Math.min(70, (wrap.right - m.clientX) / (wrap.right - left) * 100)); $('#yan').style.width = w * (wrap.right - left) / wrap.width + '%'; };
    grip.onpointerup = grip.onpointercancel = () => { grip.onpointermove = grip.onpointerup = null; document.body.classList.remove('boyut'); ls.set('yanW', w * (wrap.right - left) / wrap.width); };
  };
  // kenar çubuğundan sayfayı sağa sürükleyip bırakma
  $('#tree').addEventListener('dragstart', e => {
    const id = e.target.closest?.('.item')?.dataset.id;
    if (!id) return;
    e.dataTransfer.setData('application/x-defter-sayfa', id);
    e.dataTransfer.effectAllowed = 'copy';
    setTimeout(() => $('#birak').hidden = innerWidth < 760);
  });
  addEventListener('dragend', () => $('#birak').hidden = true);
  $('#birak').ondragover = e => { e.preventDefault(); $('#birak').classList.add('hazir'); };
  $('#birak').ondragleave = () => $('#birak').classList.remove('hazir');
  $('#birak').ondrop = e => { e.preventDefault(); $('#birak').hidden = true; $('#birak').classList.remove('hazir'); const id = e.dataTransfer.getData('application/x-defter-sayfa'); if (id) Split.open(id); };
}
// Alt+tık: bağlantıyı yanda aç
document.addEventListener('click', e => {
  if (!e.altKey) return;
  const id = e.target.closest?.('.item')?.dataset.id || e.target.closest?.('a[href^="#p="]')?.getAttribute('href').slice(3) || Editor.page?.blocks.find(b => b.id === e.target.closest?.('.sublink')?.closest('.row')?.dataset.id)?.page;
  if (id) { e.preventDefault(); e.stopPropagation(); Split.open(id); }
}, true);
