'use strict';
/* Bukti mekanisme: tiap kasus dijalankan sebagai proses terpisah dan exit code-nya dibandingkan. */
const { execFileSync } = require('child_process');
const path = require('path');
const C = JSON.stringify(path.join(__dirname, 'cek.js'));
const kasus = [
  ['semua YA', 0, `await c.skenario('a', async()=>c.periksa('x', true)); c.tutup('u', ['a']);`],
  ['satu TIDAK', 1, `await c.skenario('a', async()=>{c.periksa('x', true); c.periksa('sengaja gagal', false)}); c.tutup('u', ['a']);`],
  ['TIDAK lalu YA', 1, `await c.skenario('a', async()=>{c.periksa('sengaja gagal', false); c.periksa('x', true)}); c.tutup('u', ['a']);`],
  ['BELUM TERVERIFIKASI', 1, `await c.skenario('a', async()=>c.belum('x','ambigu')); c.tutup('u', ['a']);`],
  ['syarat bukan boolean', 1, `await c.skenario('a', async()=>c.periksa('x', undefined)); c.tutup('u', ['a']);`],
  ['skenario melempar galat', 1, `await c.skenario('a', async()=>{c.periksa('x', true); throw new Error('boom')}); c.tutup('u', ['a']);`],
  ['skenario tanpa assertion', 1, `await c.skenario('a', async()=>{}); c.tutup('u', ['a']);`],
  ['skenario wajib hilang', 1, `await c.skenario('a', async()=>c.periksa('x', true)); c.tutup('u', ['a','b']);`],
  ['tanpa ringkasan', 1, `await c.skenario('a', async()=>c.periksa('x', true));`],
  ['janji menggantung', 1, `await new Promise(()=>{});`],
];
let salah = 0;
for (const [nama, harap, isi] of kasus) {
  let kode = 0;
  try { execFileSync(process.execPath, ['-e', `const c=require(${C});(async()=>{${isi}})();`], { stdio: 'pipe' }); }
  catch (e) { kode = e.status; }
  if (kode !== harap) salah++;
  console.log(`${kode === harap ? 'OK  ' : 'SALAH'} ${nama}: exit=${kode} harap=${harap}`);
}
console.log(salah ? `${salah} kasus SALAH` : 'mekanisme assertion terbukti');
process.exit(salah ? 1 : 0);
