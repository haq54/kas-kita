'use strict';
/* EMULATOR: audit-baca-saja.js dengan SDK asli (10.12.2), app.js repo tanpa tambalan, dan firestore.rules asli (kecuali disebut lain). */
const fs = require('fs');
const path = require('path');
const { initializeTestEnvironment } = require(require.resolve('@firebase/rules-unit-testing', { paths: [path.join(__dirname, '..', 'integrasi-test')] }));
const H = require('../integrasi-test/harness');
const C = require('../audit-chunk/cek');
const { DEV } = require('../audit-chunk/data');
const ASLI = fs.readFileSync(path.join(__dirname, 'audit-baca-saja.js'), 'utf8');
const PENJAGA = "var PROYEK = 'kas-kelas-b3e65';";
if (ASLI.split(PENJAGA).length !== 2) throw new Error('konstanta proyek tidak ditemukan tepat satu kali');
const SKRIP = ASLI.replace(PENJAGA, `var PROYEK = '${H.PROJECT}';`);   // satu-satunya perubahan: proyek Emulator
const RULES = fs.readFileSync(path.resolve(__dirname, '..', 'firestore.rules'), 'utf8');

const K = 'KRAHASIA', G = 'groups/' + K, K2 = 'KODEDUA2', G2 = 'groups/' + K2;
const AID = 'a-mRAHASIA1-ABCDEFGHIJ0123456789';
const RAHASIA = /RAHASIA|KODEDUA2/;
const foto = { data: 'FOTORAHASIA'.repeat(20), ts: 1 };
const sehat = (g) => ({
  [g]: { nama: 'NAMARAHASIA', dibuat: 1 }, [g + '/members/mRAHASIA1']: { nama: 'NAMARAHASIA', nim: 'NIMRAHASIA', mulai: '2026-01', aktif: true, ts: 1 },
  [g + '/akun/uRAHASIA1']: { uid: 'uRAHASIA1', status: 'terverifikasi', mid: 'mRAHASIA1', email: 'EMAILRAHASIA@x.test', ts: 1 },
  [g + '/tautMid/mRAHASIA1']: { uid: 'uRAHASIA1', ts: 1, oleh: 'uHost' },
});
function cacat(g) {   // lima jenis orphan
  const S = sehat(g), aidLama = 'a-mLAMARAHASIA-ABCDEFGHIJ0123456789';
  delete S[g + '/members/mRAHASIA1'];
  S[g + '/members/mLAIN'] = { nama: 'L', nim: '2', mulai: '2026-01', aktif: true, ts: 1 };
  S[g + '/klaim/mHILANGRAHASIA'] = { mid: 'mHILANGRAHASIA', uid: 'uRAHASIA9', status: 'pending', aid: 'a-mHILANGRAHASIA-ABCDEFGHIJ0123456789' };
  S[g + '/klaim/mLAIN/bukti/foto'] = foto;
  S[g + '/log/' + aidLama] = { ts: 2, aksi: 'uji', ket: 'uji', uid: 'uHost' };
  S[g + '/klaimArsip/' + aidLama + '/bukti/foto'] = foto;
  return S;
}

(async () => {
  const fsUp = H.hostPort('FIRESTORE_EMULATOR_HOST'), auth = H.hostPort('FIREBASE_AUTH_EMULATOR_HOST');
  const env = await H.envAdmin();
  const admin = async (fn) => { let x; await env.withSecurityRulesDisabled(async (c) => { x = await fn(c.firestore()); }); return x; };
  const { s: server, base } = await H.servis();
  const br = await H.chromium.launch();
  await H.bersihkanPengguna(auth);
  for (const u of ['uHost', 'uLain', DEV]) await H.buatPengguna(auth, u, u + '@mail.test');

  let ditanam = [];
  async function semai(...bagian) {
    await env.clearFirestore();
    const S = Object.assign({}, ...bagian);
    for (const p of Object.keys(S)) await admin((db) => db.doc(p).set(S[p]));
    ditanam = Object.keys(S);
  }
  const rest = async (p) => {
    const r = await fetch(`http://${fsUp.host}:${fsUp.port}/v1/projects/${H.PROJECT}/databases/(default)/documents/${p}`, { headers: { Authorization: 'Bearer owner' } });
    if (!r.ok) throw new Error('baca emulator gagal ' + r.status);
    return r.json();
  };
  const cap = async () => { const m = []; for (const p of ditanam) m.push(p + '|' + (await rest(p)).updateTime); return m.join(); };
  const jumlahAudit = async () => ((await rest('audit')).documents || []).length;

  /* Halaman aplikasi TANPA kode room, sebagai uid. */
  async function halaman(uid) {
    const { ctx } = await H.konteks(br, { project: H.PROJECT, fsPort: fsUp.port, authUrl: 'http://' + auth.host + ':' + auth.port, email: uid + '@mail.test', sandi: H.SANDI });
    const p = await ctx.newPage();
    p.konsol = []; p.tulis = [];
    p.on('console', (m) => p.konsol.push(m.text()));
    p.on('pageerror', (e) => { p.konsol.push(String(e)); console.log('[PAGEERROR] ' + e); });
    p.on('request', (r) => { if (/\/Write\/channel|:commit|:batchWrite/.test(r.url())) p.tulis.push(r.url()); });
    await p.goto(base);
    await p.waitForFunction((u) => window.firebase && firebase.apps.length && firebase.auth().currentUser && firebase.auth().currentUser.uid === u, uid, { timeout: 30000 });
    await p.waitForTimeout(2000);
    p.tutup = () => ctx.close();
    return p;
  }
  /* Jalankan satu panggilan; kembalikan hasil atau pesan galat. */
  const panggil = (p, ekspresi) => p.evaluate(async (x) => { try { return { h: await eval(x) }; } catch (e) { return { galat: e.message }; } }, ekspresi);
  const temuan = (h) => h.rooms.flatMap((r) => (r.kejadian || []).flatMap((k) => k.temuan));
  const jenis = (h) => temuan(h).map((t) => t.jenis + ':' + t.status).sort().join(' ');

  const wajib = [];
  const sk = async (nama, fn) => { wajib.push(nama); await C.skenario(nama, fn); };

  await sk('E1 project ID bukan produksi: skrip APA ADANYA menolak', async () => {
    await semai(sehat(G));
    const p = await halaman(DEV);
    try {
      await p.evaluate(ASLI);
      const r = await panggil(p, `auditP12.satuRoom('${K}')`);
      C.periksa('ditolak karena proyek', !!r.galat && r.galat.startsWith('DIHENTIKAN: proyek'));
      C.periksa('tidak ada instance Firebase tambahan', (await p.evaluate(() => firebase.apps.length)) === 1);
    } finally { await p.tutup(); }
  });
  await sk('E2 akun bukan Dev ditolak', async () => {
    await semai(sehat(G));
    for (const uid of ['uHost', 'uLain']) {
      const p = await halaman(uid);
      try {
        await p.evaluate(SKRIP);
        for (const x of [`auditP12.satuRoom('${K}')`, `auditP12.semuaRoom({ setuju: 'SEMUA ROOM' })`]) {
          const r = await panggil(p, x);
          C.periksa(`${uid} ${x.split('.')[1].split('(')[0]}: ditolak karena bukan Dev`, !!r.galat && r.galat.startsWith('DIHENTIKAN: akun'));
        }
        C.periksa(`${uid}: tidak ada instance Firebase tambahan`, (await p.evaluate(() => firebase.apps.length)) === 1);
      } finally { await p.tutup(); }
    }
  });
  await sk('E3 satu room: lima jenis orphan, penyamaran, tanpa tulisan', async () => {
    await semai(cacat(G), sehat(G2));
    const p = await halaman(DEV);
    try {
      C.periksa('Dev tanpa membuka room: aplikasi tidak menulis catatan audit', (await jumlahAudit()) === 0);
      await p.evaluate(SKRIP);
      const sebelum = await cap(); p.tulis.length = 0; p.konsol.length = 0;
      const r = await panggil(p, `auditP12.satuRoom('${K}')`), h = r.h;
      console.log('[HASIL] ' + JSON.stringify(h || r));
      C.periksa('lengkap', h.status === 'lengkap' && h.jumlahRoom === 1);
      C.periksa('lima jenis terkonfirmasi', jenis(h) === ['akun-tanpa-anggota', 'bukti-arsip-tanpa-induk', 'bukti-klaim-tanpa-induk', 'klaim-tanpa-anggota', 'tautMid-tanpa-anggota'].map((j) => j + ':terkonfirmasi').sort().join(' '));
      C.periksa('keluaran dan konsol tanpa penanda rahasia', !RAHASIA.test(JSON.stringify(h) + p.konsol.join('\n')) && p.konsol.length > 0);
      C.periksa('asli() memetakan label', (await p.evaluate(() => auditP12.asli('R1'))) === K);
      C.periksa('tidak ada permintaan tulis selama audit', p.tulis.length === 0);
      C.periksa('semua dokumen tidak berubah (updateTime), tidak ada catatan audit', (await cap()) === sebelum && (await jumlahAudit()) === 0);
      C.periksa('instance sementara dihapus, sesi Dev di aplikasi tetap', await p.evaluate((u) => firebase.apps.length === 1 && firebase.auth().currentUser.uid === u, DEV));
    } finally { await p.tutup(); }
  });
  await sk('E4 bukti arsip yatim pada aid klaim yang menunggu', async () => {
    await semai(sehat(G), { [G + '/klaim/mRAHASIA1']: { mid: 'mRAHASIA1', uid: 'uRAHASIA1', status: 'pending', aid: AID }, [G + '/klaimArsip/' + AID + '/bukti/foto']: foto });
    const p = await halaman(DEV);
    try {
      await p.evaluate(SKRIP);
      const h = (await panggil(p, `auditP12.satuRoom('${K}')`)).h;
      C.periksa('terdeteksi terkonfirmasi', jenis(h) === 'bukti-arsip-tanpa-induk:terkonfirmasi' && h.status === 'lengkap');
    } finally { await p.tutup(); }
  });
  await sk('E5 mode semua room', async () => {
    await semai(cacat(G), sehat(G2));
    const p = await halaman(DEV);
    try {
      await p.evaluate(SKRIP);
      C.periksa('tanpa persetujuan eksplisit ditolak', ((await panggil(p, 'auditP12.semuaRoom()')).galat || '').startsWith('DIHENTIKAN'));
      const h = (await panggil(p, `auditP12.semuaRoom({ setuju: 'SEMUA ROOM' })`)).h;
      C.periksa('2 room diperiksa, lengkap', h.jumlahRoom === 2 && h.rooms.length === 2 && h.status === 'lengkap');
      C.periksa('temuan hanya pada satu room', h.rooms.filter((x) => x.kejadian.length).length === 1 && !RAHASIA.test(JSON.stringify(h)));
    } finally { await p.tutup(); }
  });
  await sk('E6 klaim baru masuk saat audit berjalan: tidak_konklusif', async () => {
    await semai(sehat(G));
    const p = await halaman(DEV);
    try {
      let dipanggil = 0;
      await p.exposeFunction('ubahData', async () => {
        dipanggil++;
        await admin(async (db) => { await db.doc(G + '/klaim/mRAHASIA1').set({ mid: 'mRAHASIA1', uid: 'uRAHASIA1', status: 'pending', aid: AID }); await db.doc(G + '/klaim/mRAHASIA1/bukti/foto').set(foto); });
      });
      await p.evaluate(SKRIP);
      const h = (await panggil(p, `auditP12.satuRoom('${K}', { padaTahap: () => window.ubahData() })`)).h;
      console.log('[HASIL] ' + JSON.stringify(h));
      C.periksa('perubahan benar-benar terjadi', dipanggil === 1);
      C.periksa('calon temuan ditandai tidak_konklusif, tidak ada orphan pasti', jenis(h) === 'bukti-klaim-tanpa-induk:tidak_konklusif' && h.kejadianTerkonfirmasi === 0 && h.kesimpulan.startsWith('PERLU DIULANG'));
    } finally { await p.tutup(); }
  });
  await sk('E7 batas baca dan room tidak ada', async () => {
    await semai(cacat(G));
    const p = await halaman(DEV);
    try {
      await p.evaluate(SKRIP);
      let h = (await panggil(p, `auditP12.satuRoom('${K}', { batasBaca: 4 })`)).h;
      C.periksa('batas terlampaui: tidak bersih', h.status !== 'lengkap' && h.kesimpulan.startsWith('TIDAK BISA') && h.baca.perkiraanBaca <= 5);
      h = (await panggil(p, `auditP12.satuRoom('SALAH123')`)).h;
      C.periksa('kode salah: gagal/tidak_ditemukan', h.status === 'gagal' && h.rooms[0].status === 'tidak_ditemukan');
    } finally { await p.tutup(); }
  });
  await sk('E8 jumlah baca pada room contoh (40 anggota, 500 log, 20 arsip)', async () => {
    const S = { [G]: { nama: 'U', dibuat: 1 } };
    for (let i = 0; i < 40; i++) { S[`${G}/members/m${i}`] = { nama: 'M' }; S[`${G}/akun/u${i}`] = { uid: 'u' + i, status: 'terverifikasi', mid: 'm' + i }; S[`${G}/tautMid/m${i}`] = { uid: 'u' + i }; }
    for (let i = 0; i < 20; i++) { const id = `a-m${i}-ABCDEFGHIJ01234567${String(i).padStart(2, '0')}`; S[`${G}/log/${id}`] = { ts: 1 }; S[`${G}/klaimArsip/${id}`] = { mid: 'm' + i }; }
    for (let i = 20; i < 500; i++) S[`${G}/log/x${i}`] = { ts: 1 };
    await semai(S);
    const p = await halaman(DEV);
    try {
      await p.evaluate(SKRIP);
      console.log('[AMATAN] SDK compat punya count(): ' + (await p.evaluate((g) => typeof firebase.firestore().collection(g).count, G + '/log')));
      const h = (await panggil(p, `auditP12.satuRoom('${K}')`)).h;
      console.log('[AMATAN] baca: ' + JSON.stringify(h.baca));
      C.periksa('47 query, 641 dokumen, 682 perkiraan baca (sama dengan tiruan)', h.status === 'lengkap' && h.baca.query === 47 && h.baca.dokumen === 641 && h.baca.perkiraanBaca === 682);
    } finally { await p.tutup(); }
  });
  await sk('E9 tidak ada data audit di penyimpanan peramban (dengan pembanding)', async () => {
    await semai(cacat(G), sehat(G2));
    const p = await halaman(DEV);
    try {
      const isiSimpanan = () => p.evaluate(async () => {
        const potong = [JSON.stringify(Object.entries(localStorage)), JSON.stringify(Object.entries(sessionStorage))];
        const minta = (r) => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
        for (const d of await indexedDB.databases()) {
          const db = await minta(indexedDB.open(d.name));
          for (const s of db.objectStoreNames) { const t = db.transaction(s).objectStore(s); const [k, v] = await Promise.all([minta(t.getAllKeys()), minta(t.getAll())]); potong.push(d.name, s, JSON.stringify(k), JSON.stringify(v)); }
          db.close();
        }
        return potong.join('\n');
      });
      await p.evaluate(SKRIP);
      await panggil(p, `auditP12.semuaRoom({ setuju: 'SEMUA ROOM' })`);
      await panggil(p, `auditP12.satuRoom('${K}')`);
      await p.waitForTimeout(2000);
      const sesudah = await isiSimpanan();
      C.periksa('sesudah audit: tidak ada penanda rahasia di localStorage, sessionStorage, IndexedDB', !RAHASIA.test(sesudah));
      /* Pembanding: baca yang sama lewat instance aplikasi (berpersistensi) HARUS terlihat, agar pemeriksaan di atas bermakna. */
      await p.evaluate((g) => firebase.firestore().doc(g + '/akun/uRAHASIA1').get({ source: 'server' }), G2);
      await p.waitForTimeout(2000);
      C.periksa('pembanding: instance aplikasi menyimpan hasil baca dan alat periksa melihatnya', /EMAILRAHASIA/.test(await isiSimpanan()));
    } finally { await p.tutup(); }
  });
  /* Varian Rules HANYA di memori Emulator; paling akhir karena mengganti Rules. */
  await sk('E10 query ditolak Rules sungguhan: tidak lengkap, pesan asli tidak bocor', async () => {
    await semai(cacat(G));
    const lama = "col in ['members', 'pay', 'exp', 'log', 'cfg', 'iur', 'ipay', 'iexp'] && anggota(k)";
    if (RULES.split(lama).length !== 2) throw new Error('baris Rules tidak ditemukan tepat satu kali');
    const env2 = await initializeTestEnvironment({ projectId: H.PROJECT, firestore: { rules: RULES.replace(lama, lama.replace(" 'log',", '')) } });
    const p = await halaman(DEV);
    try {
      await p.evaluate(SKRIP); p.konsol.length = 0;
      const h = (await panggil(p, `auditP12.satuRoom('${K}')`)).h;
      console.log('[HASIL] ' + JSON.stringify(h));
      C.periksa('gagal pada tahap log dengan permission-denied', h.status === 'gagal' && h.rooms[0].kejadian === null && h.rooms[0].gagal[0].tahap === 'log' && h.rooms[0].gagal[0].kode === 'permission-denied');
      C.periksa('tidak dinyatakan bersih', h.kesimpulan.startsWith('TIDAK BISA'));
      C.periksa('tidak ada path atau penanda rahasia di keluaran maupun konsol', !RAHASIA.test(JSON.stringify(h) + p.konsol.join('\n')));
    } finally { await p.tutup(); await env2.cleanup(); }
  });

  C.tutup('EMULATOR (skrip audit)', wajib);
  await br.close(); server.close(); await env.cleanup();
})().catch((e) => { console.error(e); process.exit(1); });
