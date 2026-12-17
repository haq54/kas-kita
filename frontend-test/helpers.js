/* Pembantu bersama untuk uji frontend Kaskita (Chromium + Firebase tiruan). */
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const STUB = fs.readFileSync(path.join(__dirname, 'stub.js'), 'utf8');
const BASE = process.env.BASE_URL || 'http://localhost:8765/';
let gagal = 0;
const T0 = Date.now();

/** Catat satu pemeriksaan. */
function cek(nama, ok, info) {
  if (!ok) gagal++;
  console.log((process.env.TEST_WAKTU ? '[' + ((Date.now() - T0) / 1000).toFixed(1) + 's] ' : '') + (ok ? 'LULUS  ' : 'GAGAL  ') + nama + (info ? '  -> ' + info : ''));
}

/** Cetak ringkasan dan atur kode keluar. Panggil sekali di akhir berkas uji. */
function selesai() {
  console.log(gagal ? '\n' + gagal + ' pemeriksaan GAGAL' : '\nSemua pemeriksaan lulus');
  process.exitCode = gagal ? 1 : 0;
}

/**
 * Tunggu sampai aplikasi "tenang": tidak ada penyiaran data tiruan yang tertunda
 * dan dua bingkai gambar berturut-turut sudah lewat. Pengganti jeda waktu tetap.
 */
function tenang(page, batasMs) {
  return page.evaluate((batas) => new Promise((resolve, reject) => {
    const mulai = Date.now();
    (function cek() {
      if (Date.now() - mulai > batas) return reject(new Error('tenang(): aplikasi tidak tenang dalam ' + batas + ' ms'));
      if (window.__antrian > 0) return setTimeout(cek, 5);
      requestAnimationFrame(() => requestAnimationFrame(() => (window.__antrian > 0 ? cek() : resolve())));
    })();
  }), batasMs || 5000);
}

/** Tunggu sampai teks halaman cocok dengan regex (untuk hal yang memang tidak serempak). */
function tungguTeks(page, regex, batasMs) {
  return page.waitForFunction((src) => new RegExp(src).test(document.body.innerText), regex.source, { timeout: batasMs || 5000 });
}

/** Konteks peramban baru dengan Firebase dari CDN diganti Firebase tiruan. */
async function konteks(br, opsi) {
  const ctx = await br.newContext(opsi || {});
  await ctx.route(/gstatic\.com\/firebasejs\/.*(app|firestore|auth)-compat\.js/, (r) =>
    r.fulfill({ contentType: 'application/javascript', body: /app-compat/.test(r.request().url()) ? STUB : '' }));
  return ctx;
}

/** Buka Chromium dan satu konteks sekaligus. */
async function buka(opsi) {
  const br = await chromium.launch();
  return { br, ctx: await konteks(br, opsi) };
}

module.exports = { chromium, fs, STUB, BASE, cek, selesai, tenang, tungguTeks, konteks, buka };
