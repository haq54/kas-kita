'use strict';
/* Uji kesiapan (roadmap bagian 4): aplikasi asli, klik lewat UI, beberapa akun. Lihat KESIAPAN.md.
 * Mode biasa: Firebase SDK asli + Emulator dengan firestore.rules [F]. Mode STUB=1: Firebase tiruan, hanya untuk
 * memeriksa langkah UI di mesin tanpa Emulator (Rules TIDAK ditegakkan; skenario Rules/koneksi dilewati) [S]. */
const fs = require('fs');
const os = require('os');
const path = require('path');
const STUB = process.env.STUB === '1';
const H0 = STUB ? null : require('./harness');
const FE = STUB ? require('../frontend-test/helpers') : null;
const { chromium } = STUB ? FE : H0;

const HOST = 'uHostSiap000000000001', BEN = 'uBendahara0000000000001', ANDI = 'uAndiSiap000000000001';
const TUNGGU = 'uBelumSetuju0000000001', LUAR = 'uOrangLuar00000000001', DEV = 'bjA3cKodmmfTmgh7tjWPdQoLmKb2';

let gagal = 0;
const cek = (nama, ok, info) => { if (!ok) gagal++; console.log((ok ? 'LULUS  ' : 'GAGAL  ') + nama + (info !== undefined && !ok ? '  -> ' + String(info).slice(0, 600) : '')); };
const jeda = (ms) => new Promise((r) => setTimeout(r, ms));
async function tunggu(fn, ket, batasMs) {
  const t0 = Date.now();
  for (;;) {
    let v; try { v = await fn(); } catch (e) { v = false; }
    if (v) return v;
    if (Date.now() - t0 > (batasMs || 20000)) throw new Error('batas waktu: ' + ket);
    await jeda(150);
  }
}

/* ---------- dunia uji: Emulator atau stub ---------- */
async function dunia() {
  const br = await chromium.launch();
  const errs = [];
  if (STUB) {
    const BASE = process.env.BASE_URL || 'http://localhost:8765/';
    let isi = {};
    const halaman = new Map();   // page -> uid
    const ambil = async (p) => { isi = await p.evaluate(() => window.__srvGet()); };
    return {
      br, errs, BASE,
      async seed(s) { Object.assign(isi, s); },
      async baca(p) { for (const pg of halaman.keys()) await ambil(pg); return isi[p]; },
      async kol(p) { for (const pg of halaman.keys()) await ambil(pg); return Object.keys(isi).filter((k) => k.indexOf(p + '/') === 0 && k.slice(p.length + 1).indexOf('/') < 0).map((k) => Object.assign({ id: k.slice(p.length + 1) }, isi[k])); },
      async grup() { for (const pg of halaman.keys()) await ambil(pg); return Object.keys(isi).filter((k) => /^groups\/[^/]+$/.test(k)).map((k) => k.slice(7)); },
      /** Satu "perangkat": buka aplikasi sebagai uid, jalankan fn, lalu tutup. */
      async sesi(uid, q, fn) {
        const ctx = await FE.konteks(br), p = await ctx.newPage();
        p.on('pageerror', (e) => errs.push(uid + ': ' + e));
        await p.addInitScript(({ isi, uid }) => { if (!sessionStorage.getItem('__st')) { sessionStorage.setItem('__st', JSON.stringify(isi)); sessionStorage.setItem('__uid', uid); } }, { isi, uid });
        halaman.set(p, uid);
        try { await p.goto(BASE + (q || '')); await jeda(300); return await fn(p); }
        finally { await jeda(200); await ambil(p); halaman.delete(p); await ctx.close(); }
      },
      async tutup() { await br.close(); },
    };
  }
  const fsUp = H0.hostPort('FIRESTORE_EMULATOR_HOST'), auth = H0.hostPort('FIREBASE_AUTH_EMULATOR_HOST');
  const env = await H0.envAdmin();
  await env.clearFirestore();
  await H0.bersihkanPengguna(auth);
  const { s, base } = await H0.servis();
  const perangkat = new Map();   // uid -> { ctx, proxy }
  const admin = async (fn) => { let h; await env.withSecurityRulesDisabled(async (c) => { h = await fn(c.firestore()); }); return h; };
  const D = {
    br, errs, BASE: base,
    seed: (isi) => admin(async (db) => { for (const p of Object.keys(isi)) await db.doc(p).set(isi[p]); }),
    baca: (p) => admin(async (db) => (await db.doc(p).get()).data()),
    kol: (p) => admin(async (db) => (await db.collection(p).get()).docs.map((d) => Object.assign({ id: d.id }, d.data()))),
    grup: () => admin(async (db) => (await db.collection('groups').get()).docs.map((d) => d.id)),
    async perangkat(uid) {
      if (!perangkat.has(uid)) {
        await H0.buatPengguna(auth, uid, uid + '@mail.test');
        const proxy = await H0.buatProxy(fsUp);
        const { ctx } = await H0.konteks(br, { project: H0.PROJECT, fsPort: proxy.port, authUrl: 'http://' + auth.host + ':' + auth.port, email: uid + '@mail.test', sandi: H0.SANDI });
        perangkat.set(uid, { ctx, proxy });
      }
      return perangkat.get(uid);
    },
    async buka(uid, q) {
      const p = await (await D.perangkat(uid)).ctx.newPage();
      p.on('pageerror', (e) => errs.push(uid + ': ' + e));
      await p.goto(base + (q || ''));
      await jeda(1500);
      return p;
    },
    async sesi(uid, q, fn) { const p = await D.buka(uid, q); try { return await fn(p); } finally { await jeda(500); await p.close(); } },
    async tutup() { await br.close(); perangkat.forEach((x) => x.proxy.tutup()); s.close(); await env.cleanup(); },
  };
  return D;
}

/* ---------- langkah UI ---------- */
const ada = (p, sel) => p.evaluate((s) => !!document.querySelector(s), sel);
async function klik(p, sel) {
  await p.waitForFunction((s) => !!document.querySelector(s), sel, { timeout: 20000 });
  await p.evaluate((s) => document.querySelector(s).click(), sel);
  await jeda(250);
}
const isi = async (p, sel, v) => { await p.waitForSelector(sel, { state: 'attached', timeout: 20000 }); await p.fill(sel, v); };
const teks = (p) => p.locator('#view').innerText();
const tab = async (p, nama) => {
  for (let i = 0; i < 3 && !(await p.locator('#nav >> text=' + nama).isVisible()); i++) await klik(p, '[data-a="sback"]');
  await p.click('#nav >> text=' + nama); await jeda(400);
};
/** Buka Pengaturan lalu ikuti menu, mis. ke(p, 'kelola', 'anggota'). */
async function ke(p, ...menu) {
  await klik(p, '#role');
  for (let i = 0; i < 3 && !(await ada(p, '[data-go="' + menu[0] + '"]')); i++) await klik(p, '[data-a="sback"]');
  for (const m of menu) await klik(p, '#view [data-go="' + m + '"]');
}
/** Rekap CSV yang diunduh dari UI: { nama: { status, dibayar, ditagih, kurang, dimuka } }. */
async function rekap(p) {
  await tab(p, 'Laporan');
  const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 8000 }), klik(p, '[data-a="xc"]')]);
  const baris = fs.readFileSync(await dl.path(), 'utf8').split(/\r?\n/).filter(Boolean).map((b) => (b.match(/"(?:[^"]|"")*"/g) || []).map((x) => x.slice(1, -1)));
  const k = baris[0], o = {};
  baris.slice(1).forEach((b) => { const v = (n) => b[k.indexOf(n)]; o[v('Nama')] = { status: v('Status'), dibayar: +v('Total dibayar'), ditagih: +v('Total ditagih'), kurang: +v('Kurang'), dimuka: +v('Bayar di muka') }; });
  return o;
}
const angka = (r, n) => (r[n] ? [r[n].dibayar, r[n].ditagih, r[n].kurang, r[n].dimuka].join('/') : 'tidak ada');
const urutkan = (o) => JSON.stringify(Object.keys(o).sort().map((k) => [k, o[k]]));
async function ajukan(p, nama, kode) { await isi(p, '#ajn', nama); await isi(p, '#aji', kode); await klik(p, '[data-a="ajuan"]'); }
async function setujui(p, uid, mid) {
  await ke(p, 'kelola', 'tautan');
  const sel = '[data-a="tsetuju"][data-id="' + uid + '"][data-m="' + mid + '"]';
  await klik(p, sel); await klik(p, sel);
}
async function catatBayar(p, nama, jumlah) {
  await tab(p, 'Catat');
  await p.waitForFunction((n) => Array.from(document.querySelectorAll('#pm option')).some((o) => o.textContent.indexOf(n) >= 0), nama, { timeout: 20000 });
  await p.selectOption('#pm', { label: (await p.locator('#pm option').allInnerTexts()).find((x) => x.indexOf(nama) >= 0) });
  await p.fill('#pj', String(jumlah));
  await p.click('#fp button.btn');
}
async function fotoBukti(p) {
  await p.evaluate(async () => {
    const c = document.createElement('canvas'); c.width = 300; c.height = 300;
    const g = c.getContext('2d'); for (let i = 0; i < 400; i++) { g.fillStyle = 'rgb(' + (i * 7 % 255) + ',' + (i * 13 % 255) + ',' + (i * 29 % 255) + ')'; g.fillRect(i % 20 * 15, (i / 20 | 0) * 15, 15, 15); }
    const blob = await new Promise((r) => c.toBlob(r, 'image/png'));
    const dt = new DataTransfer(); dt.items.add(new File([blob], 'bukti.png', { type: 'image/png' }));
    const f = document.querySelector('#kf'); f.files = dt.files; f.dispatchEvent(new Event('change', { bubbles: true }));
  });
}
/** Percobaan langsung lewat SDK dari halaman (melewati UI): 'boleh' atau kode galat Rules. */
const coba = (p, aksi, jalur) => p.evaluate(async ({ aksi, jalur }) => {
  const db = firebase.firestore();
  try {
    if (aksi === 'daftar') await db.collection(jalur).get({ source: 'server' });
    else if (aksi === 'baca') await db.doc(jalur).get({ source: 'server' });
    else await db.doc(jalur).set({ mid: 'x', tgl: '2026-12-01', jumlah: 1, ts: 1 });
    return 'boleh';
  } catch (e) { return e.code; }
}, { aksi, jalur });

async function skenario(D, nama, fn) {
  console.log('\n## ' + nama);
  try { await fn(); } catch (e) { cek(nama + ' TIDAK SELESAI', false, String((e && e.message) || e).split('\n').slice(0, 3).join(' ')); }
}

(async () => {
  const D = await dunia();
  let K = '', R = '';
  const mid = async (nama) => ((await D.kol(R + 'members')).find((m) => m.nama === nama) || {}).id;
  const jumlahDok = async (kol) => (await D.kol(R + kol)).length;

  /* ============ 4.1 room baru ============ */
  await skenario(D, '4.1 Room baru dari awal sampai akhir', async () => {
    await D.sesi(HOST, '', async (p) => {
      await isi(p, '#rn', 'Kelas Uji'); await p.selectOption('#rp', 'bulan'); await p.selectOption('#rta', 'individu'); await p.fill('#rb', '5000');
      await klik(p, '[data-a="br"]');
      K = (await tunggu(async () => { const g = await D.grup(); return g.length === 1 && g; }, 'room dibuat'))[0];
      R = 'groups/' + K + '/';
      await tunggu(async () => (await jumlahDok('members')) === 1 && (await jumlahDok('akun')) === 1, 'data Host');
      cek('S1-S3 room dibuat, pembuat menjadi Host', (await D.baca(R + 'akses/roles'))[HOST] === 'host');
      cek('S4 periode dan nominal tersimpan', (await D.baca(R + 'cfg/main')).base === 5000 && (await D.baca(R + 'cfg/main')).periode === 'bulan');
      await p.waitForSelector('#nav >> text=Catat', { timeout: 20000 });
      await ke(p, 'kelola', 'anggota');
      await isi(p, '#an', 'Andi'); await p.fill('#ai', '101'); await klik(p, '[data-a="aok"]');
      await tunggu(async () => !!(await mid('Andi')), 'Andi tersimpan');
      await isi(p, '#ib', 'Budi, 102\nCici, 103'); await klik(p, '[data-a="ipr"]'); await klik(p, '[data-a="iok"]');
      await tunggu(async () => (await jumlahDok('members')) === 4, 'impor tersimpan');
      cek('S5 tambah satu dan impor dua anggota: tepat 4 anggota', (await jumlahDok('members')) === 4);
      await ke(p, 'kelola', 'bayar');
      await isi(p, '#bd', 'BCA'); await p.fill('#bn', '1234567890'); await klik(p, '[data-a="bsim"]');
      await tunggu(async () => !!(await D.baca(R + 'cfg/bayar')), 'metode pembayaran');
    });
    const q = '?r=' + K;
    await D.sesi(ANDI, q, async (p) => {
      const t = await teks(p);
      cek('S6a belum tertaut: tidak melihat nama anggota', !/Budi|Cici/.test(t), t);
      await ajukan(p, 'Andi', '101');
      await tunggu(async () => !!(await D.baca(R + 'akun/' + ANDI)), 'ajuan Andi');
    });
    await D.sesi(BEN, q, async (p) => { await ajukan(p, 'Budi', '102'); await tunggu(async () => !!(await D.baca(R + 'akun/' + BEN)), 'ajuan Budi'); });
    await D.sesi(HOST, q, async (p) => {
      await setujui(p, ANDI, await mid('Andi'));
      await tunggu(async () => (await D.baca(R + 'akun/' + ANDI)).status === 'terverifikasi', 'Andi disetujui');
      await setujui(p, BEN, await mid('Budi'));
      await tunggu(async () => (await D.baca(R + 'akun/' + BEN)).status === 'terverifikasi', 'Budi disetujui');
      await ke(p, 'kelola', 'pengurus');
      await isi(p, '#pu', BEN); await p.fill('#pn', 'Budi'); await klik(p, '[data-a="pad"]');
      await tunggu(async () => (await D.baca(R + 'akses/roles'))[BEN] === 'bendahara', 'Bendahara diangkat');
      cek('S6 akun tertaut dan Bendahara diangkat', true);
    });
    await D.sesi(BEN, q, async (p) => {
      await catatBayar(p, 'Andi', 5000);
      await tunggu(async () => (await jumlahDok('pay')) === 1, 'pembayaran tersimpan');
      await jeda(1500);
      cek('S8 Bendahara mencatat pembayaran: tepat 1 transaksi', (await jumlahDok('pay')) === 1);
    });
    await D.sesi(ANDI, q, async (p) => {
      await tab(p, 'Anggota');
      await tunggu(async () => /Budi/.test(await teks(p)), 'daftar anggota');
      cek('S7 anggota melihat anggota lain sesuai transparansi room', /Cici/.test(await teks(p)));
      let r = await rekap(p);
      cek('S9 anggota melihat status yang sesuai (Andi lunas, Budi kurang 5.000)', angka(r, 'Andi') === '5000/5000/0/0' && angka(r, 'Budi') === '0/5000/5000/0', angka(r, 'Andi') + ' | ' + angka(r, 'Budi'));
      await tab(p, 'Beranda');
      await klik(p, '[data-a="byb"]'); await klik(p, '[data-a="byn"]'); await klik(p, '[data-a="byn"]');
      await p.check('#bysetuju'); await klik(p, '[data-a="byn"]');
      await fotoBukti(p); await jeda(500);
      await p.fill('#kj', '5000');
      await p.waitForFunction(() => !document.querySelector('#kkirim').disabled, null, { timeout: 10000 });
      await p.click('#kkirim');
      await tunggu(async () => (await jumlahDok('klaim')) === 1, 'klaim terkirim');
      cek('S8b klaim anggota terkirim dan belum dihitung sebagai pembayaran', (await jumlahDok('pay')) === 1);
    });
    await D.sesi(BEN, q, async (p) => {
      await klik(p, '[data-a="klb"]'); await klik(p, '[data-a="kset"]');
      await tunggu(async () => (await jumlahDok('pay')) === 2, 'klaim disetujui');
      await jeda(1500);
      cek('S8c klaim disetujui: tepat 1 pembayaran tambahan, klaim hilang', (await jumlahDok('pay')) === 2 && (await jumlahDok('klaim')) === 0);
    });
    const harap = { Andi: '10000/5000/0/5000', Budi: '0/5000/5000/0', Cici: '0/5000/5000/0' };
    let sebelum;
    await D.sesi(HOST, q, async (p) => {
      const r = sebelum = await rekap(p);
      cek('S10 laporan Host: angka tiap anggota benar', Object.keys(harap).every((n) => angka(r, n) === harap[n]) && Object.keys(r).length === 4, urutkan(r));
      await tab(p, 'Beranda');
      cek('S10b saldo Rp10.000 di Beranda', /Rp10\.000/.test(await teks(p)), await teks(p));
    });
    await D.sesi(HOST, q, async (p) => {
      const r = await rekap(p);
      cek('S11 sesudah aplikasi ditutup dan dibuka: angka sama persis', urutkan(r) === urutkan(sebelum), urutkan(r));
    });
  });

  /* ============ 4.3 banyak akun ============ */
  await skenario(D, '4.3 Peran dan izin', async () => {
    const q = '?r=' + K;
    await D.sesi(TUNGGU, q, async (p) => { await ajukan(p, 'Cici', '103'); await tunggu(async () => !!(await D.baca(R + 'akun/' + TUNGGU)), 'ajuan'); });
    const periksa = async (uid, label, harapCatat, harapHost) => D.sesi(uid, q, async (p) => {
      await p.waitForSelector('#nav >> text=Laporan', { timeout: 20000 });
      const catat = (await p.locator('#nav >> text=Catat').count()) > 0;
      await ke(p, 'akun'); await klik(p, '[data-a="sback"]');
      const atur = await ada(p, '#view [data-go="kelola"]');
      let host = false;
      if (atur) { await klik(p, '#view [data-go="kelola"]'); host = await ada(p, '#view [data-go="pengurus"]'); }
      cek(label + ': menu sesuai peran', catat === harapCatat && atur === harapCatat && host === harapHost, JSON.stringify({ catat, atur, host }));
      if (!STUB && !harapCatat) {
        cek(label + ': Rules menolak menulis pembayaran', (await coba(p, 'tulis', R + 'pay/coba-' + uid)) === 'permission-denied');
        cek(label + ': Rules mengizinkan baca anggota, menolak akun orang lain', (await coba(p, 'daftar', R + 'members')) === 'boleh' && (await coba(p, 'baca', R + 'akun/' + HOST)) === 'permission-denied');
      }
    });
    await periksa(HOST, 'Host', true, true);
    await periksa(BEN, 'Bendahara', true, false);
    await periksa(ANDI, 'Anggota biasa', false, false);
    for (const [uid, label] of [[TUNGGU, 'Belum terverifikasi'], [LUAR, 'Hanya punya kode room']]) {
      await D.sesi(uid, q, async (p) => {
        await jeda(1000);
        const t = await p.locator('body').innerText();
        cek(label + ': tidak ada nama/kode anggota di layar', !/Andi|Cici|101|102|1234567890/.test(t), t);
        if (!STUB) {
          for (const col of ['members', 'pay', 'exp', 'log', 'cfg', 'klaim', 'akun']) cek(label + ': Rules menolak membaca ' + col, (await coba(p, 'daftar', R + col)) === 'permission-denied');
          cek(label + ': Rules menolak menulis pembayaran', (await coba(p, 'tulis', R + 'pay/coba-' + uid)) === 'permission-denied');
        }
      });
    }
    cek('tidak ada pembayaran liar tersimpan', (await jumlahDok('pay')) === 2);
  });

  /* ============ 4.4 perangkat dan koneksi (hanya Emulator) ============ */
  if (!STUB) await skenario(D, '4.4 Dua perangkat dan koneksi putus', async () => {
    const q = '?r=' + K;
    const pHost = await D.buka(HOST, q), pBen = await D.buka(BEN, q);
    try {
      const dibayar = async (nama) => (await rekap(pHost))[nama].dibayar;
      cek('D0 sebelum mulai: Cici belum membayar di kedua sisi', (await dibayar('Cici')) === 0 && (await jumlahDok('pay')) === 2);
      await catatBayar(pBen, 'Cici', 5000);
      await tunggu(async () => (await jumlahDok('pay')) === 3, 'server menerima pembayaran Cici', 40000);
      await tunggu(async () => (await dibayar('Cici')) === 5000, 'Host menerima pembaruan');
      cek('D1 perangkat lain menerima pembayaran tanpa dibuka ulang', true);
      await tunggu(async () => (await pBen.evaluate(() => Object.keys(localStorage).filter((k) => k.indexOf('kk-op:') === 0).length)) === 0, 'operasi pertama selesai', 40000);

      // Budi adalah Bendahara sendiri (tidak boleh mencatat kas atas namanya), jadi memakai Andi.
      const proxy = (await D.perangkat(BEN)).proxy;
      proxy.blokir(true); proxy.putus(true);
      await catatBayar(pBen, 'Andi', 2000);
      await jeda(4000);
      cek('D2 koneksi tulis putus: server belum menerima', (await jumlahDok('pay')) === 3, await jumlahDok('pay'));
      const t = await pBen.locator('body').innerText();
      cek('D3 aplikasi tidak menyatakan berhasil; ada tanda belum terkonfirmasi', /belum|menunggu|memeriksa/i.test(t) && !/Pembayaran tersimpan/.test(t), t);
      proxy.blokir(false);
      await tunggu(async () => (await jumlahDok('pay')) >= 4, 'terkirim setelah tersambung', 60000);
      await jeda(5000);
      const dua = (await D.kol(R + 'pay')).filter((x) => x.jumlah === 2000);
      cek('D4 setelah tersambung: tepat satu kali tersimpan (tidak dobel)', dua.length === 1 && (await jumlahDok('pay')) === 4, dua.length + ' / ' + (await jumlahDok('pay')));
      await tunggu(async () => (await dibayar('Andi')) === 12000, 'Host menerima pembaruan kedua');
      cek('D5 kedua perangkat konsisten (Andi 12.000)', true);
    } finally { await pHost.close(); await pBen.close(); }
  });

  /* ============ 4.2 room lama ============ */
  const kini = new Date();
  const bulanKe = (kini.getUTCFullYear() - 2026) * 12 + kini.getUTCMonth() + 1;          // Jan 2026 = 1
  const mingguKe = Math.floor((kini.getTime() - Date.UTC(2026, 11, 7)) / (7 * 864e5)) + 1;   // Senin 7 Des 2026 = 1
  const tagihBulan = Array.from({ length: bulanKe }, (_, i) => (i + 1 >= 6 ? 12000 : 10000)).reduce((a, b) => a + b, 0);
  const baris = (dibayar, ditagih) => [dibayar, ditagih, Math.max(0, ditagih - dibayar), Math.max(0, dibayar - ditagih)].join('/');
  const roomLama = (kode, cfg, anggota, bayar) => {
    const r = 'groups/' + kode + '/', s = {
      ['groups/' + kode]: { nama: 'Room ' + kode, dibuat: 1 }, [r + 'akses/roles']: { [HOST]: 'host' }, [r + 'cfg/main']: cfg,
      [r + 'akun/' + HOST]: { uid: HOST, status: 'terverifikasi', nim: '', namaAkun: 'Host', email: 'h@mail.test', ts: 1, mid: 'mHost', oleh: HOST },
      [r + 'tautMid/mHost']: { uid: HOST, ts: 1, oleh: HOST },
    };
    Object.keys(anggota).forEach((id) => { s[r + 'members/' + id] = anggota[id]; });
    bayar.forEach((b, i) => { s[r + 'pay/lama' + i] = b; });
    return s;
  };
  const LM = 'LAMAMING', LB = 'LAMABULN';
  const seedMinggu = roomLama(LM, { base: 5000, naik: [], periode: 'minggu' }, {
    mHost: { nama: 'Host Lama', mulai: '2026-12', aktif: true, ts: Date.UTC(2026, 11, 16, 5) },   // format lama: bulan di room mingguan, tanpa nim
    m1: { nama: 'Ani', nim: '7', mulai: '2026-12-07', aktif: true, ts: 1 },
  }, [{ mid: 'm1', tgl: '2026-12-08', jumlah: 40000, ts: 5 }, { mid: 'mHost', tgl: '2026-12-16', jumlah: 5000, ts: 6 }]);
  const seedBulan = roomLama(LB, { base: 10000, naik: [{ dari: '2026-06', nominal: 12000 }] }, {
    mHost: { nama: 'Host Lama', nim: '1', mulai: '2026-01', aktif: true, ts: 1 },
    m1: { nama: 'Dimuka', nim: '2', mulai: '2026-01', aktif: true, ts: 1 },
    m2: { nama: 'Nunggak', nim: '3', mulai: '2026-01', aktif: true, ts: 1 },
  }, [{ mid: 'm1', tgl: '2026-02-01', jumlah: 200000, ts: 5 }, { mid: 'm2', tgl: '2026-03-01', jumlah: 30000, ts: 6 }]);
  const tetapUtuh = async (s) => { for (const p of Object.keys(s)) if (JSON.stringify(Object.entries((await D.baca(p)) || {}).sort()) !== JSON.stringify(Object.entries(s[p]).sort())) return p; return ''; };

  await skenario(D, '4.2 Room lama', async () => {
    await D.seed(Object.assign({}, seedMinggu, seedBulan));
    // minggu berjalan Host lama dimulai Senin 14 Des (= minggu ke-2)
    await D.sesi(HOST, '?r=' + LM, async (p) => {
      const r = await rekap(p);
      cek('L1 mingguan lama: Host berformat bulan dihitung dari Senin minggu dibuatnya', angka(r, 'Host Lama') === baris(5000, 5000 * (mingguKe - 1)), angka(r, 'Host Lama'));
      cek('L2 mingguan lama: bayar di muka anggota tetap', angka(r, 'Ani') === baris(40000, 5000 * mingguKe), angka(r, 'Ani'));
      await catatBayar(p, 'Ani', 1000);
      await tunggu(async () => (await D.kol('groups/' + LM + '/pay')).length === 3, 'bayar di room mingguan lama');
      await jeda(1500);
      cek('L3 pembayaran baru diterima di room mingguan lama', (await D.kol('groups/' + LM + '/pay')).length === 3);
    });
    cek('L4 dokumen lama mingguan tidak berubah', (await tetapUtuh(seedMinggu)) === '', await tetapUtuh(seedMinggu));
    let a0;
    await D.sesi(HOST, '?r=' + LB, async (p) => {
      a0 = await rekap(p);
      cek('L5 bulanan lama (tanpa periode/jenis): angka benar dengan kenaikan nominal', angka(a0, 'Dimuka') === baris(200000, tagihBulan) && angka(a0, 'Nunggak') === baris(30000, tagihBulan), angka(a0, 'Dimuka') + ' | ' + angka(a0, 'Nunggak'));
      await ke(p, 'kelola', 'anggota');
      await isi(p, '#ib', 'Impor Baru, 4'); await klik(p, '[data-a="ipr"]'); await klik(p, '[data-a="iok"]');
      await tunggu(async () => (await D.kol('groups/' + LB + '/members')).length === 4, 'impor room lama');
      await jeda(1000);
      a0 = await rekap(p);
      const bulanIni = bulanKe >= 6 ? 12000 : 10000;
      cek('L6 data impor: ditagih mulai bulan berjalan saja', angka(a0, 'Impor Baru') === baris(0, bulanIni), angka(a0, 'Impor Baru'));
    });
    cek('L7 dokumen lama bulanan tidak berubah', (await tetapUtuh(seedBulan)) === '', await tetapUtuh(seedBulan));

    /* cadangan -> hapus -> pulihkan, oleh Dev, di bawah Rules */
    const semua = async () => {
      const o = {};
      for (const c of ['members', 'pay', 'exp', 'cfg', 'akun', 'tautMid']) o[c] = (await D.kol('groups/' + LB + '/' + c)).map((d) => JSON.stringify(Object.entries(d).filter((e) => !(c === 'tautMid' && e[0] === 'oleh')).sort())).sort();
      return JSON.stringify(o);
    };
    const data0 = await semua();
    await D.sesi(DEV, '?r=' + LM, async (p) => {
      await ke(p, 'semua');
      await klik(p, '[data-a="dvm"][data-id="' + LB + '"]');
      const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 15000 }), klik(p, '[data-a="dvb"][data-id="' + LB + '"]')]);
      const berkas = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'kaskita-')), 'cadangan.json');
      await dl.saveAs(berkas);
      await jeda(1000);
      for (let n = 0; n < 12 && !(await ada(p, '#dk')); n++) {
        if (await ada(p, '.dvp [data-a="dh"][data-id="' + LB + '"]')) await klik(p, '.dvp [data-a="dh"][data-id="' + LB + '"]');
        else await klik(p, '[data-a="dvm"][data-id="' + LB + '"]');
      }
      await p.fill('#dk', LB); await klik(p, '[data-a="dh2"]');
      await tunggu(async () => (await D.kol('groups/' + LB + '/members')).length === 0 && (await D.kol('groups/' + LB + '/pay')).length === 0, 'room terhapus', 30000);
      await jeda(1500);
      await ke(p, 'semua');
      await p.setInputFiles('#dvf', berkas); await jeda(800);
      await klik(p, '[data-a="dvr"]');
      await tunggu(async () => (await semua()) === data0, 'room dipulihkan', 30000);
      cek('L8 cadangan -> hapus -> pulihkan: anggota, pembayaran, pengaturan, dan tautan sama (pencatat tautan menjadi Dev yang memulihkan)', true);
    });
    await D.sesi(HOST, '?r=' + LB, async (p) => {
      const r = await rekap(p);
      cek('L9 angka sesudah dipulihkan sama persis', urutkan(r) === urutkan(a0), urutkan(r));
    });
  });

  cek('Z tidak ada error halaman', !D.errs.length, D.errs.join(' | '));
  await D.tutup();
  console.log(gagal ? '\n' + gagal + ' pemeriksaan GAGAL' : '\nSemua pemeriksaan lulus');
  process.exit(gagal ? 1 : 0);
})().catch((e) => { console.error('GAGAL fatal: ' + ((e && e.stack) || e)); process.exit(1); });
