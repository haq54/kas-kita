'use strict';
/* PROBE / DIAGNOSTIK, BUKAN fitur aplikasi: tulisan batch dibuat oleh tes (Rules tetap berlaku). Keadaan awal disemai sendiri. */
const H = require('../integrasi-test/harness');
const { DEV, room } = require('./data');
const C = require('./cek');
const V = require('./nilai');
const { periksaData } = require('./bersama');
const G = V.G;

(async () => {
  const env = await H.envAdmin();
  const s = room(V.N);
  const semai = async (boleh) => {
    await env.clearFirestore();
    await env.withSecurityRulesDisabled(async (c) => {
      const db = c.firestore();
      for (const p of Object.keys(s)) {
        if (!boleh(p)) continue;
        await db.doc(p).set(p.includes('/tautMid/') ? Object.assign({}, s[p], { oleh: DEV }) : s[p]);
      }
    });
  };
  const nomor = (p) => (/\/(akun|tautMid)\/[um]_(\d+)$/.exec(p) || [])[2];
  const dev = () => env.authenticatedContext(DEV, { email: DEV + '@mail.test', email_verified: true }).firestore();
  const kirim = async (daftar) => {
    const db = dev(), b = db.batch();
    for (const i of daftar) { b.set(db.doc(G + '/akun/u_' + i), s[G + '/akun/u_' + i]); b.set(db.doc(G + '/tautMid/m_' + i), Object.assign({}, s[G + '/tautMid/m_' + i], { oleh: DEV })); }
    await b.commit();
  };
  /* Catat hasil tulisan yang diharapkan ditolak Rules. */
  const harusDitolak = async (label, daftar) => {
    try { await kirim(daftar); C.periksa(label, false); }
    catch (e) {
      console.log(`[GALAT] ${label} :: code=${e.code} message=${e.message}`);
      if (e.code === 'permission-denied') C.periksa(label, true); else C.belum(label, 'galat lain: ' + e.code);
    }
  };
  const wajib = [];
  const jalankan = async (nama, fn) => { wajib.push(nama); await C.skenario(nama, fn); };

  for (const u of [10, 20]) {
    await jalankan(`PROBE lanjutkan hanya pasangan yang belum ada, ukuran=${u}`, async () => {
      await semai((p) => nomor(p) === undefined || +nomor(p) < 2 * u);
      const awal = await periksaData(env, s);
      for (const [label, v] of V.dataParsial(awal, 2 * u)) C.periksa('persiapan: ' + label, v);
      const sisa = V.deret(2 * u, V.N - 2 * u);
      for (let j = 0; j < sisa.length; j += u) await kirim(sisa.slice(j, j + u));
      const d = await periksaData(env, s);
      for (const [label, v] of V.lengkap(d)) C.periksa(label, v);
      await harusDitolak('kirim ulang pasangan yang sudah ada ditolak Rules', [0]);
    });
  }
  await jalankan('DIAGNOSTIK sebab penolakan anggota hilang (pembanding m_24)', async () => {
    await semai((p) => p !== G + '/members/m_24' && (nomor(p) === undefined || +nomor(p) < 20));
    const awal = await periksaData(env, s);
    for (const [label, v] of V.dataParsial(awal, 20, [24])) C.periksa('persiapan: ' + label, v);
    const b3 = V.deret(20, 10);
    await harusDitolak('tanpa anggota m_24: batch 20..29 ditolak Rules', b3);
    await env.withSecurityRulesDisabled(async (c) => { await c.firestore().doc(G + '/members/m_24').set(s[G + '/members/m_24']); });
    await kirim(b3);   // bila gagal, skenario tercatat BELUM TERVERIFIKASI
    const d = await periksaData(env, s);
    for (const [label, v] of V.dataParsial(d, 30)) C.periksa('hanya menambah m_24, batch sama diterima: ' + label, v);
  });

  C.tutup('PROBE (bukan fitur aplikasi)', wajib);
  await env.cleanup();
})().catch((e) => { console.error(e); process.exit(1); });
