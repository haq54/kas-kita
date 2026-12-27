'use strict';
/* P1-2 di tingkat Rules: tiap jenis tulisan diisolasi, lalu jumlah pasangan 13-25, 50, 100. Semua sebagai Dev. */
const H = require('../integrasi-test/harness');
const { DEV, K, room } = require('./data');
const G = 'groups/' + K;
let env;
const admin = (fn) => env.withSecurityRulesDisabled(async (c) => fn(c.firestore()));
const dev = () => env.authenticatedContext(DEV, { email: DEV + '@mail.test', email_verified: true }).firestore();

async function siapkan(isi, tanpa = []) {
  await env.clearFirestore();
  await admin(async (db) => { for (const p of Object.keys(isi)) if (!tanpa.includes(p)) await db.doc(p).set(isi[p]); });
}
/* Hanya permission-denied yang dicatat sebagai penolakan Rules. Galat lain dicatat terpisah, lalu skenario berikutnya tetap jalan. */
const catatan = [];
function catat(label, status, e) {
  const code = e ? (e.code || 'tanpa-code') : '-';
  catatan.push({ label, status, code });
  console.log(`[HASIL] ${label} => ${status} (code=${code})`);
  if (e) console.log(`[GALAT] ${label} :: code=${code} message=${e.message || String(e)}`);
}
async function hasil(label, siap, janji) {
  try { await siap(); } catch (e) { return catat(label, 'PERSIAPAN-GAGAL', e); }   // skenario tidak dijalankan di atas data yang tidak pasti
  try { await janji(); catat(label, 'BERHASIL'); }
  catch (e) { catat(label, e && e.code === 'permission-denied' ? 'DITOLAK' : 'GALAT-LAIN', e || {}); }
}

(async () => {
  env = await H.envAdmin();
  const isi = room(1);
  const sasaran = [G + '/akses/pembuat', G + '/log/l_0', G + '/akun/u_0', G + '/tautMid/m_0'];
  for (const p of sasaran) {
    const nama = p.slice(G.length + 1);
    await hasil(`SUDAH ADA, set ${nama} saja`, () => siapkan(isi), () => dev().doc(p).set(isi[p]));
    // pembanding: dokumen yang sama belum ada
    const d = nama === 'tautMid/m_0' ? Object.assign({}, isi[p], { oleh: DEV }) : isi[p];
    await hasil(`BELUM ADA, set ${nama} saja`, () => siapkan(isi, [p]), () => dev().doc(p).set(d));
  }
  for (const n of [13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 50, 100]) {
    const s = room(n);
    const ident = Object.keys(s).filter((p) => /\/(akun|tautMid)\//.test(p));
    await hasil(`room baru, ${n} pasang akun+tautMid`, () => siapkan(s, ident), () => {
      const db = dev(), b = db.batch();
      for (const p of ident) b.set(db.doc(p), p.includes('/tautMid/') ? Object.assign({}, s[p], { oleh: DEV }) : s[p]);
      return b.commit();
    });
  }
  console.log('\n=== RINGKASAN ===');
  for (const c of catatan) console.log(`${c.status}\tcode=${c.code}\t${c.label}`);
  const bermasalah = catatan.filter((c) => c.status !== 'BERHASIL' && c.status !== 'DITOLAK');
  if (bermasalah.length) { console.log(`${bermasalah.length} skenario TIDAK menghasilkan kesimpulan Rules.`); process.exitCode = 1; }
  await env.cleanup();
})().catch((e) => { console.error(e); process.exit(1); });
