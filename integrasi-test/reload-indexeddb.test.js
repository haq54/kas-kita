'use strict';
/* Tahap 2: server MENERIMA transaksi, konfirmasi tidak sampai, lalu halaman di-RELOAD saat mutation masih tertunda di IndexedDB.
 * SDK asli 10.12.2 + Emulator (Rules produksi) [F]. Lihat RANCANGAN.md (Tahap 2).
 * Replay mutation oleh SDK tidak diklaim; yang dibuktikan: keadaan IndexedDB, hasil akhir di server, dan perilaku aplikasi. */
const { chromium, PROJECT, SANDI, PRODUKSI, hostPort, servis, buatProxy, konteks, envAdmin, buatPengguna, bersihkanPengguna } = require('./harness');

const K = 'K1ROOMAA', R = 'groups/' + K + '/', UID = 'uBen';
const akun = (u, mid, nim) => ({ uid: u, status: 'terverifikasi', nim, namaAkun: 'N ' + u, email: u + '@mail.test', ts: 1, mid, oleh: 'uHost' });
const SEED = {
  ['groups/' + K]: { nama: 'Room Uji', dibuat: 1 }, [R + 'akses/pembuat']: { uid: 'uHost' },
  [R + 'akses/roles']: { uHost: 'host', uBen: 'bendahara', label: {} },
  [R + 'cfg/main']: { base: 10000, naik: [], periode: 'bulan', tipeAnggota: 'individu' },
  [R + 'members/mHost']: { nama: 'Host', nim: '1', mulai: '2026-01', aktif: true, ts: 1 },
  [R + 'members/mBen']: { nama: 'Bendahara', nim: '2', mulai: '2026-01', aktif: true, ts: 1 },
  [R + 'members/m1']: { nama: 'Andi', nim: '3', mulai: '2026-01', aktif: true, ts: 1 },
  [R + 'akun/uHost']: akun('uHost', 'mHost', '1'), [R + 'tautMid/mHost']: { uid: 'uHost', ts: 1, oleh: 'uHost' },
  [R + 'akun/uBen']: akun('uBen', 'mBen', '2'), [R + 'tautMid/mBen']: { uid: 'uBen', ts: 1, oleh: 'uHost' },
};

let gagal = 0;
const cek = (nama, ok, info) => { if (!ok) gagal++; console.log((ok ? 'LULUS  ' : 'GAGAL  ') + nama + (info ? '  -> ' + info : '')); };
const jeda = (ms) => new Promise((r) => setTimeout(r, ms));
async function tunggu(fn, batasMs, ket) {
  const t0 = Date.now();
  for (;;) {
    const v = await fn();
    if (v) return v;
    if (Date.now() - t0 > batasMs) throw new Error('batas waktu: ' + ket);
    await jeda(100);
  }
}

(async () => {
  const fsUp = hostPort('FIRESTORE_EMULATOR_HOST'), auth = hostPort('FIREBASE_AUTH_EMULATOR_HOST');
  const env = await envAdmin();
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (c) => { const db = c.firestore(); for (const p of Object.keys(SEED)) await db.doc(p).set(SEED[p]); });
  await bersihkanPengguna(auth);
  await buatPengguna(auth, UID, UID + '@mail.test');
  const baca = async (kol) => {
    let hasil = [];
    await env.withSecurityRulesDisabled(async (c) => { hasil = (await c.firestore().collection(R + kol).get()).docs.map((d) => Object.assign({ id: d.id }, d.data())); });
    return hasil;
  };

  const proxy = await buatProxy(fsUp);
  const { s, base } = await servis();
  const br = await chromium.launch();
  const { ctx, keluar } = await konteks(br, { project: PROJECT, fsPort: proxy.port, authUrl: 'http://' + auth.host + ':' + auth.port, email: UID + '@mail.test', sandi: SANDI });
  const p = await ctx.newPage();
  const konsol = [];
  p.on('console', (m) => konsol.push(m.type() + ': ' + m.text()));
  p.on('pageerror', (e) => konsol.push('pageerror: ' + e));
  const ops = () => p.evaluate(() => Object.keys(localStorage).filter((k) => k.indexOf('kk-op:') === 0).length);
  const kartu = () => p.evaluate(() => Array.from(document.querySelectorAll('.opbox')).map((x) => x.innerText).join(' | '));
  /** Jumlah mutation tertunda di IndexedDB Firestore (store "mutations"); membaca langsung, tanpa lewat SDK. */
  const idb = () => p.evaluate(async () => {
    const dbs = await indexedDB.databases();
    const nama = dbs.map((d) => d.name).find((n) => /^firestore\/.*demo-kaskita/.test(n));
    if (!nama) return { err: 'DB Firestore tidak ditemukan', dbs: dbs.map((d) => d.name) };
    const db = await new Promise((ok, er) => { const r = indexedDB.open(nama); r.onsuccess = () => ok(r.result); r.onerror = () => er(r.error); });
    const toko = Array.from(db.objectStoreNames);
    if (toko.indexOf('mutations') < 0) { db.close(); return { err: 'store mutations tidak ada', toko }; }
    const semua = await new Promise((ok, er) => { const q = db.transaction('mutations', 'readonly').objectStore('mutations').getAll(); q.onsuccess = () => ok(q.result); q.onerror = () => er(q.error); });
    // isi tiap mutation = nama koleksi yang ditulisnya, mis. 'log+pay'
    const isi = semua.map((m) => m.mutations.map((w) => String((w.update && w.update.name) || w.delete || '').split('/').slice(-2)[0]).sort().join('+'));
    db.close();
    return { n: semua.length, isi, nama };
  });
  const siapCatat = async () => {
    await p.waitForSelector('#nav >> text=Catat', { timeout: 30000 });
    await p.click('#nav >> text=Catat');
  };
  const isi = async (jml) => {
    await p.waitForFunction(() => document.querySelectorAll('#pm option').length > 1, null, { timeout: 30000 });
    await p.selectOption('#pm', { label: (await p.locator('#pm option').allInnerTexts()).find((x) => /Andi/.test(x)) });
    await p.fill('#pj', String(jml));
  };

  try {
    await p.goto(base + '?r=' + K);
    await siapCatat();
    cek('P0 SDK asli diarahkan ke proyek uji (bukan produksi)', await p.evaluate(() => firebase.app().options.projectId) === PROJECT);

    // pemanasan: transaksi normal (membuka saluran Write)
    await isi(1111); await p.click('#fp button.btn');
    await tunggu(async () => (await baca('pay')).some((d) => d.jumlah === 1111), 30000, 'pemanasan tersimpan');
    await tunggu(async () => (await ops()) === 0, 30000, 'pemanasan selesai');
    cek('P1 pemanasan: 1 pay + 1 log, aplikasi menyelesaikannya', (await baca('pay')).length === 1 && (await baca('log')).length === 1);

    // transaksi uji: server simpan, konfirmasi dicegat, lalu putus + saluran Write TETAP ditutup
    await isi(2222);
    proxy.arm();
    await p.click('#fp button.btn');
    const sisi = await tunggu(async () => {
      const pay = (await baca('pay')).filter((d) => d.jumlah === 2222), log = await baca('log');
      return pay.length >= 1 && log.length >= 2 ? { pay, log } : null;
    }, 30000, 'server menyimpan transaksi uji');
    cek('B1 server SUDAH menyimpan transaksi uji + log sebelum pemutusan', sisi.pay.length === 1 && sisi.log.length === 2);
    await jeda(500);
    const ditahan = proxy.st.byteDitahan, opsSaatPutus = await ops();
    cek('B2 proxy mencegat konfirmasi tulis (>0 byte ditahan)', ditahan > 0, ditahan + ' byte');
    cek('B3 saat pemutusan browser belum menerima konfirmasi (entri operasi masih ada)', opsSaatPutus === 1, 'entri=' + opsSaatPutus);
    const idUji = sisi.pay.length === 1 ? sisi.pay[0].id.replace(/^p-/, '') : '';
    const idbSebelum = await idb();
    const putus = proxy.putus(true);
    cek('B4 saluran Write diputus (soket aktif) dan ditutup sementara', putus > 0 && proxy.st.blokirTulis, putus + ' soket aktif');
    const terbukti = sisi.pay.length === 1 && ditahan > 0 && opsSaatPutus === 1 && putus > 0;
    if (!terbukti) console.log('URUTAN PEMUTUSAN TIDAK TERBUKTI: hasil berikut tidak boleh dibaca sebagai lulus.');
    cek('D1 sebelum reload: tertunda = batch transaksi (pay+log) dan, TERPISAH, atribusi pelaku', JSON.stringify(idbSebelum.isi) === '["log+pay","logPelaku"]', JSON.stringify(idbSebelum));

    // ---- reload saat mutation masih tertunda dan saluran Write tertutup ----
    const ditolak0 = proxy.st.ditolakBlokir;
    await p.reload();
    await siapCatat();
    await jeda(2000);   // beri SDK waktu mencoba membuka saluran Write (ditolak proxy)
    const komitReload = await p.evaluate(() => window.__komit);
    const payR = (await baca('pay')).filter((d) => d.jumlah === 2222), logR = await baca('log');
    const opsR = await ops(), idbR = await idb(), kartuR = await kartu();
    cek('D2 setelah reload (Write tertutup): server tetap 1 dokumen uji + 2 log; entri operasi aplikasi masih ada', payR.length === 1 && logR.length === 2 && opsR === 1, 'pay=' + payR.length + ' log=' + logR.length + ' entri=' + opsR + ' kartu=' + kartuR);
    cek('D3 setelah reload: kedua mutation tertunda masih ada di IndexedDB, tidak bertambah', JSON.stringify(idbR.isi) === '["log+pay","logPelaku"]', JSON.stringify(idbR));
    console.log('INFO percobaan SDK membuka saluran Write selama diblokir setelah reload: ' + (proxy.st.ditolakBlokir - ditolak0) + ' (hanya pengamatan)');

    // ---- buka saluran Write; SDK Persistence menyelesaikan, aplikasi merekonsiliasi ----
    proxy.blokir(false);
    let selesai = true;
    try { await tunggu(async () => (await ops()) === 0, 60000, 'aplikasi menyelesaikan operasi'); } catch (e) { selesai = false; }
    const payA = (await baca('pay')).filter((d) => d.jumlah === 2222), logA = await baca('log');
    const logUji = logA.filter((d) => d.id === 'l-' + idUji);
    const komitAkhir = await p.evaluate(() => window.__komit);
    cek('D4 setelah Write dibuka: aplikasi menyelesaikan operasi (entri hilang), kartu kosong', selesai && (await kartu()) === '', 'kartu="' + (await kartu()) + '"');
    cek('D5 hasil akhir: tepat 1 dokumen transaksi uji dan log l-<opId> terikat, total log 2',
      /^[0-9a-f]{32}$/.test(idUji) && payA.length === 1 && payA[0].id === 'p-' + idUji && logUji.length === 1 && logUji[0].uid === UID && logA.length === 2,
      'opId=' + idUji + ' pay=' + payA.length + ' logUji=' + logUji.length + ' idLog=' + logA.map((d) => d.id).join(','));
    cek('D6 halaman setelah reload tidak memanggil commit() sama sekali (tidak ada kirim ulang otomatis oleh aplikasi)', komitReload === 0 && komitAkhir === 0, 'saat reload=' + komitReload + ' akhir=' + komitAkhir);
    let atrUji = [];
    try { await tunggu(async () => (atrUji = (await baca('logPelaku')).filter((d) => d.id === 'l-' + idUji)).length === 1, 20000, 'atribusi sampai'); } catch (e) {}
    cek('D5b atribusi: tepat satu, terikat ke log transaksi uji, diterima Rules', atrUji.length === 1 && atrUji[0].uid === UID, JSON.stringify(atrUji));
    let idbA = await idb();
    try { await tunggu(async () => (await idb()).n === 0, 20000, 'mutation IndexedDB habis'); idbA = await idb(); } catch (e) {}
    cek('D7 akhirnya tidak ada mutation tertunda di IndexedDB', idbA.n === 0, JSON.stringify(idbA));
    cek('D8 urutan pemutusan terbukti (simpan di server -> konfirmasi dicegat -> belum ada konfirmasi -> putus)', terbukti);
  } catch (e) {
    cek('TES TIDAK SELESAI', false, String(e && e.message));
    console.log('kartu: ' + (await kartu().catch(() => '?')) + ' | entri=' + (await ops().catch(() => '?')));
  }
  const prod = keluar.filter((u) => PRODUKSI.test(u));
  cek('Z1 tidak ada permintaan ke Firebase/Google produksi (yang keluar diblokir)', prod.length === 0, prod.join(' ') || keluar.length + ' permintaan luar diblokir');
  if (gagal) console.log('--- konsol peramban ---\n' + konsol.slice(-40).join('\n'));

  await br.close(); proxy.tutup(); s.close(); await env.cleanup();
  console.log(gagal ? '\n' + gagal + ' pemeriksaan GAGAL' : '\nSemua pemeriksaan lulus');
  process.exit(gagal ? 1 : 0);
})().catch((e) => { console.error('GAGAL fatal: ' + (e && e.stack || e)); process.exit(1); });
