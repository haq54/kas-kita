'use strict';
/* Skenario inti: server MENERIMA dan MENYIMPAN transaksi, tetapi konfirmasi tulis tidak sampai ke browser.
 * Memakai Firebase SDK asli 10.12.2 + Emulator (Rules produksi) [F]. Lihat RANCANGAN.md.
 * Jika urutan "server simpan -> respons dicegat -> belum ada konfirmasi -> putus" tidak terbukti, tes dinyatakan GAGAL (tidak terbukti). */
const { chromium, PROJECT, SANDI, PRODUKSI, hostPort, servis, buatProxy, konteks, envAdmin, buatPengguna } = require('./harness');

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
  await buatPengguna(auth, UID, UID + '@mail.test');
  const baca = async (kol) => {   // withSecurityRulesDisabled tidak meneruskan nilai balik; tampung di luar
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
  const isi = async (jml) => {
    await p.waitForFunction(() => document.querySelectorAll('#pm option').length > 1, null, { timeout: 30000 });
    await p.selectOption('#pm', { label: (await p.locator('#pm option').allInnerTexts()).find((x) => /Andi/.test(x)) });
    await p.fill('#pj', String(jml));
  };

  try {
    await p.goto(base + '?r=' + K);
    await p.waitForSelector('#nav >> text=Catat', { timeout: 30000 });
    await p.click('#nav >> text=Catat');
    cek('P0 SDK asli diarahkan ke proyek uji (bukan produksi)', await p.evaluate(() => firebase.app().options.projectId) === PROJECT);

    // ---- pemanasan: transaksi normal, membuka saluran Write dan membuktikan jalur normal di emulator + Rules ----
    await isi(1111); await p.click('#fp button.btn');
    await tunggu(async () => (await baca('pay')).some((d) => d.jumlah === 1111), 30000, 'pemanasan tersimpan di server');
    await tunggu(async () => (await ops()) === 0, 30000, 'pemanasan selesai (entri operasi hilang)');
    cek('P1 pemanasan: transaksi normal tersimpan (1 pay + 1 log) dan aplikasi menyelesaikannya', (await baca('pay')).length === 1 && (await baca('log')).length === 1);

    // ---- skenario inti ----
    const komit0 = await p.evaluate(() => window.__komit);
    await isi(2222);
    proxy.arm();
    await p.click('#fp button.btn');

    const sisi = await tunggu(async () => {
      const pay = (await baca('pay')).filter((d) => d.jumlah === 2222), log = await baca('log');
      return pay.length >= 1 && log.length >= 2 ? { pay, log } : null;
    }, 30000, 'server menyimpan transaksi uji');
    cek('B1 server SUDAH menyimpan transaksi uji + log (dibaca admin) sebelum pemutusan', sisi.pay.length === 1 && sisi.log.length === 2);
    await jeda(500);   // beri waktu konfirmasi server tiba di proxy
    const ditahan = proxy.st.byteDitahan, opsSaatPutus = await ops(), kartuSaatPutus = await kartu();
    cek('B2 proxy mencegat konfirmasi tulis dari server (>0 byte ditahan di saluran Write)', ditahan > 0, ditahan + ' byte');
    cek('B3 saat pemutusan browser belum menerima konfirmasi (entri operasi masih ada)', opsSaatPutus === 1, 'entri=' + opsSaatPutus + ' kartu=' + kartuSaatPutus);
    const putus = proxy.putus();
    cek('B4 saluran Write benar-benar diputus (hanya soket Write yang masih aktif dihitung)', putus > 0, putus + ' soket aktif');
    const terbukti = sisi.pay.length === 1 && ditahan > 0 && opsSaatPutus === 1 && putus > 0;
    if (!terbukti) console.log('URUTAN PEMUTUSAN TIDAK TERBUKTI: hasil berikut tidak boleh dibaca sebagai lulus.');

    // ---- rekonsiliasi ----
    let selesai = true;
    try { await tunggu(async () => (await ops()) === 0, 40000, 'aplikasi menyelesaikan operasi'); } catch (e) { selesai = false; }
    const payAkhir = (await baca('pay')).filter((d) => d.jumlah === 2222), logAkhir = await baca('log');
    const komit = (await p.evaluate(() => window.__komit)) - komit0;
    cek('C1 tepat 1 dokumen transaksi uji di server', payAkhir.length === 1, String(payAkhir.length));
    const idUji = payAkhir.length === 1 ? payAkhir[0].id.replace(/^p-/, '') : '';
    const logUji = logAkhir.filter((d) => d.id === 'l-' + idUji);
    cek('C2 tepat 1 log untuk transaksi uji, terikat opId/ID dokumen (l-<opId> dari p-<opId>), dan isinya milik transaksi itu',
      /^[0-9a-f]{32}$/.test(idUji) && /^p-[0-9a-f]{32}$/.test(payAkhir[0].id) && logUji.length === 1 && logUji[0].uid === UID && /2\.222/.test(logUji[0].ket || '') && logAkhir.length === 2,
      'opId=' + idUji + ' logUji=' + logUji.length + ' idLog=' + logAkhir.map((d) => d.id).join(','));
    cek('C3 aplikasi memanggil commit() tepat sekali untuk transaksi uji (tidak ada batch kedua)', komit === 1, String(komit));
    cek('C4 aplikasi merekonsiliasi: entri operasi selesai tanpa kartu gagal/tertunda', selesai && (await kartu()) === '', 'kartu="' + (await kartu()) + '"');
    cek('C5 urutan pemutusan terbukti (simpan di server -> konfirmasi dicegat -> belum ada konfirmasi -> putus)', terbukti);
    cek('C6 POST baru di saluran Write teramati setelah pemutusan (>= 1); server tetap 1 dokumen + 1 log. Bukan bukti replay mutation', proxy.st.tulisSetelahPutus >= 1 && payAkhir.length === 1 && logUji.length === 1,
      'POST baru teramati=' + proxy.st.tulisSetelahPutus);
    console.log('POST baru teramati di saluran Write setelah pemutusan: ' + proxy.st.tulisSetelahPutus + ' (batas bukti: bisa hanya handshake pembukaan ulang stream; isi mutation tidak diperiksa, jadi replay tidak diklaim)');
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
