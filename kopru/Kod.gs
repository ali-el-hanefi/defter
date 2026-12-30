/* Defter köprüsü: Drive'daki "Defter Gelen" klasörüne düşen belge ve dosyaları Defter'e sayfa olarak yazar.
   Klasörü yalnız okur; Defter'in gizli alanından başka yere yazmaz. */
const KLASOR = '1q4d-sJh8ikoLWoryh8O2C1MFKiBbGc1o';
const API = 'https://www.googleapis.com/drive/v3/files', YUKLE = 'https://www.googleapis.com/upload/drive/v3/files';
const KOK = 'gelen-raporlar', PARCA = 32 * 1024 * 1024;

function kur() {
  ScriptApp.getProjectTriggers().forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('aktar').timeBased().everyMinutes(5).create();
  aktar();
}
function iste(url, ek) {
  const o = Object.assign({ muteHttpExceptions: true }, ek);
  o.headers = Object.assign({ Authorization: 'Bearer ' + ScriptApp.getOAuthToken() }, o.headers);
  const r = UrlFetchApp.fetch(url, o), k = r.getResponseCode();
  if (k >= 400) throw new Error(k + ' ' + r.getContentText().slice(0, 300));
  return r;
}
const sorgu = p => '?' + Object.keys(p).map(k => k + '=' + encodeURIComponent(p[k])).join('&');
const oku = r => JSON.parse(r.getContentText('UTF-8'));

function aktar() {
  const kilit = LockService.getScriptLock();
  if (!kilit.tryLock(1000)) return;
  try {
    const kayit = PropertiesService.getScriptProperties(), bitti = kayit.getProperties();
    const liste = oku(iste(API + sorgu({ q: `'${KLASOR}' in parents and trashed = false`, pageSize: 200, orderBy: 'createdTime desc', fields: 'files(id,name,mimeType,size)' }))).files;
    const yeni = liste.filter(f => !bitti['f_' + f.id] && f.mimeType !== 'application/vnd.google-apps.folder').reverse();
    if (!yeni.length) return;
    const gruplar = {};
    yeni.forEach(f => {
      const ad = f.name.normalize('NFC').replace(/\.(md|txt|mp3|m4a|wav|ogg|jpe?g|png|webp|pdf|docx?|html?)$/i, '').trim();
      (gruplar[ad] = gruplar[ad] || []).push(f);
    });
    kokSayfa();
    Object.keys(gruplar).forEach(ad => {
      try { sayfa(ad, gruplar[ad], kayit); } catch (e) { console.error(ad + ': ' + e.message); }
    });
  } finally { kilit.releaseLock(); }
}

function metin(f) {
  if (f.mimeType === 'application/vnd.google-apps.document')
    return iste(`${API}/${f.id}/export?mimeType=text%2Fmarkdown`).getContentText('UTF-8')
      .replace(/^\[image\d+\]:.*$/gm, '').replace(/!\[[^\]]*\]\[[^\]]*\]/g, '').replace(/\\([\\`*_{}\[\]()#+\-.!>~|=])/g, '$1');
  if (/^text\/(markdown|plain|x-markdown)/.test(f.mimeType) || /\.(md|txt)$/i.test(f.name)) return iste(`${API}/${f.id}?alt=media`).getContentText('UTF-8');
  return null;
}

function sayfa(ad, dosyalar, kayit) {
  const anahtar = 's_' + ad.slice(0, 200);
  let id = kayit.getProperty(anahtar), eski = id && bul(id + '.json');
  const p = eski ? oku(iste(`${API}/${eski}?alt=media`)) : null;
  const veri = p && !p.deleted ? p : { id: Utilities.getUuid(), parent: KOK, title: ad, icon: '📄', created: Date.now(), blocks: [] };
  if (!p || p.deleted) { id = veri.id; eski = null; }
  const parcalar = [], ekler = [];
  dosyalar.forEach(f => {
    const m = metin(f);
    if (m !== null) { parcalar.push(m.replace(/^\uFEFF?\s*# [^\n]*\n/, '')); return; }
    if (/^application\/vnd\.google-apps/.test(f.mimeType)) return;
    const fileId = Utilities.getUuid();
    dosya(f, fileId);
    ekler.push({ id: Utilities.getUuid(), type: /^image\//.test(f.mimeType) ? 'image' : 'file', html: '', fileId, name: f.name, mime: f.mimeType, size: Number(f.size) });
  });
  veri.blocks = ekler.concat(veri.blocks);
  if (parcalar.length) veri.md = (veri.md ? veri.md + '\n\n' : '') + parcalar.join('\n\n');
  veri.updated = Math.max(Date.now(), (veri.updated || 0) + 1);
  yaz(id + '.json', JSON.stringify(veri), eski);
  kayit.setProperty(anahtar, id);
  dosyalar.forEach(f => kayit.setProperty('f_' + f.id, '1'));
}

function kokSayfa() {
  if (bul(KOK + '.json')) return;
  yaz(KOK + '.json', JSON.stringify({ id: KOK, parent: null, title: 'Gelen Raporlar', icon: '📥', created: Date.now(), updated: Date.now(), blocks: [] }), null);
}
function bul(ad) {
  const f = oku(iste(API + sorgu({ spaces: 'appDataFolder', q: `name = '${ad}'`, fields: 'files(id)' }))).files;
  return f.length ? f[0].id : null;
}
function yaz(ad, govde, varolan) {
  const id = varolan || oku(iste(API, { method: 'post', contentType: 'application/json', payload: JSON.stringify({ name: ad, parents: ['appDataFolder'] }) })).id;
  iste(`${YUKLE}/${id}?uploadType=media`, { method: 'patch', contentType: 'application/json', payload: Utilities.newBlob(govde).getBytes() });
}
/* büyük sesler parça parça taşınır */
function dosya(f, fileId) {
  const boy = Number(f.size), adres = iste(YUKLE + '?uploadType=resumable', { method: 'post', contentType: 'application/json', headers: { 'X-Upload-Content-Type': f.mimeType }, payload: JSON.stringify({ name: 'blob-' + fileId, parents: ['appDataFolder'] }) }).getHeaders();
  const hedef = adres.Location || adres.location;
  for (let i = 0; i < boy; i += PARCA) {
    const son = Math.min(boy, i + PARCA) - 1;
    const b = iste(`${API}/${f.id}?alt=media`, { headers: { Range: `bytes=${i}-${son}` } }).getContent();
    iste(hedef, { method: 'put', contentType: f.mimeType, headers: { 'Content-Range': `bytes ${i}-${son}/${boy}` }, payload: b, followRedirects: false });
  }
}
