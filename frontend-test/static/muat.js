/* Membaca urutan skrip lokal dari index.html dan SHELL sw.js (dipakai tes pagar). */
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..', '..');
const baca = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
function skripLokal() {
  const html = baca('index.html');
  return [...html.matchAll(/<script\b[^>]*\bsrc="([^"?:]+\.js)(?:\?v=\d+)?"[^>]*>/g)].map((m) => ({ nama: m[1], tag: m[0] }));
}
function shell() {
  const sw = baca('sw.js');
  const m = sw.match(/SHELL=\[([^\]]*)\]/);
  return m ? [...m[1].matchAll(/'([^'?]+)(?:\?v=\d+)?'/g)].map((x) => x[1]) : [];
}
module.exports = { ROOT, baca, skripLokal, shell };
