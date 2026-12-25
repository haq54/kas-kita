/* Strategi pembaruan sw.js: pemasangan atomik, cache per versi, tanpa pembaruan paksa.
 * Memakai server sendiri yang menyajikan "situs" dari memori, sehingga versi situs bisa diganti di tengah tes, dan berkas tertentu bisa digagalkan.
 * Setiap skenario memakai konteks Chromium baru (service worker tidak bocor antarskenario). Berkas aplikasi yang diuji = berkas repo ini.
 * Penanda rilis: <meta name="rilis"> di index.html dan window.__rilis di app.js diberi label versi uji; campuran versi = dua penanda berbeda. */
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium, cek: cekAsli, selesai, konteks } = require('../helpers');
let terakhir = '';   // nama pemeriksaan terakhir yang dijalankan: dicetak bila tes terhenti, agar X0 tidak anonim
const cek = (nama, ok, info) => { terakhir = String(nama).slice(0, 70); return cekAsli(nama, ok, info); };
const M = require('../static/muat');

const TIPE = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png' };
function bangunSitus(label, swSumber, swEtiket) { // swEtiket: bila diberi, sw.js memakai nama cache itu (sw.js sama persis antarrilis)
  const f = new Map();
  M.shell().forEach((n) => {
    const nama = n === './' ? 'index.html' : n;
    let isi = fs.readFileSync(path.join(M.ROOT, nama));
    if (nama === 'index.html') isi = Buffer.from(isi.toString('utf8').replace('</head>', '<meta name="rilis" content="' + label + '"></head>'));
    if (nama === 'app.js') isi = Buffer.from(isi.toString('utf8') + "\n;window.__rilis='" + label + "';\n");
    f.set('/' + nama, isi);
  });
  f.set('/', f.get('/index.html'));
  f.set('/sw.js', Buffer.from(swSumber.replace(/var V='[^']+'/, "var V='kaskita-uji-" + (swEtiket || label) + "'")));
  return f;
}
const swBaru = M.baca('sw.js'), swLama = fs.readFileSync(path.join(__dirname, '..', 'fixtures', 'sw-lama-v95.js'), 'utf8');

async function mulaiServer() {
  const st = { situs: null, gagal: new Set(), lambat: new Map() };
  st.server = http.createServer((req, res) => {
    const p = decodeURIComponent(req.url.split('?')[0]);
    const b = st.situs && st.situs.get(p);
    const kirim = () => {
      if (st.gagal.has(p)) { res.writeHead(500); return res.end('gagal'); }
      if (!b) { res.writeHead(404); return res.end(); }
      res.writeHead(200, { 'Content-Type': TIPE[path.extname(p)] || 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(b);
    };
    const d = st.lambat.get(p); if (d) setTimeout(kirim, d); else kirim();
  });
  await new Promise((r) => st.server.listen(0, '127.0.0.1', r));
  st.base = 'http://127.0.0.1:' + st.server.address().port + '/';
  return st;
}

const siap = (p) => p.evaluate(() => navigator.serviceWorker.ready.then(() => navigator.serviceWorker.controller || new Promise((r) => navigator.serviceWorker.addEventListener('controllerchange', () => r()))).then(() => true));
const cacheInfo = (p) => p.evaluate(async () => { const o = {}; for (const n of await caches.keys()) { const c = await caches.open(n); o[n] = { n: (await c.keys()).length, lengkap: !!(await c.match('__lengkap')) }; } return o; });
const rilis = (p) => p.evaluate(() => ({ meta: (document.querySelector('meta[name=rilis]') || {}).content, js: window.__rilis }));
const adaMenunggu = (p) => p.evaluate(() => navigator.serviceWorker.getRegistration().then((r) => !!(r && r.waiting)));
const cekUpdate = (p) => p.evaluate(() => navigator.serviceWorker.getRegistration().then((r) => r.update()).then(() => true, () => true));
const tunggu = (ms) => new Promise((r) => setTimeout(r, ms));
/** Tunggu sampai versi baru terpasang dan menunggu (batas 15 dtk). Polling manual: waitForFunction dengan predikat berupa Promise menganggap Promise itu benar seketika. */
async function tungguMenunggu(p) { for (let i = 0; i < 600; i++) { if (await adaMenunggu(p)) return true; await tunggu(25); } throw new Error('versi baru tidak pernah menunggu dalam 15 dtk'); }
/** Hapus entri cache yang URL-nya cocok regex (penanda __lengkap dibiarkan): meniru cache yang rusak sebagian setelah pemasangan sukses. */
const hapusEntri = (p, nama, re) => p.evaluate(async ([n, src]) => { const ch = await caches.open(n); let j = 0; for (const k of await ch.keys()) { if (new RegExp(src).test(k.url) && await ch.delete(k)) j++; } return j; }, [nama, re.source]);
/** Tunggu sampai halaman utuh berlabel tertentu (meta dan app.js sama). Navigasi yang sedang berjalan membuat evaluate gagal sesaat: dicoba lagi. */
async function tungguRilis(p, label, ms) { const t = Date.now(); let r = null; while (Date.now() - t < (ms || 15000)) { try { r = await rilis(p); if (r.meta === label && r.js === label) return r; } catch (e) { /* sedang pindah halaman */ } await tunggu(100); } return r; }
/** Rekam keadaan tiap muat halaman: campuran versi = meta dan app.js punya label berbeda. */
function rekam(p) { const o = { muat: 0, snap: [] }; p.on('load', () => { o.muat++; rilis(p).then((r) => o.snap.push(r), () => {}); }); return o; }
const campuran = (o) => o.snap.filter((r) => r && r.meta && r.js && r.meta !== r.js);
/* ---- X0: keterlacakan dan penjagaan probe (G1a, G6b) ----
 * Probe mengambil app.js yang sengaja dihapus dari cache. SW menanganinya dengan memulihkan diri lalu client.navigate(): halaman berpindah
 * hampir bersamaan dengan fetch yang ditolak, sehingga nilai balik evaluate dapat hilang bersama konteksnya (HIPOTESIS dari sw.js; flake belum
 * berhasil direproduksi). Aturan: TIDAK ada retry atau pengulangan probe (setelah pemulihan app.js sudah ada lagi di cache, probe kedua akan
 * mengukur keadaan lain). Hasil dikirim lewat binding yang bertahan antarnavigasi; bila tetap tak teramati, tes GAGAL eksplisit (GalatInfra). */
class GalatInfra extends Error {}
let jejakAktif = null;
function jejak(p, nama) {   // mulai merekam SEBELUM probe; nama = skenario pemilik jejak
  const j = { nama, t0: Date.now(), ev: [] };
  p.on('framenavigated', (f) => { if (f === p.mainFrame()) j.ev.push({ t: Date.now(), e: 'nav' }); });
  p.on('load', () => j.ev.push({ t: Date.now(), e: 'load' }));
  jejakAktif = j; return j;
}
const ringkas = (j) => 'skenario ' + j.nama + ' [' + j.ev.map((x) => x.e + '@' + (x.t - j.t0) + 'ms').join(' ') + '] total ' + (Date.now() - j.t0) + ' ms';
const TENANG_MS = 800, TENANG_BATAS_MS = 10000;
/** Tunggu sampai TENANG_MS tanpa navigasi/load dan tanpa SW yang sedang memasang. Batas keras TENANG_BATAS_MS: lewat batas = GalatInfra (tidak pernah dilewati). */
async function tungguTenang(p, j, nama) {
  const mulai = Date.now(); let sw = 'belum dicek';
  while (Date.now() - mulai < TENANG_BATAS_MS) {
    const akhir = j.ev.length ? j.ev[j.ev.length - 1].t : j.t0, n = j.ev.length;
    if (Date.now() - akhir >= TENANG_MS) {
      try {
        const r = await p.evaluate(() => navigator.serviceWorker.getRegistration().then((g) => ({ memasang: !!(g && g.installing) })));
        sw = JSON.stringify(r);
        if (!r.memasang && j.ev.length === n) return;   // tidak ada navigasi baru selama pengecekan
      } catch (e) { sw = 'evaluate gagal: ' + e.message; }   // navigasi saat pengecekan: ulangi putaran (bukan dilewati)
    }
    await tunggu(50);
  }
  throw new GalatInfra(nama + ': halaman tidak tenang dalam ' + TENANG_BATAS_MS + ' ms (syarat: ' + TENANG_MS + ' ms tanpa navigasi/load dan tanpa SW memasang); SW=' + sw + '; jejak=' + ringkas(j));
}
async function pasangProbe(p) { const o = { hasil: null, hancur: false }; await p.exposeFunction('__laporProbe', (v) => { o.hasil = v; }); return o; }
/** Satu kali probe fetch app.js?v=139. Mengembalikan 'galat' | 'ISI-V2-DARI-JARINGAN' | 'isi-lain'. */
async function probeApp(p, j, o, nama) {
  o.hasil = null; o.hancur = false;
  try {
    const v = await p.evaluate(() => fetch('app.js?v=139').then((x) => x.text()).then((t) => (/__rilis='v2'/.test(t) ? 'ISI-V2-DARI-JARINGAN' : 'isi-lain'), () => 'galat').then((v) => { try { window.__laporProbe(v).catch(() => {}); } catch (e) { /* binding tidak ada */ } return v; }));
    if (o.hasil === null) o.hasil = v;
  } catch (e) {
    if (!/Execution context was destroyed/.test(String(e.message))) throw e;
    o.hancur = true;
    for (let i = 0; i < 40 && o.hasil === null; i++) await tunggu(25);   // jendela terbatas 1 dtk bagi binding yang masih dalam perjalanan
  }
  if (o.hasil === null) throw new GalatInfra(nama + ': hasil probe TIDAK teramati: konteks halaman hancur oleh navigasi sebelum hasil terkirim (bukan kegagalan assertion produk); jejak=' + ringkas(j));
  return o.hasil;
}
async function halaman(ctx, base, errs) {
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errs.push(String(e)));
  await p.goto(base); await siap(p);
  await p.evaluate(() => { window.__cc = 0; navigator.serviceWorker.addEventListener('controllerchange', () => { window.__cc++; }); });
  return p;
}

(async () => {
  const st = await mulaiServer(), br = await chromium.launch(), errs = [];
  const baru = async () => konteks(br);

  // ---- A. Pemasangan pertama, lengkap, dan tetap tampil saat offline (mode pesawat) ----
  st.situs = bangunSitus('v1', swBaru); st.gagal.clear();
  let ctx = await baru(), p = await halaman(ctx, st.base, errs);
  let ci = await cacheInfo(p), k = Object.keys(ci);
  cek('A1 pemasangan pertama: satu cache versi, bertanda lengkap, berisi seluruh SHELL', k.length === 1 && k[0] === 'kaskita-uji-v1' && ci[k[0]].lengkap && ci[k[0]].n >= M.shell().length + 1, JSON.stringify(ci));
  await ctx.setOffline(true); await p.reload();
  const off = await p.evaluate(() => ({ ada: !!document.querySelector('#view') || document.body.innerText.length > 20, tinggi: document.body.getBoundingClientRect().height }));
  cek('A2 offline (mode pesawat): layar tetap tampil dari cache dan skrip jalan', off.ada && off.tinggi > 100 && (await rilis(p)).js === 'v1', JSON.stringify(off));
  await ctx.setOffline(false); await ctx.close();

  // ---- B. Versi baru: terpasang, MENUNGGU, banner muncul, tidak ada pergantian paksa, tidak ada campuran ----
  st.situs = bangunSitus('v1', swBaru); st.gagal.clear();
  ctx = await baru(); p = await halaman(ctx, st.base, errs);
  st.situs = bangunSitus('v2', swBaru);
  await cekUpdate(p); await tungguMenunggu(p);
  ci = await cacheInfo(p);
  cek('B1 versi baru terpasang lengkap di cache sendiri; cache versi lama utuh', ci['kaskita-uji-v2'] && ci['kaskita-uji-v2'].lengkap && ci['kaskita-uji-v1'] && ci['kaskita-uji-v1'].lengkap, JSON.stringify(ci));
  await p.waitForFunction(() => !document.querySelector('#upd').hidden, null, { timeout: 5000 });
  cek('B2 banner "Versi baru siap" muncul saat ada versi yang menunggu', await p.evaluate(() => !document.querySelector('#upd').hidden));
  await tunggu(500); // jendela singkat untuk membuktikan TIDAK ada pergantian otomatis (satu-satunya jeda waktu di skenario ini)
  cek('B3 tidak ada pembaruan paksa: tak ada controllerchange, versi baru masih menunggu', (await p.evaluate(() => window.__cc)) === 0 && await adaMenunggu(p));
  await p.reload(); await siap(p);
  let r = await rilis(p);
  cek('B4 muat ulang biasa TIDAK mengaktifkan versi baru, dan halaman utuh satu versi (index.html dan app.js sama-sama v1, walau server kini menyajikan v2)', r.meta === 'v1' && r.js === 'v1', JSON.stringify(r));
  cek('B5 versi baru masih menunggu setelah muat ulang biasa', await adaMenunggu(p));

  // ---- C. Banner ditekan: aktif sekarang, muat ulang tepat satu kali, cache lama dibersihkan ----
  await p.evaluate(() => caches.open('aplikasi-lain-v1').then((c) => c.put('/x', new Response('milik aplikasi lain')))); // cache aplikasi lain pada origin yang sama
  let jmlLoad = 0; p.on('load', () => { jmlLoad++; });
  await p.waitForFunction(() => !document.querySelector('#upd').hidden, null, { timeout: 5000 });
  await Promise.all([p.waitForEvent('load'), p.click('#updBtn')]);
  await siap(p); await p.waitForFunction(() => !!window.__rilis);
  r = await rilis(p); ci = await cacheInfo(p);
  cek('C1 tombol banner mengaktifkan versi baru: halaman v2 utuh (meta dan app.js sama-sama v2)', r.meta === 'v2' && r.js === 'v2', JSON.stringify(r));
  cek('C2 muat ulang terjadi tepat satu kali (tidak berputar)', jmlLoad === 1, 'load ' + jmlLoad);
  cek('C3 setelah aktif, cache kaskita- versi lama dibersihkan dan cache versi baru lengkap', Object.keys(ci).filter((n) => n.indexOf('kaskita-') === 0).join() === 'kaskita-uji-v2' && ci['kaskita-uji-v2'].lengkap, JSON.stringify(ci));
  cek('C4 cache milik aplikasi lain di origin yang sama (tanpa awalan kaskita-) tidak ikut terhapus', !!ci['aplikasi-lain-v1'] && ci['aplikasi-lain-v1'].n === 1, JSON.stringify(ci));
  await ctx.close();

  // ---- D. Tanpa menekan banner: aktif sendiri setelah semua tab versi lama ditutup ----
  st.situs = bangunSitus('v1', swBaru); st.gagal.clear();
  ctx = await baru(); p = await halaman(ctx, st.base, errs);
  st.situs = bangunSitus('v2', swBaru);
  await cekUpdate(p); await tungguMenunggu(p);
  const p2 = await ctx.newPage(); await p2.goto(st.base); // tab kedua versi lama
  cek('D1 dengan dua tab terbuka versi baru tetap menunggu', await adaMenunggu(p2) && (await rilis(p2)).js === 'v1');
  await p.close();
  cek('D2 menutup satu dari dua tab tidak mengaktifkan versi baru (tab lama masih ada)', await adaMenunggu(p2) && (await rilis(p2)).js === 'v1');
  await p2.close();
  let hasilD = null;
  for (let i = 0; i < 25 && !hasilD; i++) {
    const p3 = await ctx.newPage(); await p3.goto(st.base);
    const rr = await rilis(p3);
    if (rr.js === 'v2' && rr.meta === 'v2') hasilD = { rr, ci: await cacheInfo(p3) };
    await p3.close(); if (!hasilD) await tunggu(200);
  }
  cek('D3 setelah semua tab lama ditutup, tab baru langsung memakai versi baru utuh (v2) dan cache lama sudah dibersihkan', !!hasilD && hasilD.rr.meta === 'v2' && Object.keys(hasilD.ci).join() === 'kaskita-uji-v2', JSON.stringify(hasilD));
  await ctx.close();

  // ---- E. Pemasangan versi baru GAGAL sebagian: versi lama dan cache lamanya aman ----
  st.situs = bangunSitus('v1', swBaru); st.gagal.clear();
  ctx = await baru(); p = await halaman(ctx, st.base, errs);
  const sebelum = await cacheInfo(p);
  st.situs = bangunSitus('v2', swBaru); st.gagal.add('/kode.js');
  const akhir = await p.evaluate(() => new Promise((res) => {
    navigator.serviceWorker.getRegistration().then((reg) => {
      reg.addEventListener('updatefound', () => { const w = reg.installing; w.addEventListener('statechange', () => { if (w.state === 'redundant' || w.state === 'installed') res(w.state); }); });
      reg.update().catch(() => {});
    });
  }));
  ci = await cacheInfo(p);
  cek('E1 satu berkas gagal diunduh: pemasangan versi baru dibatalkan (redundant)', akhir === 'redundant', akhir);
  cek('E2 cache versi baru yang setengah jadi dihapus; cache versi lama persis seperti sebelumnya', Object.keys(ci).join() === 'kaskita-uji-v1' && JSON.stringify(ci) === JSON.stringify(sebelum), JSON.stringify(ci));
  cek('E3 tidak ada versi yang menunggu, tidak ada banner, tidak ada pergantian', !(await adaMenunggu(p)) && await p.evaluate(() => document.querySelector('#upd').hidden && window.__cc === 0));
  await ctx.setOffline(true); await p.reload();
  r = await rilis(p);
  cek('E4 aplikasi versi lama tetap berjalan penuh (offline) setelah pemasangan gagal', r.meta === 'v1' && r.js === 'v1', JSON.stringify(r));
  await ctx.setOffline(false);
  st.gagal.clear(); await cekUpdate(p); await tungguMenunggu(p);
  ci = await cacheInfo(p);
  cek('E5 setelah masalah server pulih, pemasangan berikutnya berhasil (tidak ada sisa yang meracuni)', ci['kaskita-uji-v2'] && ci['kaskita-uji-v2'].lengkap && ci['kaskita-uji-v1'].lengkap, JSON.stringify(ci));
  await ctx.close();

  // ---- F. Peralihan dari service worker lama (strategi stale-while-revalidate, rilis v95) ke yang baru ----
  st.situs = bangunSitus('lama', swLama); st.gagal.clear();
  ctx = await baru(); p = await halaman(ctx, st.base, errs);
  cek('F1 awal: service worker lama terpasang dan mengendalikan halaman', (await rilis(p)).js === 'lama' && Object.keys(await cacheInfo(p)).join() === 'kaskita-uji-lama');
  st.situs = bangunSitus('baru', swBaru);
  await cekUpdate(p); await tungguMenunggu(p);
  ci = await cacheInfo(p);
  cek('F2 versi baru terpasang atomik dan MENUNGGU (tidak mengambil alih tab yang sedang berjalan); cache lama utuh', ci['kaskita-uji-baru'] && ci['kaskita-uji-baru'].lengkap && !!ci['kaskita-uji-lama'] && (await p.evaluate(() => window.__cc)) === 0, JSON.stringify(ci));
  await p.close();
  let hasilF = null;
  for (let i = 0; i < 25 && !hasilF; i++) {
    const p3 = await ctx.newPage(); await p3.goto(st.base);
    const rr = await rilis(p3);
    if (rr.js === 'baru' && rr.meta === 'baru') hasilF = { rr, ci: await cacheInfo(p3) };
    await p3.close(); if (!hasilF) await tunggu(200);
  }
  cek('F3 setelah tab lama ditutup, versi baru aktif utuh dan cache lama (tanpa penanda lengkap) dibersihkan', !!hasilF && hasilF.rr.meta === 'baru' && Object.keys(hasilF.ci).join() === 'kaskita-uji-baru', JSON.stringify(hasilF));
  await ctx.close();

  // ---- G. Cache sudah lengkap (penanda ada) lalu berkas kritis hilang, sementara server sudah menyajikan rilis baru ----
  const adaCache = (p, n) => p.evaluate((x) => caches.keys().then((k) => k.indexOf(x) >= 0), n);
  const gambar6 = /batch(%20| )1\)(%20| )gambar(%20| )6\.png/;
  // G1: app.js hilang. Tidak boleh ada campuran versi (index.html lama + app.js baru); pulih sendiri tanpa app.js.
  st.situs = bangunSitus('v1', swBaru); st.gagal.clear(); st.lambat.clear();
  ctx = await baru(); p = await halaman(ctx, st.base, errs);
  const rk = rekam(p), j1 = jejak(p, 'G1'), o1 = await pasangProbe(p);
  const dihapus = await hapusEntri(p, 'kaskita-uji-v1', /app\.js/);
  await tungguTenang(p, j1, 'G1a');
  st.situs = bangunSitus('v2', swBaru);
  const probe = await probeApp(p, j1, o1, 'G1a');
  cek('G1a berkas kritis yang hilang dari cache TIDAK diambil dari jaringan (tidak ada isi v2 yang bocor ke halaman v1)', dihapus === 1 && probe === 'galat', 'dihapus ' + dihapus + ', probe ' + probe + (o1.hancur ? ' (konteks hancur oleh navigasi pemulihan; hasil via binding)' : ''));
  r = await tungguRilis(p, 'v2');
  cek('G1b online: pulih sendiri tanpa app.js; halaman berakhir utuh v2 (meta dan app.js sama-sama v2)', !!r && r.meta === 'v2' && r.js === 'v2', JSON.stringify(r));
  await tunggu(1500);
  cek('G1c tidak pernah ada campuran versi pada muat halaman mana pun, dan tidak ada putaran muat ulang', campuran(rk).length === 0 && rk.muat <= 3, 'muat ' + rk.muat + ' ' + JSON.stringify(rk.snap));
  let kunci = null; for (let i = 0; i < 60; i++) { try { ci = await cacheInfo(p); if (ci['kaskita-uji-v2'] && ci['kaskita-uji-v2'].lengkap && !ci['kaskita-uji-v1']) { kunci = ci; break; } } catch (e) { /* pindah halaman */ } await tunggu(100); }
  cek('G1d setelah pulih, versi baru terpasang lengkap dan cache lama (rusak) sudah tidak ada', !!kunci, JSON.stringify(kunci || ci));
  await ctx.close();
  jejakAktif = null;   // jejak milik halaman yang sudah ditutup tidak boleh menempel ke kegagalan skenario lain

  // G2: pemulihan sesuai rancangan: offline tidak mengubah apa pun, online memulihkan, navigasi hilang pun pulih, dan ada pengaman putaran.
  st.situs = bangunSitus('v1', swBaru);
  ctx = await baru(); p = await halaman(ctx, st.base, errs);
  const rk2 = rekam(p);
  await hapusEntri(p, 'kaskita-uji-v1', /app\.js/);
  const hanyaKaskita = (o) => Object.keys(o).filter((n) => n.indexOf('kaskita-') === 0).map((n) => [n, o[n]]);
  const sblmLuring = hanyaKaskita(await cacheInfo(p));
  st.situs = bangunSitus('v2', swBaru);
  await ctx.setOffline(true); await p.reload(); await tunggu(800);
  const luring = await rilis(p), saatLuring = hanyaKaskita(await cacheInfo(p)); // boleh bertambah (SDK Firebase disimpan fungsi cf), tidak boleh berkurang
  cek('G2a offline: tidak ada yang dihapus, tidak ada campuran versi, tidak ada putaran (aplikasi memang belum bisa jalan tanpa app.js); cache kaskita- utuh', saatLuring.length === 1 && saatLuring[0][0] === 'kaskita-uji-v1' && saatLuring[0][1].lengkap && saatLuring[0][1].n >= sblmLuring[0][1].n && luring.js === undefined && campuran(rk2).length === 0 && rk2.muat === 1, saatLuring + ' ' + JSON.stringify(luring) + ' muat ' + rk2.muat + ' sebelum=' + JSON.stringify(sblmLuring) + ' saat=' + JSON.stringify(saatLuring));
  await ctx.setOffline(false); await p.reload();
  r = await tungguRilis(p, 'v2');
  cek('G2b begitu online lagi, muat ulang berikutnya memulihkan aplikasi ke v2 utuh', !!r && r.meta === 'v2' && r.js === 'v2' && campuran(rk2).length === 0, JSON.stringify(r));
  kunci = null; for (let i = 0; i < 60 && !kunci; i++) { try { ci = await cacheInfo(p); if (ci['kaskita-uji-v2'] && ci['kaskita-uji-v2'].lengkap) kunci = ci; } catch (e) { /* pindah halaman */ } await tunggu(100); }
  await siap(p); const muatSblm = rk2.muat;
  await hapusEntri(p, 'kaskita-uji-v2', /app\.js/);
  await p.reload(); await tunggu(1500);
  ci = await cacheInfo(p);
  cek('G2c pengaman putaran: kerusakan kedua dalam 60 dtk tidak memicu pemulihan lagi (cache tidak dihapus, muat ulang tidak berputar)', !!ci['kaskita-uji-v2'] && rk2.muat - muatSblm <= 1, JSON.stringify(ci) + ' muat ' + (rk2.muat - muatSblm));
  await ctx.close();

  // G2d: halaman utama (navigasi) yang hilang, online
  st.situs = bangunSitus('v1', swBaru);
  ctx = await baru(); p = await halaman(ctx, st.base, errs);
  const rk3 = rekam(p);
  const nav = await p.evaluate(async () => { const ch = await caches.open('kaskita-uji-v1'); let j = 0; for (const k of await ch.keys()) { const u = new URL(k.url); if ((u.pathname === '/' || u.pathname === '/index.html') && await ch.delete(k)) j++; } return j; });
  st.situs = bangunSitus('v2', swBaru);
  await p.reload(); r = await tungguRilis(p, 'v2');
  cek('G2d halaman utama hilang dari cache, online: pulih ke v2 utuh lewat halaman sementara, tanpa campuran dan tanpa putaran', nav >= 1 && !!r && r.meta === 'v2' && r.js === 'v2' && campuran(rk3).length === 0 && rk3.muat <= 4, 'dihapus ' + nav + ' ' + JSON.stringify(r) + ' muat ' + rk3.muat);
  await ctx.close();

  // G3: aset bukan-kode yang hilang: pulih sendiri dari jaringan tanpa mengusik cache lain
  st.situs = bangunSitus('v1', swBaru);
  ctx = await baru(); p = await halaman(ctx, st.base, errs);
  const g = await hapusEntri(p, 'kaskita-uji-v1', gambar6);
  await p.reload();
  let pulihGbr = false; for (let i = 0; i < 50 && !pulihGbr; i++) { pulihGbr = await p.evaluate(async () => { const ch = await caches.open('kaskita-uji-v1'); return (await ch.keys()).some((k) => /batch(%20| )1\)(%20| )gambar(%20| )6\.png/.test(k.url)); }); if (!pulihGbr) await tunggu(100); }
  ci = await cacheInfo(p);
  cek('G3 gambar yang hilang diambil lagi dan disimpan kembali; versi tetap v1 utuh, tanpa pemulihan besar', g === 1 && pulihGbr && (await rilis(p)).js === 'v1' && (await rilis(p)).meta === 'v1' && Object.keys(ci).join() === 'kaskita-uji-v1' && ci['kaskita-uji-v1'].lengkap, 'dihapus ' + g + ' ' + JSON.stringify(ci));
  await ctx.close();

  // ---- G4. Dua tab: tab pertama memulihkan, tab kedua masih dipegang worker lama, lalu tab baru dibuka ----
  // Registrasi yang didaftar-batalkan tetap hidup selama masih ada tab yang dikendalikannya, dan hidup lagi saat tab pertama mendaftar ulang.
  // Dicoba dua kali: server menyajikan rilis berikutnya dengan sw.js BARU (nama cache berbeda) dan dengan sw.js YANG SAMA (nama cache sama).
  const kritisTersimpan = (p, nama) => p.evaluate(async (n) => { const ch = await caches.open(n); const k = (await ch.keys()).map((x) => new URL(x.url)).filter((u) => u.origin === location.origin); /* skrip Firebase dari gstatic disimpan fungsi cf: bukan berkas situs */ return { kritis: k.filter((u) => u.pathname === '/' || u.pathname === '/index.html' || /\.(js|css)$/.test(u.pathname)).length, lengkap: !!(await ch.match('__lengkap')) }; }, nama);
  for (const swSama of [false, true]) {
    const tag = swSama ? 'G4b (sw.js sama)' : 'G4a (sw.js baru)';
    st.situs = bangunSitus('v1', swBaru); st.gagal.clear(); st.lambat.clear();
    ctx = await baru(); p = await halaman(ctx, st.base, errs);
    const t2 = await ctx.newPage(); await t2.goto(st.base); await siap(t2);
    const rA = rekam(p), rB = rekam(t2);
    await hapusEntri(p, 'kaskita-uji-v1', /app\.js/);
    st.situs = bangunSitus('v2', swBaru, swSama ? 'v1' : null);
    await p.reload(); r = await tungguRilis(p, 'v2');
    cek(tag + ' tab pertama memulihkan aplikasi ke v2 utuh', !!r && r.meta === 'v2' && r.js === 'v2', JSON.stringify(r));
    const p3 = await ctx.newPage(); const rC = rekam(p3);
    await p3.goto(st.base); r = await tungguRilis(p3, 'v2', 8000);
    cek(tag + ' tab baru (worker lama masih hidup lewat tab kedua) memperoleh aplikasi v2 utuh, bukan halaman kosong', !!r && r.meta === 'v2' && r.js === 'v2', JSON.stringify(r));
    const sisa = await kritisTersimpan(p3, 'kaskita-uji-v1'), mA = rA.muat, mC = rC.muat;
    await tunggu(2000);
    cek(tag + ' tab kedua tetap v1 utuh dan tidak diganggu; tidak ada campuran versi di tab mana pun', (await rilis(t2)).js === 'v1' && (await rilis(t2)).meta === 'v1' && rB.muat === 0 && campuran(rA).length + campuran(rC).length === 0, 'tab2 ' + JSON.stringify(await rilis(t2)) + ' muat ' + rB.muat);
    cek(tag + ' tidak ada putaran muat ulang (jumlah muat stabil setelah menunggu)', rA.muat === mA && rC.muat === mC && rA.muat <= 3 && rC.muat <= 2, 'tab1 ' + rA.muat + ' tab3 ' + rC.muat);
    cek(tag + ' respons jaringan tidak disimpan ke cache worker lama: tanpa berkas kritis, tanpa penanda lengkap', sisa.kritis === 0 && !sisa.lengkap, JSON.stringify(sisa));
    // G4c: tab kedua (worker lama, cache lamanya sudah dikosongkan tab pertama) dimuat ULANG: harus memperoleh aplikasi utuh dari jaringan, bukan halaman kosong,
    // tanpa campuran versi, tanpa putaran muat ulang, tanpa galat skrip, dan tanpa menyimpan apa pun ke cache yang sudah kosong.
    t2.on('pageerror', (e) => errs.push('tab2 ' + String(e)));
    await t2.reload(); r = await tungguRilis(t2, 'v2', 8000); await tunggu(2000);
    const sisa2 = await kritisTersimpan(t2, 'kaskita-uji-v1');
    cek(tag + ' G4c tab kedua dimuat ulang sesudah cache dikosongkan: aplikasi utuh v2 dari jaringan, tanpa campuran, tanpa putaran (satu muat saja)', !!r && r.meta === 'v2' && r.js === 'v2' && campuran(rB).length === 0 && rB.muat === 1, JSON.stringify(r) + ' muat ' + rB.muat);
    cek(tag + ' G4c cache yang sudah kosong tetap kosong setelah tab kedua dimuat ulang (tanpa berkas kritis, tanpa penanda lengkap)', sisa2.kritis === 0 && !sisa2.lengkap, JSON.stringify(sisa2));
    await ctx.close();
  }

  // ---- G5. Stempel anti-loop masih baru, cache sudah kosong, worker masih hidup: aplikasi harus tetap utuh dari jaringan ----
  st.situs = bangunSitus('v1', swBaru); st.gagal.clear();
  ctx = await baru(); p = await halaman(ctx, st.base, errs);
  const rk5 = rekam(p);
  await p.evaluate(async () => { const m = await caches.open('pulih-kaskita'); await m.put('terakhir', new Response(String(Date.now()))); for (const n of await caches.keys()) if (n.indexOf('kaskita-') === 0) await caches.delete(n); });
  st.situs = bangunSitus('v2', swBaru, 'v1');
  await p.reload(); r = await tungguRilis(p, 'v2'); await tunggu(1200);
  let s5 = await kritisTersimpan(p, 'kaskita-uji-v1');
  cek('G5a stempel baru + cache kosong: aplikasi tampil utuh v2 dari jaringan (bukan halaman galat), tanpa campuran dan tanpa putaran', !!r && r.meta === 'v2' && r.js === 'v2' && campuran(rk5).length === 0 && rk5.muat === 1, JSON.stringify(r) + ' muat ' + rk5.muat);
  cek('G5b tidak ada berkas kritis yang disimpan ke cache kosong itu', s5.kritis === 0 && !s5.lengkap, JSON.stringify(s5));
  const gbr5 = await p.evaluate(() => fetch('(batch 1) gambar 6.png').then((x) => x.ok, () => false)); await tunggu(500);
  const tersimpan5 = await p.evaluate(async () => { const ch = await caches.open('kaskita-uji-v1'); return (await ch.keys()).some((k) => /batch(%20| )1\)(%20| )gambar(%20| )6\.png/.test(k.url)); });
  cek('G5d aset bukan-kode tetap dilayani dari jaringan tetapi TIDAK disimpan ke cache yang sudah dikosongkan', gbr5 === true && tersimpan5 === false, 'ok ' + gbr5 + ' tersimpan ' + tersimpan5);
  await ctx.setOffline(true); await p.reload(); await tunggu(500);
  cek('G5c offline pada keadaan itu: pesan jelas, bukan layar rusak', /Sambungkan internet/.test(await p.evaluate(() => document.body.innerText)));
  await ctx.close();

  // ---- G6. Penanda hilang tetapi entri masih ada: jangan campur cache dan jaringan; pemulihan tetap berlaku ----
  st.situs = bangunSitus('v1', swBaru); st.gagal.clear();
  ctx = await baru(); p = await halaman(ctx, st.base, errs);
  const rk6 = rekam(p), j6 = jejak(p, 'G6'), o6 = await pasangProbe(p);
  await p.evaluate(async () => { const ch = await caches.open('kaskita-uji-v1'); await ch.delete('__lengkap'); });
  await p.reload(); await tunggu(500);
  r = await rilis(p);
  cek('G6a penanda hilang, semua berkas masih ada di cache: halaman tetap utuh v1 dari cache (tidak ada campuran)', r.meta === 'v1' && r.js === 'v1' && rk6.muat === 1, JSON.stringify(r) + ' muat ' + rk6.muat);
  await hapusEntri(p, 'kaskita-uji-v1', /app\.js/);
  await tungguTenang(p, j6, 'G6b');
  st.situs = bangunSitus('v2', swBaru);
  const probe6 = await probeApp(p, j6, o6, 'G6b');
  cek('G6b penanda hilang + app.js hilang + entri kritis lain masih ada: app.js TIDAK diambil dari jaringan (tidak ada campuran)', probe6 === 'galat', probe6 + (o6.hancur ? ' (konteks hancur oleh navigasi pemulihan; hasil via binding)' : ''));
  r = await tungguRilis(p, 'v2'); await tunggu(1200);
  cek('G6c pemulihan tetap berjalan: berakhir v2 utuh, tanpa campuran, tanpa putaran', !!r && r.meta === 'v2' && r.js === 'v2' && campuran(rk6).length === 0 && rk6.muat <= 4, JSON.stringify(r) + ' muat ' + rk6.muat);
  await ctx.close();
  jejakAktif = null;

  // ---- H. Pemasangan gagal: satu unduhan gagal cepat, yang lain lambat. Pembersihan menunggu semuanya selesai; tidak ada sisa ----
  st.situs = bangunSitus('v1', swBaru); st.gagal.clear(); st.lambat.clear();
  ctx = await baru(); p = await halaman(ctx, st.base, errs);
  const sebelumH = JSON.stringify(await cacheInfo(p));
  st.situs = bangunSitus('v2', swBaru); st.gagal.add('/kode.js'); st.lambat.set('/app.js', 1500); st.lambat.set('/(batch 1) gambar 6.png', 2500);
  const t0 = Date.now();
  const hasilH = await p.evaluate(() => new Promise((res) => {
    navigator.serviceWorker.getRegistration().then((reg) => {
      reg.addEventListener('updatefound', () => { const w = reg.installing; w.addEventListener('statechange', () => { if (w.state === 'redundant' || w.state === 'installed') res(w.state); }); });
      reg.update().catch(() => {});
    });
  }));
  const lama = Date.now() - t0;
  cek('H1 pemasangan menunggu SEMUA operasi selesai sebelum membatalkan (tidak berhenti saat kegagalan cepat; unduhan terlambat 2,5 dtk)', hasilH === 'redundant' && lama >= 2400, hasilH + ' ' + lama + ' ms');
  await tunggu(1500);
  ci = await cacheInfo(p);
  cek('H2 sesudah semua selesai tidak ada cache versi gagal yang tersisa; cache versi lama persis seperti sebelumnya', Object.keys(ci).join() === 'kaskita-uji-v1' && JSON.stringify(ci) === sebelumH, JSON.stringify(ci));
  st.gagal.clear(); st.lambat.clear(); await cekUpdate(p); await tungguMenunggu(p);
  ci = await cacheInfo(p);
  cek('H3 setelah server pulih, pemasangan berikutnya berhasil', ci['kaskita-uji-v2'] && ci['kaskita-uji-v2'].lengkap, JSON.stringify(ci));
  await ctx.close();

  cek('X1 tanpa galat JavaScript tak tertangani di semua skenario', errs.length === 0, errs.join(' || '));
  await br.close(); st.server.close();
  selesai();
})().catch((e) => {
  const pesan = String(e && e.message);
  const tanda = e instanceof GalatInfra ? 'X0-INFRA harness (bukan assertion produk)'
    : /Execution context was destroyed/.test(pesan) ? 'X0-INFRA konteks halaman hancur di langkah yang tidak dijaga (bukan assertion produk)'
    : 'X0 skenario terhenti';
  cek(tanda + ' setelah pemeriksaan "' + terakhir + '": ' + pesan + (jejakAktif && !(e instanceof GalatInfra) ? ' | jejak=' + ringkas(jejakAktif) : ''), false);
  selesai(); process.exit(1);
});
