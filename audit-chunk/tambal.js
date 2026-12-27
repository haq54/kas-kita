'use strict';
/* Ganti ukuran batch identitas pada SALINAN app.js yang disajikan ke peramban uji. Berkas di repo tidak diubah. */
const fs = require('fs');
const path = require('path');
const TITIK = [['j < pasang.length; j += 100)', (n) => `j < pasang.length; j += ${n})`], ['pasang.slice(j, j + 100)', (n) => `pasang.slice(j, j + ${n})`]];
function appBerukuran(n) {
  let s = fs.readFileSync(path.resolve(__dirname, '..', 'app.js'), 'utf8');
  for (const [cari, ganti] of TITIK) {
    const jml = s.split(cari).length - 1;
    if (jml !== 1) throw new Error(`titik tambal "${cari}" ditemukan ${jml} kali (harus 1)`);
    s = s.replace(cari, ganti(n));
  }
  return s;
}
module.exports = { appBerukuran };
