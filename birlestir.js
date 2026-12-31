'use strict';
/* İki cihazın aynı sayfadaki değişikliklerini tek sayfada birleştirir. "base": son eşitlenen hâlin parmak izi;
   hangi satırı hangi cihazın değiştirdiği ondan anlaşılır. Hiçbir zaman ikinci bir sayfa açılmaz. */
const Merge = {
  meta: ['id', 'blocks', 'created', 'updated', 'dirty', 'rev', 'fileId', 'base'],
  copyMark: ' (diğer cihazdaki sürüm)',
  stable: v => JSON.stringify(v, (k, x) => x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).sort().map(i => [i, x[i]])) : x),
  hash(v) {
    const s = this.stable(v) ?? '';
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
    return (h >>> 0).toString(36) + '.' + s.length;
  },
  keys(...pages) { return [...new Set(pages.flatMap(Object.keys))].filter(k => !this.meta.includes(k)); },
  sig(p) {
    const q = JSON.parse(JSON.stringify(p));
    return { f: Object.fromEntries(this.keys(q).map(k => [k, this.hash(q[k])])), b: Object.fromEntries(q.blocks.map(b => [b.id, this.hash(b)])) };
  },
  words: b => textOf(b.html || '') + JSON.stringify(b.rows || '') + (b.fileId || b.page || ''),
  // sonuç: { page, clash } — clash: aynı satır iki yerde de değişmiş, ikisi de tutuldu
  pages(local, remote) {
    const base = local.base, newer = (local.updated || 0) >= (remote.updated || 0) ? local : remote, older = newer === local ? remote : local;
    const same = (a, b) => this.stable(a) === this.stable(b);
    const page = { ...newer };
    for (const k of this.keys(local, remote)) {
      let v = newer[k];
      if (!same(local[k], remote[k]) && base) {
        if (this.hash(local[k]) === base.f[k]) v = remote[k];
        else if (this.hash(remote[k]) === base.f[k]) v = local[k];
      }
      if (v === undefined) delete page[k]; else page[k] = v;
    }
    let clash = false;
    const other = new Map(older.blocks.map(b => [b.id, b])), mine = new Set(newer.blocks.map(b => b.id));
    const unchanged = b => base && base.b[b.id] === this.hash(b);
    const blocks = [];
    for (const n of newer.blocks) {
      const o = other.get(n.id);
      if (!o) { if (!unchanged(n)) blocks.push(n); continue; } // öteki cihaz sildiyse düşer
      if (same(n, o)) blocks.push(n);
      else if (unchanged(n)) blocks.push(o);
      else if (unchanged(o) || this.words(n) === this.words(o)) blocks.push(n);
      else {
        clash = true;
        blocks.push(n);
        const id = n.id + '-k';
        if (!mine.has(id) && !other.has(id)) blocks.push({ ...o, id });
      }
    }
    // yalnız eski tarafta kalan satırlar, orada hangi satırın altındaysa oraya girer
    older.blocks.forEach((b, i) => {
      if (mine.has(b.id) || unchanged(b) || blocks.some(x => x.id === b.id)) return;
      let at = -1;
      for (let j = i - 1; j >= 0 && at < 0; j--) at = blocks.findIndex(x => x.id === older.blocks[j].id);
      blocks.splice(at + 1, 0, b);
    });
    page.blocks = blocks;
    page.updated = Math.max(local.updated || 0, remote.updated || 0) + 1;
    return { page, clash };
  },
  keep(p) { return Store.req('versions', 'readwrite', s => s.put({ id: p.id + '|' + Date.now(), data: structuredClone({ title: p.title, blocks: p.blocks, props: p.props }) })).catch(() => {}); },

  // eski eşitlemeden kalan "(diğer cihazdaki sürüm)" sayfaları
  original(p) {
    if (!p?.title?.endsWith(this.copyMark)) return null;
    let title = p.title;
    while (title.endsWith(this.copyMark)) title = title.slice(0, -this.copyMark.length);
    return Store.live().find(x => x.id !== p.id && x.parent === p.parent && !x.template && (x.title || 'Başlıksız') === title) || null;
  },
  async copy(p) {
    const target = this.original(p);
    if (!target) return;
    await this.keep(target);
    const { page } = this.pages({ ...target, base: undefined }, { ...p, title: target.title, parent: target.parent, updated: 0 });
    for (const k of ['blocks']) target[k] = page[k];
    Store.touch(target);
    Store.children(p.id).forEach(c => { c.parent = target.id; Store.touch(c); });
    p.deleted = true; Store.touch(p);
    go(target.id); route();
    toast('Kopya asıl sayfayla birleştirildi (kopya çöpte duruyor)');
  }
};
window.Merge = Merge;
