/* Idempotensi pencatatan: kas masuk, pemasukan lain, pengeluaran, bayar iuran, keluar iuran.
 * Satu klik Simpan = satu opId; ID dokumen data dan log diturunkan dari opId; isi dibekukan; kirim ulang tidak menggandakan.
 * BATAS: memakai Firebase tiruan (stub.js). Peniruan "log hanya-buat" (opsi rl) adalah ASUMSI dari teks Rules; pembuktiannya ada di rules-test (Emulator).
 * Perilaku SDK asli (hasPendingWrites/fromCache, replay Persistence, sinkron antartab) TIDAK dibuktikan di sini. */
const { BASE, cek, selesai, tenang, tungguTeks, chromium, konteks } = require('../helpers');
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
const SEED_IB = Object.assign({}, SEED, { [R + 'cfg/fitur']: { kas: false, iuran: true, ts: 1 }, [R + 'iur/i1']: { nama: 'Toga', per: 50000, ts: 1 } });
const OPID = '0123456789abcdef0123456789abcdef';
/** Entri operasi buatan tangan (sisa dari muat sebelumnya), persis bentuk yang ditulis aplikasi. */
function entri(opId, o) {
  o = o || {}; const uid = o.uid || UID, kode = o.kode || K, jml = o.jumlah || 12345;
  const e = { v: 1, opId, kode, uid, koleksi: 'pay', idData: 'p-' + opId, idLog: 'l-' + opId, idAudit: '', data: { mid: 'm1', tgl: '2026-12-19', jumlah: jml, ts: 111 },
    log: { ts: 111, aksi: 'Catat kas', ket: 'Andi Rp12.345 tgl 2026-12-19', kat: 'keuangan', uid }, audit: null, ringkas: 'Catat kas: Andi Rp12.345 tgl 2026-12-19', dibuat: o.dibuat || Date.now() };
  return { k: 'kk-op:' + (o.kodeKunci || kode) + ':' + (o.uidKunci || uid) + ':' + (o.opIdKunci || opId), v: JSON.stringify(e) };
}
const dataSrv = (opId) => ({ [R + 'pay/p-' + opId]: { mid: 'm1', tgl: '2026-12-19', jumlah: 12345, ts: 111 } });
const logSrv = (opId) => ({ [R + 'log/l-' + opId]: { ts: 111, aksi: 'Catat kas', ket: 'x', kat: 'keuangan', uid: UID } });

async function konteksBaru(br, o) {
  o = o || {};
  const ctx = await konteks(br);
  await ctx.addInitScript(({ seed, uid, opt, ls, blokir, acak }) => {
    if (!sessionStorage.getItem('__st')) { sessionStorage.setItem('__st', JSON.stringify(seed)); sessionStorage.setItem('__uid', uid); if (opt) sessionStorage.setItem('__opt', JSON.stringify(opt)); }
    if (!localStorage.getItem('__lsinit')) { localStorage.setItem('__lsinit', '1'); (ls || []).forEach((x) => localStorage.setItem(x.k, x.v)); }
    if (acak === 'lempar') Object.defineProperty(crypto, 'getRandomValues', { value() { throw new Error('tidak tersedia'); }, configurable: true });
    if (acak === 'hilang') Object.defineProperty(window, 'crypto', { value: undefined, configurable: true });
    if (blokir) {   // 'lempar' = setItem gagal; 'diam' = setItem diam-diam tidak menyimpan; hanya untuk kunci operasi
      const asli = Storage.prototype.setItem;
      Storage.prototype.setItem = function (k, v) { if (String(k).indexOf('kk-op:') === 0) { if (blokir === 'lempar') throw new Error('QuotaExceededError'); return; } return asli.call(this, k, v); };
    }
  }, { seed: o.ib ? SEED_IB : (o.seed || SEED), uid: o.uid || UID, opt: o.opt || null, ls: o.ls || [], blokir: o.blokir || '', acak: o.acak || '' });
  return ctx;
}
async function halamanBaru(ctx, errs) {
  const p = await ctx.newPage(); p.on('pageerror', (e) => errs.push(String(e))); return p;
}
const bukaCatat = async (p) => { await p.goto(BASE + '?r=' + K); await tenang(p); await p.click('#nav >> text=Catat'); await tenang(p); };
const kartu = (p) => p.evaluate(() => Array.from(document.querySelectorAll('.opbox')).map((x) => x.innerText).join('\n'));
const kunciOp = (p) => p.evaluate(() => Object.keys(localStorage).filter((k) => k.indexOf('kk-op:') === 0));
const hitung = (p, pre) => p.evaluate((x) => Object.keys(window.__store).filter((k) => k.indexOf(x) === 0), R + pre);
const hitungSrv = (p, pre) => p.evaluate((x) => Object.keys(window.__srvGet()).filter((k) => k.indexOf(x) === 0), R + pre);
const jmlCommit = (p) => p.evaluate(() => JSON.parse(sessionStorage.getItem('__b') || '[]').length);
const pesan = (p, id) => p.evaluate((i) => (document.querySelector(i) || {}).textContent || '', id);
const catatan = (p) => p.evaluate(() => (document.querySelector('#note') || {}).textContent || '');
async function isiKas(p, j) { await p.selectOption('#pm', { label: (await p.locator('#pm option').allInnerTexts()).find((x) => /Andi/.test(x)) }); await p.fill('#pj', String(j)); }
const klik = async (p, sel) => { await p.click(sel); await tenang(p); };

(async () => {
  const br = await chromium.launch(), errs = [];

  // ---------- A. Satu klik = satu operasi dengan ID turunan opId ----------
  let ctx = await konteksBaru(br, { opt: { rl: true } }), p = await halamanBaru(ctx, errs);
  await bukaCatat(p);
  await isiKas(p, 20000); await klik(p, '#fp button.btn');
  let pay = await hitung(p, 'pay/'), log = await hitung(p, 'log/');
  const idP = (pay[0] || '').split('/').pop(), idL = (log[0] || '').split('/').pop();
  cek('A1 satu klik Simpan kas: tepat 1 dokumen pay dan 1 log', pay.length === 1 && log.length === 1, JSON.stringify({ pay, log }));
  cek('A2 ID dokumen diturunkan dari opId: pay "p-"+32 hex, log "l-"+opId yang sama (bukan ID acak)', /^p-[0-9a-f]{32}$/.test(idP) && idL === 'l-' + idP.slice(2), idP + ' ' + idL);
  const d = await p.evaluate((k) => window.__store[k], pay[0]);
  cek('A3 isi dokumen benar (anggota, tanggal, jumlah, ts)', d && d.mid === 'm1' && d.jumlah === 20000 && /^\d{4}-\d{2}-\d{2}$/.test(d.tgl) && typeof d.ts === 'number', JSON.stringify(d));
  cek('A4 sesudah ack server, konteks operasi dihapus dari localStorage dan kartu tidak tampil', (await kunciOp(p)).length === 0 && (await kartu(p)).trim() === '', JSON.stringify(await kunciOp(p)));
  // dua transaksi SAH yang isinya identik: peringatan lunak, lalu tercatat terpisah dengan opId berbeda
  await isiKas(p, 20000); await klik(p, '#fp button.btn');
  const adaPeringatan = /Sudah ada catatan/.test(await pesan(p, '#pmsg'));
  cek('A5 isi identik memicu peringatan lunak (UX), belum ada operasi baru', adaPeringatan && (await hitung(p, 'pay/')).length === 1, await pesan(p, '#pmsg'));
  await klik(p, '#fp button.btn');
  pay = await hitung(p, 'pay/');
  cek('A6 dua transaksi sah identik tetap bisa dicatat terpisah: 2 dokumen, ID berbeda, 2 log', pay.length === 2 && pay[0] !== pay[1] && (await hitung(p, 'log/')).length === 2, JSON.stringify(pay));
  await ctx.close();

  // ---------- B. Ack hilang: server sudah menerima, respons tidak pernah datang ----------
  ctx = await konteksBaru(br, { opt: { rl: true } }); p = await halamanBaru(ctx, errs);
  await bukaCatat(p);
  await p.evaluate(() => window.__opt({ ackLost: true }));
  await isiKas(p, 30000); await klik(p, '#fp button.btn');
  cek('B1 ack hilang: server sudah punya 1 dokumen dan 1 log; konteks operasi tetap tersimpan; kartu tampil tanpa tombol kirim ulang', (await hitungSrv(p, 'pay/')).length === 1 && (await hitungSrv(p, 'log/')).length === 1 && (await kunciOp(p)).length === 1 && /Menunggu konfirmasi/.test(await kartu(p)) && !/Kirim ulang/.test(await kartu(p)), await kartu(p));
  await p.evaluate(() => window.__opt({ ackLost: false }));
  await p.reload(); await tenang(p); await p.click('#nav >> text=Catat'); await tenang(p);
  cek('B2 muat ulang: aplikasi TIDAK mengirim ulang (hanya 1 commit dari aplikasi); replay ditolak log hanya-buat, data tetap 1; konteks selesai karena server terkonfirmasi', (await jmlCommit(p)) === 1 && (await hitungSrv(p, 'pay/')).length === 1 && (await hitungSrv(p, 'log/')).length === 1 && (await kunciOp(p)).length === 0 && (await kartu(p)).trim() === '', 'commit ' + (await jmlCommit(p)) + ' ' + JSON.stringify(await kunciOp(p)));
  // pengguna mengisi lagi dengan isi yang sama setelah semua itu: operasi BARU yang sah (peringatan lunak saja), bukan kebocoran identitas
  cek('B3 hanya ada 1 transaksi Rp30.000 dari kejadian ack hilang itu', (await p.evaluate((x) => Object.keys(window.__store).filter((k) => k.indexOf(x) === 0 && window.__store[k].jumlah === 30000).length, R + 'pay/')) === 1);
  await ctx.close();

  // ---------- C. Offline lalu online ----------
  ctx = await konteksBaru(br, { opt: { rl: true } }); p = await halamanBaru(ctx, errs);
  await bukaCatat(p);
  await p.evaluate(() => window.__net(false));
  await isiKas(p, 40000); await klik(p, '#fp button.btn');
  cek('C1 offline: tulisan lokal tampil, server belum punya apa pun, konteks tersimpan', (await hitung(p, 'pay/')).length === 1 && (await hitungSrv(p, 'pay/')).length === 0 && (await kunciOp(p)).length === 1);
  await p.reload(); await tenang(p); await p.click('#nav >> text=Catat'); await tenang(p);
  await tungguTeks(p, /Menunggu server/);
  cek('C2 muat ulang saat offline: status "Menunggu server" (tulisan lokal tertunda), tanpa tombol kirim ulang, tidak ada commit baru dari aplikasi', !/Kirim ulang/.test(await kartu(p)) && (await jmlCommit(p)) === 1, await kartu(p));
  await p.evaluate(() => window.__net(true)); await tenang(p);
  await tungguTeks(p, /^(?![\s\S]*Menunggu konfirmasi)[\s\S]*$/).catch(() => {});
  cek('C3 online lagi: antrean Firestore terkirim, server punya tepat 1 dokumen dan 1 log; konteks dihapus; aplikasi tidak mengirim sendiri', (await hitungSrv(p, 'pay/')).length === 1 && (await hitungSrv(p, 'log/')).length === 1 && (await kunciOp(p)).length === 0 && (await jmlCommit(p)) === 1, 'commit ' + (await jmlCommit(p)) + ' ' + JSON.stringify(await kunciOp(p)));
  await ctx.close();

  // ---------- D. Ditolak: kirim ulang manual memakai opId dan isi yang SAMA ----------
  ctx = await konteksBaru(br, { opt: { rl: true } }); p = await halamanBaru(ctx, errs);
  await bukaCatat(p);
  await p.evaluate(() => window.__opt({ tolak: true }));
  await isiKas(p, 50000); await klik(p, '#fp button.btn');
  await tungguTeks(p, /Belum tersimpan di server/);
  const k1 = (await kunciOp(p))[0], asli = JSON.parse(await p.evaluate((k) => localStorage.getItem(k), k1));
  cek('D1 ditolak: isi TIDAK hilang (konteks tersimpan), pesan mengarahkan ke kartu, kartu menawarkan Kirim ulang dan Buang', /kartu/.test(await pesan(p, '#pmsg')) && /Kirim ulang/.test(await kartu(p)) && /Buang/.test(await kartu(p)) && (await hitung(p, 'pay/')).length === 0, await pesan(p, '#pmsg'));
  await p.evaluate(() => window.__opt({ tolak: false }));
  await p.click('[data-a="opkirim"]'); await tenang(p); await tungguTeks(p, /Tersimpan/);
  const srvPay = await hitungSrv(p, 'pay/'), dSrv = await p.evaluate((k) => window.__srvGet()[k], srvPay[0]);
  cek('D2 kirim ulang: tepat 1 dokumen, ID = "p-"+opId yang sama, isi dan ts persis yang dibekukan (bukan isian baru)', srvPay.length === 1 && srvPay[0] === R + 'pay/' + asli.idData && JSON.stringify(dSrv) === JSON.stringify(asli.data), srvPay.join() + ' ' + JSON.stringify(dSrv));
  cek('D3 sesudah sukses: konteks dihapus, kartu hilang, log tunggal', (await kunciOp(p)).length === 0 && (await hitungSrv(p, 'log/')).length === 1);
  await ctx.close();

  // ---------- D4. Diterapkan di server tetapi pemanggil menerima galat: rekonsiliasi mengenalinya sebagai SUDAH TERCATAT ----------
  ctx = await konteksBaru(br, { opt: { rl: true } }); p = await halamanBaru(ctx, errs);
  await bukaCatat(p);
  await p.evaluate(() => window.__opt({ tolakSetelah: true }));
  await isiKas(p, 55000);
  // pesan di #pmsg tampil sebentar lalu dihapus aplikasi (perilaku lama), jadi semua perubahan teksnya direkam
  await p.evaluate(() => { window.__pesan = []; const el = document.querySelector('#pmsg'); new MutationObserver(() => window.__pesan.push(el.textContent)).observe(el, { childList: true, characterData: true, subtree: true }); });
  await p.click('#fp button.btn'); await p.waitForTimeout(1200); await tenang(p);
  const rekam = (await p.evaluate(() => window.__pesan)).join(' > ');
  cek('D4 galat sesudah diterapkan: server punya 1 dokumen dan 1 log; pesan SUKSES (bukan "Gagal"); konteks selesai; tidak ada commit kedua', /Tersimpan/.test(rekam) && !/Gagal/.test(rekam + (await catatan(p))) && (await hitungSrv(p, 'pay/')).length === 1 && (await hitungSrv(p, 'log/')).length === 1 && (await kunciOp(p)).length === 0 && (await jmlCommit(p)) === 1, rekam + ' | ' + (await catatan(p)));
  await ctx.close();

  // ---------- E. Klasifikasi pemulihan dari konteks sisa (tanpa kirim ulang otomatis) ----------
  // E1 sudah dikonfirmasi server
  ctx = await konteksBaru(br, { opt: { rl: true }, seed: Object.assign({}, SEED, dataSrv(OPID), logSrv(OPID)), ls: [entri(OPID)] }); p = await halamanBaru(ctx, errs);
  await bukaCatat(p);
  cek('E1 data ada dan terkonfirmasi di server: konteks selesai (dihapus), tidak ada commit', (await kunciOp(p)).length === 0 && (await jmlCommit(p)) === 0 && (await kartu(p)).trim() === '', await kartu(p));
  await ctx.close();
  // E2 data tidak ada, log ada: pernah tercatat lalu dihapus
  ctx = await konteksBaru(br, { opt: { rl: true }, seed: Object.assign({}, SEED, logSrv(OPID)), ls: [entri(OPID)] }); p = await halamanBaru(ctx, errs);
  await bukaCatat(p); await tungguTeks(p, /[Ss]udah pernah tercatat/);
  cek('E2 data tidak ada tetapi log ada: "pernah tercatat lalu dihapus", TIDAK ada tombol Kirim ulang, hanya Buang; tidak ada commit', !/Kirim ulang/.test(await kartu(p)) && /Buang/.test(await kartu(p)) && (await jmlCommit(p)) === 0, await kartu(p));
  await ctx.close();
  // E3 data dan log tidak ada di server: aman dikirim ulang, tetap MANUAL
  ctx = await konteksBaru(br, { opt: { rl: true }, ls: [entri(OPID)] }); p = await halamanBaru(ctx, errs);
  await bukaCatat(p); await tungguTeks(p, /Belum tersimpan di server/);
  cek('E3 server menyatakan data dan log tidak ada: tombol Kirim ulang tersedia, tetapi tidak ada commit otomatis', /Kirim ulang/.test(await kartu(p)) && (await jmlCommit(p)) === 0 && (await hitungSrv(p, 'pay/')).length === 0, await kartu(p));
  await ctx.close();
  // E4 offline: belum bisa diperiksa; E5 dokumen hanya di cache bukan konfirmasi
  ctx = await konteksBaru(br, { opt: { rl: true, net: false }, ls: [entri(OPID)] }); p = await halamanBaru(ctx, errs);
  await bukaCatat(p); await tungguTeks(p, /Belum bisa diperiksa/);
  cek('E4 offline dan data tidak ditemukan di cache: "belum bisa diperiksa", hanya Periksa lagi, TIDAK ada Kirim ulang', /Periksa lagi/.test(await kartu(p)) && !/Kirim ulang/.test(await kartu(p)) && (await jmlCommit(p)) === 0, await kartu(p));
  await p.evaluate(() => window.__net(true)); await tenang(p); await tungguTeks(p, /Belum tersimpan di server/);
  cek('E4b kembali online: status menjadi aman dikirim ulang (hasil bacaan server), tetap tanpa commit otomatis', /Kirim ulang/.test(await kartu(p)) && (await jmlCommit(p)) === 0, await kartu(p));
  await ctx.close();
  ctx = await konteksBaru(br, { opt: { rl: true, net: false }, seed: Object.assign({}, SEED, dataSrv(OPID), logSrv(OPID)), ls: [entri(OPID)] }); p = await halamanBaru(ctx, errs);
  await bukaCatat(p); await tungguTeks(p, /Belum bisa diperiksa/);
  cek('E5 dokumen ada di cache tanpa tulisan tertunda (offline): BUKAN konfirmasi, konteks dipertahankan', (await kunciOp(p)).length === 1 && /Belum bisa diperiksa/.test(await kartu(p)), await kartu(p));
  await p.evaluate(() => window.__net(true)); await tenang(p);
  cek('E5b setelah ada pembacaan server yang mengonfirmasi, konteks selesai', (await kunciOp(p)).length === 0, JSON.stringify(await kunciOp(p)));
  await ctx.close();

  // ---------- F. Pagar localStorage ----------
  for (const mode of ['lempar', 'diam']) {
    ctx = await konteksBaru(br, { blokir: mode }); p = await halamanBaru(ctx, errs);
    await bukaCatat(p); await isiKas(p, 60000); await klik(p, '#fp button.btn');
    cek('F1' + (mode === 'lempar' ? 'a' : 'b') + ' konteks gagal disimpan (' + mode + '): TIDAK ada commit, tidak ada dokumen, isian dibiarkan, pesan jelas', (await jmlCommit(p)) === 0 && (await hitung(p, 'pay/')).length === 0 && (await p.inputValue('#pj')) !== '' && /TIDAK dikirim/.test(await pesan(p, '#pmsg')), await pesan(p, '#pmsg'));
    await ctx.close();
  }
  const ids = (n) => Array.from({ length: n }, (_, i) => ('%032x'.length && (i + 1).toString(16).padStart(32, '0')));
  ctx = await konteksBaru(br, { ls: ids(20).map((x) => entri(x)) }); p = await halamanBaru(ctx, errs);
  await bukaCatat(p); await isiKas(p, 70000); await klik(p, '#fp button.btn');
  cek('F2 sudah 20 operasi aktif: operasi baru ditolak dengan pesan, tidak ada commit', (await jmlCommit(p)) === 0 && /20 catatan/.test(await pesan(p, '#pmsg')), await pesan(p, '#pmsg'));
  await ctx.close();
  const lain = [entri(OPID, { uid: 'uX', uidKunci: 'uX' }), entri(OPID, { kode: 'K2ROOMBB', kodeKunci: 'K2ROOMBB' })];
  const campur = entri(OPID.replace(/^0/, '1'), { uid: 'uX', uidKunci: UID });   // kunci milik akun ini, isi milik akun lain: tidak boleh dipakai
  ctx = await konteksBaru(br, { ls: lain.concat([campur, { k: 'kk-op:' + K + ':' + UID + ':ffffffffffffffffffffffffffffffff', v: '{rusak' }]) }); p = await halamanBaru(ctx, errs);
  await bukaCatat(p);
  const sisa = await kunciOp(p);
  cek('F3 operasi akun atau room lain tidak terbaca sebagai aktif dan tidak disentuh; isi tidak cocok atau JSON rusak dibuang dengan catatan', !/Menunggu konfirmasi/.test(await kartu(p)) && /2 catatan operasi yang rusak/.test(await kartu(p)) && sisa.length === 2 && sisa.every((k) => /uX|K2ROOMBB/.test(k)), JSON.stringify(sisa) + ' ' + (await kartu(p)));
  await ctx.close();
  // kedaluwarsa: tidak dihapus otomatis, tetap bisa diperiksa, baru boleh dibuang manual
  const tua = entri(OPID, { dibuat: Date.now() - 31 * 24 * 3600 * 1000 });
  ctx = await konteksBaru(br, { opt: { rl: true, net: false }, ls: [tua] }); p = await halamanBaru(ctx, errs);
  await bukaCatat(p); await tungguTeks(p, /Kedaluwarsa/);
  cek('F4 operasi lebih dari 30 hari: tidak dihapus otomatis, ditandai kedaluwarsa, tersedia Periksa lagi dan Buang', (await kunciOp(p)).length === 1 && /Periksa lagi/.test(await kartu(p)) && /Buang/.test(await kartu(p)));
  await p.click('[data-a="opbuang"]'); await tenang(p);
  cek('F4b Buang butuh dua ketukan (ketukan pertama hanya meminta konfirmasi)', (await kunciOp(p)).length === 1 && /Ketuk lagi/.test(await kartu(p)));
  await p.click('[data-a="opbuang"]'); await tenang(p);
  cek('F4c ketukan kedua membuang konteks', (await kunciOp(p)).length === 0);
  await ctx.close();

  // ---------- G. Lima pencatatan memakai ID turunan opId (data + log) ----------
  ctx = await konteksBaru(br, { opt: { rl: true } }); p = await halamanBaru(ctx, errs);
  await bukaCatat(p);
  await isiKas(p, 11000); await klik(p, '#fp button.btn');
  await p.fill('#lk', 'Hadiah lomba'); await p.fill('#lj', '12000'); await klik(p, '#fl button.btn');
  await p.fill('#xk', 'Fotokopi'); await p.fill('#xj', '13000'); await klik(p, '#fx button.btn');
  const exp = await hitung(p, 'exp/'), logs = await hitung(p, 'log/'), pays = await hitung(p, 'pay/');
  const suf = (l) => l.map((x) => x.split('/').pop().replace(/^[a-z]+-/, ''));
  cek('G1 kas masuk, pemasukan lain, dan pengeluaran: ID p-/x-/x- dan log l- dengan opId yang sama, tanpa ID acak', pays.length === 1 && exp.length === 2 && logs.length === 3 && exp.every((x) => /\/x-[0-9a-f]{32}$/.test(x)) && suf(pays.concat(exp)).sort().join() === suf(logs).sort().join(), JSON.stringify({ pays, exp, logs }));
  cek('G2 tiga operasi, tiga opId berbeda', new Set(suf(pays.concat(exp))).size === 3);
  await ctx.close();
  ctx = await konteksBaru(br, { ib: true, opt: { rl: true } }); p = await halamanBaru(ctx, errs);
  await bukaCatat(p);
  await p.selectOption('#qi', 'i1'); await p.selectOption('#qm', { label: (await p.locator('#qm option').allInnerTexts()).find((x) => /Andi/.test(x)) }); await p.fill('#qj', '25000'); await klik(p, '#fq button.btn');
  await p.selectOption('#zi', 'i1'); await p.fill('#zk', 'Cetak toga'); await p.fill('#zj', '9000'); await klik(p, '#fz button.btn');
  const ip = await hitung(p, 'ipay/'), ix = await hitung(p, 'iexp/'), logI = await hitung(p, 'log/');
  cek('G3 bayar iuran dan keluar iuran: ID ip-/ix- dan log l- dengan opId yang sama', ip.length === 1 && ix.length === 1 && logI.length === 2 && /\/ip-[0-9a-f]{32}$/.test(ip[0]) && /\/ix-[0-9a-f]{32}$/.test(ix[0]) && suf(ip.concat(ix)).sort().join() === suf(logI).sort().join(), JSON.stringify({ ip, ix, logI }));
  await ctx.close();

  // ---------- H. Data lama (ID acak) tetap kompatibel ----------
  ctx = await konteksBaru(br, { opt: { rl: true }, seed: Object.assign({}, SEED, { [R + 'pay/autoLama123']: { mid: 'm1', tgl: '2026-12-01', jumlah: 77000, ts: 5 }, [R + 'log/autoLog123']: { ts: 5, aksi: 'Catat kas', ket: 'Andi Rp77.000 tgl 2026-12-01', kat: 'keuangan', uid: 'uBen' } }) }); p = await halamanBaru(ctx, errs);
  await bukaCatat(p);
  cek('H1 dokumen lama ber-ID acak tetap tampil di riwayat', /77\.000/.test(await p.evaluate(() => document.body.innerText)));
  await isiKas(p, 21000); await klik(p, '#fp button.btn');
  cek('H2 operasi baru berdampingan dengan data lama: pay lama utuh, pay baru ber-ID turunan opId', (await hitung(p, 'pay/')).length === 2 && (await hitung(p, 'pay/')).some((x) => /autoLama123$/.test(x)));
  await ctx.close();

  // ---------- I. Multi-tab (server dibagi lewat localStorage; stub, bukan peramban sungguhan) ----------
  const bersama = { rl: true, shared: true };
  ctx = await konteksBaru(br, { opt: bersama, ls: [entri(OPID)] });
  const a = await halamanBaru(ctx, errs), b = await halamanBaru(ctx, errs);
  await bukaCatat(a); await bukaCatat(b);
  await tungguTeks(a, /Kirim ulang/); await tungguTeks(b, /Kirim ulang/);
  cek('I1 dua tab melihat konteks operasi yang sama dan keduanya menawarkan Kirim ulang (status aman)', /Kirim ulang/.test(await kartu(a)) && /Kirim ulang/.test(await kartu(b)));
  await Promise.all([a, b].map((x) => x.evaluate(() => { const t = document.querySelector('[data-a="opkirim"]'); if (t) t.click(); })));   // dua ketukan nyaris serempak, tanpa menunggu tombol hilang
  await tenang(a); await tenang(b);
  await tungguTeks(a, /^(?![\s\S]*Menunggu konfirmasi)[\s\S]*$/).catch(() => {});
  const srvPay2 = Object.keys(await a.evaluate(() => window.__srvGet())).filter((k) => k.indexOf(R + 'pay/') === 0);
  const srvLog2 = Object.keys(await a.evaluate(() => window.__srvGet())).filter((k) => k.indexOf(R + 'log/') === 0);
  cek('I2 kedua tab menekan Kirim ulang hampir bersamaan: tetap tepat 1 transaksi dan 1 log di server', srvPay2.length === 1 && srvLog2.length === 1, JSON.stringify({ srvPay2, srvLog2 }));
  const na = await catatan(a), nb = await catatan(b);
  cek('I3 tab yang kalah tidak menampilkan "Gagal" (rekonsiliasi mengenalinya sebagai sudah tercatat)', !/Gagal/.test(na + nb) && !/Gagal/.test(await pesan(a, '#pmsg') + await pesan(b, '#pmsg')), na + ' | ' + nb);
  await tungguTeks(b, /^(?![\s\S]*Menunggu konfirmasi)[\s\S]*$/).catch(() => {});
  cek('I4 konteks dihapus dan kartu hilang di kedua tab', (await kunciOp(a)).length === 0 && (await kartu(a)).trim() === '' && (await kartu(b)).trim() === '', JSON.stringify(await kunciOp(a)));
  await ctx.close();

  // ---------- J. Pemeriksaan log SELESAI dulu sebelum kirim ulang diputuskan (pembacaan server lambat atau gagal) ----------
  const merekamNote = (pg) => pg.evaluate(() => { window.__note = []; const el = document.querySelector('#note'); new MutationObserver(() => window.__note.push(el.textContent)).observe(el, { childList: true, characterData: true, subtree: true }); });
  ctx = await konteksBaru(br, { opt: { rl: true }, ls: [entri(OPID)] }); p = await halamanBaru(ctx, errs);
  await bukaCatat(p); await tungguTeks(p, /Kirim ulang/);
  await p.evaluate(() => window.__opt({ lambatLog: 1500 })); await merekamNote(p);
  await p.evaluate(() => { const t = document.querySelector('[data-a="opkirim"]'); t.click(); t.click(); });   // satu ketukan, ditambah ketukan ganda yang tidak boleh memulai pemeriksaan kedua
  await p.waitForTimeout(600);
  cek('J1 pembacaan log lambat: selama pembacaan berjalan TIDAK ada commit dan tidak ada keputusan "Belum aman"', (await jmlCommit(p)) === 0 && !/Belum aman/.test((await p.evaluate(() => window.__note)).join()));
  await p.waitForFunction(() => JSON.parse(sessionStorage.getItem('__b') || '[]').length >= 1, null, { timeout: 8000 }).catch(() => {});
  await tenang(p); await p.waitForTimeout(300);
  const nt = (await p.evaluate(() => window.__note)).join(' > ');
  cek('J2 satu ketukan Kirim ulang cukup bila server menyatakan data dan log tidak ada: tepat 1 commit (ketukan ganda tidak menggandakan), 1 dokumen, 1 log, konteks selesai, tanpa "Belum aman"', (await jmlCommit(p)) === 1 && (await hitungSrv(p, 'pay/')).length === 1 && (await hitungSrv(p, 'log/')).length === 1 && (await kunciOp(p)).length === 0 && !/Belum aman/.test(nt), 'commit ' + (await jmlCommit(p)) + ' | ' + nt);
  await ctx.close();
  ctx = await konteksBaru(br, { opt: { rl: true }, ls: [entri(OPID)] }); p = await halamanBaru(ctx, errs);
  await bukaCatat(p); await tungguTeks(p, /Kirim ulang/);
  await p.evaluate(() => window.__opt({ gagalLog: true })); await merekamNote(p);
  await p.click('[data-a="opkirim"]'); await tenang(p); await p.waitForTimeout(400);
  cek('J3 hasil pemeriksaan log belum pasti (pembacaan gagal): TIDAK ada commit, ada pesan "Belum aman", status "belum bisa diperiksa", tombol Kirim ulang hilang, hanya Periksa lagi', (await jmlCommit(p)) === 0 && /Belum aman/.test((await p.evaluate(() => window.__note)).join()) && /Belum bisa diperiksa/.test(await kartu(p)) && !/Kirim ulang/.test(await kartu(p)) && /Periksa lagi/.test(await kartu(p)) && (await hitungSrv(p, 'pay/')).length === 0, await kartu(p));
  await p.evaluate(() => window.__opt({ gagalLog: false }));
  await p.click('[data-a="opcek"]'); await tungguTeks(p, /Kirim ulang/);
  cek('J4 setelah pembacaan pulih, Periksa lagi menghasilkan "aman dikirim ulang" dan masih tanpa commit otomatis', (await jmlCommit(p)) === 0 && /Kirim ulang/.test(await kartu(p)));
  await p.click('[data-a="opkirim"]'); await tenang(p); await p.waitForTimeout(300);
  cek('J5 lalu satu ketukan Kirim ulang mengirim tepat sekali', (await jmlCommit(p)) === 1 && (await hitungSrv(p, 'pay/')).length === 1 && (await kunciOp(p)).length === 0);
  await ctx.close();
  // log ada di server tetapi pembacaannya lambat: tetap "pernah tercatat lalu dihapus", tidak pernah dikirim
  ctx = await konteksBaru(br, { opt: { rl: true, lambatLog: 1200 }, seed: Object.assign({}, SEED, logSrv(OPID)), ls: [entri(OPID)] }); p = await halamanBaru(ctx, errs);
  await bukaCatat(p); await tungguTeks(p, /[Ss]udah pernah tercatat/);
  cek('J6 log ada tetapi dibaca lambat: hasil akhir "pernah tercatat lalu dihapus", tanpa Kirim ulang dan tanpa commit', !/Kirim ulang/.test(await kartu(p)) && (await jmlCommit(p)) === 0, await kartu(p));
  await ctx.close();

  // J7: pemeriksaan log #1 lambat (jawabannya: log TIDAK ada); log lalu muncul di server; pemeriksaan #2 dimulai sebelum #1 selesai.
  ctx = await konteksBaru(br, { opt: { rl: true, lambatLogSeq: [3000, 0] }, ls: [entri(OPID)] }); p = await halamanBaru(ctx, errs);
  // tanpa tenang(): ia menunggu antrean stub, termasuk pembacaan lambat yang justru sedang diuji
  await p.goto(BASE + '?r=' + K); await p.click('#nav >> text=Catat'); await p.waitForSelector('[data-a="opcek"]', { timeout: 8000 });
  await p.waitForFunction(() => window.__getLog >= 1, null, { timeout: 5000 });
  await p.evaluate((l) => window.__srvPut(l, { ts: 111, aksi: 'Catat kas', ket: 'x', kat: 'keuangan', uid: 'uBen' }), R + 'log/l-' + OPID);   // pihak lain menulis log setelah permintaan #1 terkirim
  await p.click('[data-a="opcek"]');
  await p.waitForFunction(() => /[Ss]udah pernah tercatat/.test(document.body.innerText), null, { timeout: 2000 }).catch(() => {});
  const g2 = await p.evaluate(() => window.__getLog), kartu2 = await kartu(p);
  cek('J7 generasi baru tidak reuse log lama: pemeriksaan baru membuat pembacaan baru (2 pembacaan) dan hasilnya (log ada) langsung dipakai, sebelum pembacaan lama selesai', g2 === 2 && /[Ss]udah pernah tercatat/.test(kartu2) && !/Kirim ulang/.test(kartu2), 'pembacaan ' + g2 + ' ' + kartu2);
  await p.waitForTimeout(3300); await tenang(p);
  const kartu3 = await kartu(p), g3 = await p.evaluate(() => window.__getLog);
  cek('J8 jawaban lama ("log tidak ada") tiba terlambat dan DIBUANG: status terbaru tetap "pernah tercatat", tidak ada Kirim ulang, tidak ada pembacaan atau commit tambahan', /[Ss]udah pernah tercatat/.test(kartu3) && !/Kirim ulang/.test(kartu3) && g3 === 2 && (await jmlCommit(p)) === 0, 'pembacaan ' + g3 + ' commit ' + (await jmlCommit(p)) + ' ' + kartu3);
  await ctx.close();

  // ---------- K. opId hanya dari crypto.getRandomValues; tanpa cadangan ----------
  const src = require('fs').readFileSync(__dirname + '/../../app.js', 'utf8'), fn = src.slice(src.indexOf('function acak32()'), src.indexOf('function opAwalKunci()'));
  cek('K1 acak32 tidak memakai Math.random dan memakai crypto.getRandomValues', fn.length > 50 && !/Math\.random/.test(fn) && /crypto\.getRandomValues/.test(fn), fn.slice(0, 200));
  for (const mode of ['lempar', 'hilang']) {
    ctx = await konteksBaru(br, { acak: mode }); p = await halamanBaru(ctx, errs);
    await bukaCatat(p); await isiKas(p, 80000); await klik(p, '#fp button.btn');
    cek('K2' + (mode === 'lempar' ? 'a' : 'b') + ' crypto.getRandomValues ' + (mode === 'lempar' ? 'gagal' : 'tidak ada') + ': pencatatan dibatalkan, tidak ada commit, tidak ada dokumen atau konteks, isian dibiarkan, pesan jelas', (await jmlCommit(p)) === 0 && (await hitung(p, 'pay/')).length === 0 && (await kunciOp(p)).length === 0 && (await p.inputValue('#pj')) !== '' && /angka acak yang aman/.test(await pesan(p, '#pmsg')), await pesan(p, '#pmsg'));
    await ctx.close();
  }

  cek('X1 tanpa galat JavaScript tak tertangani', errs.length === 0, errs.join(' || '));
  await br.close();
  selesai();
})().catch((e) => { cek('X0 skenario terhenti: ' + e.message, false); selesai(); process.exit(1); });
