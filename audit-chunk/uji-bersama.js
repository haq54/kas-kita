'use strict';
/* Uji periksaData() itu sendiri dengan database tiruan (bukan Emulator). */
const { room, DEV } = require('./data');
const { periksaData } = require('./bersama');
const V = require('./nilai');
const G = V.G;

function tiruan(isi) {
  const snap = (p) => ({ id: p.split('/').pop(), exists: isi.has(p), data: () => isi.get(p) });
  const db = {
    doc: (p) => ({ get: async () => snap(p) }),
    collection: (c) => ({ get: async () => [...isi.keys()].filter((p) => p.startsWith(c + '/') && !p.slice(c.length + 1).includes('/')).map(snap) }),
  };
  return { withSecurityRulesDisabled: async (f) => f({ firestore: () => db }) };
}

module.exports = async () => {
  const s = room(V.N);
  const lengkap = () => {
    const m = new Map(Object.entries(s).map(([p, d]) => [p, p.includes('/tautMid/') ? { ...d, oleh: DEV } : d]));
    m.set('audit/a1', { kode: 'K1ROOMAA' });
    return m;
  };
  const kasus = [
    ['utuh', () => {}, (d) => V.lengkap(d).every(([, v]) => v) && d.audit === 1],
    ...V.DASAR.map((p) => [`hilang ${p}`, (m) => m.delete(p), (d) => d.hilang.join() === p && !V.lengkap(d).every(([, v]) => v)]),
    ...['pay', 'exp', 'cfg', 'akses', 'iur', 'ipay', 'iexp', 'klaim', 'klaimArsip', 'logPelaku'].map((c) => [`dokumen tambahan di ${c}`, (m) => m.set(`${G}/${c}/tambahan`, {}), (d) => d.lebih === 1]),
    ['batas cakupan: bukti TIDAK terbaca', (m) => m.set(G + '/klaim/x/bukti/y', {}), (d) => d.lebih === 0],
  ];
  let salah = 0;
  const log = console.log;
  for (const [nama, ubah, cocok] of kasus) {
    const m = lengkap(); ubah(m);
    console.log = () => {};
    let ok = false;
    try { ok = cocok(await periksaData(tiruan(m), s)); } finally { console.log = log; }
    if (!ok) salah++;
    console.log(`${ok ? 'OK  ' : 'SALAH'} periksaData: ${nama}`);
  }
  if (salah) { console.log(`${salah} kasus periksaData SALAH`); process.exit(1); }
};
