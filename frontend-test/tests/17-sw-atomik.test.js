/* Strategi pembaruan sw.js: pemasangan atomik, cache per versi, tanpa pembaruan paksa.
 * Memakai server sendiri yang menyajikan "situs" dari memori, sehingga versi situs bisa diganti di tengah tes, dan berkas tertentu bisa digagalkan.
 * Setiap skenario memakai konteks Chromium baru (service worker tidak bocor antarskenario). Berkas aplikasi yang diuji = berkas repo ini.
 * Penanda rilis: <meta name="rilis"> di index.html dan window.__rilis di app.js diberi label versi uji; campuran versi = dua penanda berbeda. */
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium, cek, selesai, konteks } = require('../helpers');
const M = require('../static/muat');

const TIPE = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png' };
function bangunSitus(label, swSumber) {
  const f = new Map();
  M.shell().forEach((n) => {
    const nama = n === './' ? 'index.html' : n;
    let isi = fs.readFileSync(path.join(M.ROOT, nama));
    if (nama === 'index.html') isi = Buffer.from(isi.toString('utf8').replace('</head>', '<meta name="rilis" content="' + label + '"></head>'));
    if (nama === 'app.js') isi = Buffer.from(isi.toString('utf8') + "\n;window.__rilis='" + label + "';\n");
    f.set('/' + nama, isi);
  });
  f.set('/', f.get('/index.html'));
  f.set('/sw.js', Buffer.from(swSumber.replace(/var V='[^']+'/, "var V='kaskita-uji-" + label + "'")));
  return f;
}
const swBaru = M.baca('sw.js'), swLama = fs.readFileSync(path.join(__dirname, '..', 'fixtures', 'sw-lama-v95.js'), 'utf8');

async function mulaiServer() {
  const st = { situs: null, gagal: new Set() };
  st.server = http.createServer((req, res) => {
    const p = decodeURIComponent(req.url.split('?')[0]);
    const b = st.situs && st.situs.get(p);
    if (st.gagal.has(p)) { res.writeHead(500); return res.end('gagal'); }
    if (!b) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'Content-Type': TIPE[path.extname(p)] || 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(b);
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

  cek('X1 tanpa galat JavaScript tak tertangani di semua skenario', errs.length === 0, errs.join(' || '));
  await br.close(); st.server.close();
  selesai();
})().catch((e) => { cek('X0 skenario terhenti: ' + e.message, false); selesai(); process.exit(1); });
