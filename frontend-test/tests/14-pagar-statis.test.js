/* Pagar pemecahan app.js (analisis statis dengan pengurai JavaScript, Node saja):
 * skrip klasik valid (tanpa return tingkat atas), urutan muat = urutan SHELL, tanpa deklarasi ganda, nama global unik,
 * tanpa acuan saat-muat ke berkas yang dimuat lebih akhir, dan urutan pernyataan yang berjalan saat muat tidak berubah.
 * Perbarui fixtures/urutan-muat.json dengan ULANG_SNAPSHOT=1 hanya bila perubahan urutan itu memang disengaja. */
const fs = require('fs'), path = require('path');
const { cek, selesai } = require('../helpers');
const A = require('../static/analisis');
const M = require('../static/muat');

const skrip = M.skripLokal().filter((s) => fs.existsSync(path.join(M.ROOT, s.nama)));
const berkas = skrip.map((s) => ({ nama: s.nama, src: M.baca(s.nama) }));
cek('S0 index.html memuat skrip lokal (app.js termasuk)', berkas.length >= 1 && berkas.some((b) => b.nama === 'app.js'), berkas.map((b) => b.nama).join(', '));

let galat = [];
berkas.forEach((b) => { try { A.urai(b.src); } catch (e) { galat.push(b.nama + ': ' + e.message); } });
cek('S1 semua skrip lokal terurai sebagai skrip klasik (return tingkat atas = galat)', galat.length === 0, galat.join(' | '));

const sh = M.shell(), urut = skrip.map((s) => s.nama), idxSh = urut.map((n) => sh.indexOf(n));
cek('S2 semua skrip lokal ada di SHELL sw.js', idxSh.every((i) => i >= 0), urut.filter((n, i) => idxSh[i] < 0).join(', '));
cek('S3 urutan skrip di index.html = urutan di SHELL', idxSh.every((v, i) => i === 0 || v > idxSh[i - 1]), urut.join(' < ') + ' vs SHELL ' + sh.filter((n) => urut.indexOf(n) > -1).join(' < '));
cek('S4 semua skrip lokal bertanda defer (urutan eksekusi = urutan dokumen)', skrip.every((s) => /\bdefer\b/.test(s.tag)), skrip.filter((s) => !/\bdefer\b/.test(s.tag)).map((s) => s.nama).join(', '));

if (galat.length) { cek('S5-S9 dilewati karena ada berkas yang tidak terurai', false); selesai(); return; }
const G = A.gabungan(berkas);
const dup = [].concat(...G.per.map((a) => a.duplikat.map((d) => a.berkas + ':' + d.nama + '(' + d.jenis.join('+') + ')')));
cek('S5 tak ada deklarasi ganda yang berbahaya di lingkup efektif tiap berkas', dup.length === 0, dup.join(', '));
cek('S6 nama global (berkas tanpa IIFE) unik antarberkas', G.duplikatGlobal.length === 0, G.duplikatGlobal.map((d) => d.nama + ' di ' + d.berkas.join(' & ')).join(', '));
cek('S7 tak ada acuan saat-muat (transitif) ke nama global dari berkas yang dimuat lebih akhir', G.pelanggaranUrutan.length === 0, G.pelanggaranUrutan.map((p) => p.dari + ' memakai ' + p.nama + ' dari ' + p.dimuatDi + ' via ' + p.rantai.join('>')).join(' | '));

const fx = path.join(__dirname, '..', 'fixtures', 'urutan-muat.json');
if (process.env.ULANG_SNAPSHOT) fs.writeFileSync(fx, JSON.stringify(G.pernyataan, null, 1) + '\n');
let acuan = null; try { acuan = JSON.parse(fs.readFileSync(fx, 'utf8')); } catch (e) { /* belum ada */ }
let beda = '';
if (!acuan) beda = 'fixtures/urutan-muat.json belum ada (jalankan sekali dengan ULANG_SNAPSHOT=1)';
else { const n = Math.max(acuan.length, G.pernyataan.length); for (let i = 0; i < n; i++) if (acuan[i] !== G.pernyataan[i]) { beda = 'indeks ' + i + ': diharapkan [' + acuan[i] + '] ada [' + G.pernyataan[i] + '] (' + acuan.length + ' vs ' + G.pernyataan.length + ')'; break; } }
cek('S8 daftar dan urutan pernyataan yang berjalan saat muat tidak berubah (' + G.pernyataan.length + ' pernyataan)', beda === '', beda);
cek('S9 init() dan pendaftaran service worker tetap berurutan (init sebelum SW), keduanya masih ada', (() => { const i = G.pernyataan.findIndex((p) => /ExpressionStatement: init\(\);/.test(p)), j = G.pernyataan.findIndex((p) => /serviceWorker/.test(p)); return i > -1 && j > i; })());
selesai();
