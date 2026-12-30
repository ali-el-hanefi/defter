'use strict';
/* Salt okunur paylaşım bağlantısı: sayfa, bağlantının # sonrasına sıkıştırılır; sunucuya hiçbir şey gitmez */
const Share = {
  async pack(obj) {
    const blob = new Blob([JSON.stringify(obj)]), run = async f => new Uint8Array(await new Response(blob.stream().pipeThrough(new CompressionStream(f))).arrayBuffer());
    let bytes;
    // eski motorlar 'deflate-raw' bilmez: zlib başlığı ve sağlaması atılınca aynı veri kalır
    try { bytes = await run('deflate-raw'); } catch { bytes = (await run('deflate')).slice(2, -4); }
    let bin = '';
    for (const b of bytes) bin += String.fromCharCode(b);
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  },
  async unpack(str) {
    const bytes = Uint8Array.from(atob(str.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
    const s = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
    return JSON.parse(await new Response(s).text());
  },
  data(p) {
    let omitted = 0;
    const b = [];
    for (const x of p.blocks) {
      if (['image', 'file', 'sub', 'link', 'db', 'toc'].includes(x.type)) { omitted++; continue; }
      b.push({ type: x.type, html: x.html || '', indent: x.indent || 0, checked: !!x.checked, rows: x.rows });
    }
    if (p.db) {
      const rows = Store.children(p.id);
      b.push({ type: 'table', rows: [['Ad', ...p.db.props.map(c => c.name)].map(esc), ...rows.map(r => [r.title, ...p.db.props.map(c => String(r.props?.[c.id] ?? ''))].map(esc))] });
    }
    return { t: p.title, i: p.icon, b, omitted };
  },
  async open(p) {
    const data = this.data(p);
    const url = location.origin + location.pathname + '#s=' + await this.pack(data);
    const tooLong = url.length > 60000;
    const input = el('input', { value: tooLong ? '' : url, readOnly: true });
    const copy = el('button', { className: 'primary', textContent: 'Bağlantıyı kopyala', onclick: async () => {
      try { if (Native.android) Native.android.copy(url); else await navigator.clipboard.writeText(url); toast('Bağlantı kopyalandı'); }
      catch { input.select(); toast('Seçili metni elle kopyalayın'); }
      $('#dlg').close();
    } });
    const send = el('button', { textContent: 'Gönder…', onclick: () => Native.android ? Native.android.share(url) : navigator.share({ title: p.title, url }).catch(() => {}) });
    sheet(el('h3', { textContent: 'Sayfayı paylaş' }),
      el('p', { textContent: tooLong ? 'Bu sayfa bağlantıya sığmayacak kadar uzun. Dosya olarak gönderin.'
        : 'Bağlantıyı alan herkes sayfayı okuyabilir, değiştiremez. Sayfanın şu anki hâlidir; sonradan yazdıklarınız yansımaz. Geri alınamaz.' }),
      ...(tooLong ? [] : [input, el('div', {}, copy, ...(navigator.share || Native.android ? [send] : []))]),
      ...(data.omitted ? [el('p', { textContent: `${data.omitted} blok (görsel, dosya, alt sayfa vb.) bağlantıya girmez.` })] : []),
      el('button', { className: 'line', textContent: '⤓ HTML dosyası olarak gönder (görseller dâhil)', onclick: () => Extras.share(p) }));
  },
  async view() {
    const page = el('article', { id: 'shared' });
    document.body.replaceChildren(page);
    document.body.classList.add('view');
    try {
      const d = await this.unpack(location.hash.slice(3));
      document.title = d.t || 'Defter';
      page.append(el('small', { textContent: 'Paylaşılan sayfa (salt okunur). İçerik bağlantıyı gönderene aittir.' }),
        el('div', { className: 'big', textContent: UI.hasIcon({ icon: d.i }) ? String(d.i).slice(0, 8) : '' }),
        el('h1', { dir: 'auto', textContent: d.t || 'Başlıksız' }));
      let num = 0;
      for (const b of d.b) {
        num = b.type === 'num' ? num + 1 : 0;
        const row = el('div', { className: 'row t-' + String(b.type).replace(/\W/g, '') + (b.checked ? ' done' : '') });
        row.style.setProperty('--ind', Math.min(8, +b.indent || 0));
        if (b.rows) row.append(el('div', { className: 'scroll' }, el('table', { className: 'grid' },
          ...b.rows.map(r => el('tr', {}, ...r.map(c => el('td', { dir: 'auto', innerHTML: clean(c) })))))));
        else if (b.type === 'hr') row.append(el('hr'));
        else {
          const mark = { bul: '•', num: num + '.', todo: b.checked ? '☑' : '☐', toggle: '▸' }[b.type];
          if (mark) row.append(el('span', { className: 'mark', textContent: mark === '▸' ? '▹' : mark }));
          row.append(el('div', { className: 'content', dir: 'auto', innerHTML: clean(b.html) }));
        }
        page.append(row);
      }
    } catch (e) { page.replaceChildren(el('p', { textContent: e instanceof TypeError && /deflate-raw|Compression/i.test(e.message) ? 'Bu cihazın web motoru eski, sayfayı gösteremiyor. Bağlantıyı güncel bir tarayıcıda açın.' : 'Bu bağlantı bozuk veya eksik kopyalanmış.' })); }
  }
};
window.Share = Share;
