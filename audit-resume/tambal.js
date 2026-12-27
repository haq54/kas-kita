'use strict';
/* Ganti pulihRoom() pada SALINAN app.js yang disajikan ke peramban uji. app.js di repo tidak diubah. */
const fs = require('fs');
const path = require('path');
const AWAL = '  function pulihRoom() {';
const AKHIR = '  /** Hapus satu room beserta seluruh isinya';
function appResume() {
  const app = fs.readFileSync(path.resolve(__dirname, '..', 'app.js'), 'utf8');
  for (const t of [AWAL, AKHIR]) if (app.split(t).length !== 2) throw new Error('titik tambal tidak tepat satu: ' + t);
  const a = app.indexOf(AWAL), z = app.indexOf(AKHIR);
  return app.slice(0, a) + fs.readFileSync(path.join(__dirname, 'pulih-resume.js'), 'utf8') + app.slice(z);
}
module.exports = { appResume };
