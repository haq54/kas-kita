'use strict';
/* Pembacaan dan pemeriksaan isi room di Emulator (dipakai chunk.js dan probe.js). */
const { DEV } = require('./data');
const { N, G, DASAR } = require('./nilai');
const KODE = G.split('/')[1];
/* Cakupan bacaan: 14 koleksi room yang dikenal firestore.rules + dokumen room + audit (tingkat atas, kode room ini).
 * TIDAK dibaca: subkoleksi klaim/{id}/bukti dan klaimArsip/{id}/bukti, koleksi bernama lain, room lain. Jadi "lebih" BUKAN pemeriksaan menyeluruh. */
const KOL = ['members', 'akun', 'tautMid', 'log', 'akses', 'cfg', 'pay', 'exp', 'iur', 'ipay', 'iexp', 'klaim', 'klaimArsip', 'logPelaku'];
const urut = (o) => JSON.stringify(o, (k, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.keys(v).sort().reduce((a, x) => { a[x] = v[x]; return a; }, {}) : v));

async function periksaData(env, s) {
  const isi = {};
  let audit = 0;
  await env.withSecurityRulesDisabled(async (c) => {
    const db = c.firestore();
    for (const k of KOL) (await db.collection(G + '/' + k).get()).forEach((d) => { isi[G + '/' + k + '/' + d.id] = d.data(); });
    const d = await db.doc(G).get(); if (d.exists) isi[G] = d.data();
    (await db.collection('audit').get()).forEach((x) => { if (x.data().kode === KODE) audit++; });
  });
  const jml = {};
  for (const k of KOL) jml[k] = Object.keys(isi).filter((p) => p.startsWith(G + '/' + k + '/')).length;
  let beda = 0, setengah = 0;
  const hilang = [];
  const tersambung = [];
  for (const p of Object.keys(s)) {
    if (!isi[p]) { hilang.push(p); continue; }
    const harap = p.includes('/tautMid/') ? Object.assign({}, s[p], { oleh: DEV }) : s[p];
    if (urut(harap) !== urut(isi[p])) beda++;
  }
  const lebih = Object.keys(isi).filter((p) => !(p in s)).length;
  for (let i = 0; i < N; i++) {
    const m = isi[G + '/members/m_' + i], a = isi[G + '/akun/u_' + i], t = isi[G + '/tautMid/m_' + i];
    if (m && a && t && a.mid === 'm_' + i && a.status === 'terverifikasi' && t.uid === 'u_' + i) tersambung.push(i);
    else if (a || t) setengah++;
  }
  console.log(`[DATA] members=${jml.members} akun=${jml.akun} tautMid=${jml.tautMid} log=${jml.log} audit=${audit} | dokumen sumber=${Object.keys(s).length} hilang=${hilang.length} beda=${beda} lebih=${lebih} | tersambung=${tersambung.length}/${N} setengah=${setengah}`);
  const dasar = DASAR.filter((p) => hilang.includes(p));
  if (dasar.length) console.log(`[DATA] dokumen dasar TIDAK ADA: ${dasar.join(', ')}`);
  return { jml, hilang, beda, lebih, setengah, tersambung, audit };
}
module.exports = { periksaData };
