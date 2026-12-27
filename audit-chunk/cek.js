'use strict';
/* Pencatat assertion. Selain YA (TIDAK, BELUM TERVERIFIKASI, skenario hilang, keluar sebelum ringkasan) = exit code 1. */
const hasil = [];
const jalan = [];
let kini = '(di luar skenario)', ditutup = false;
function catat(status, label, alasan) {
  hasil.push({ skenario: kini, status, label });
  console.log(`[CEK] ${status} :: ${label}${alasan ? ' (' + alasan + ')' : ''}`);
  if (status !== 'YA') process.exitCode = 1;
  return status === 'YA';
}
/* Hanya boolean true yang lulus. Nilai bukan boolean berarti pemeriksaannya sendiri tidak sah. */
function periksa(label, syarat) {
  if (syarat === true) return catat('YA', label);
  if (syarat === false) return catat('TIDAK', label);
  return catat('BELUM TERVERIFIKASI', label, 'syarat bukan boolean: ' + String(syarat));
}
const belum = (label, alasan) => catat('BELUM TERVERIFIKASI', label, alasan);
async function skenario(nama, fn) {
  kini = nama; jalan.push(nama);
  console.log(`\n=== ${nama} ===`);
  const awal = hasil.length;
  try {
    await fn();
    if (hasil.length === awal) belum(nama, 'tidak ada assertion yang dijalankan');
  } catch (e) { belum(nama, `skenario terhenti code=${e.code || '-'} message=${e.message}`); }
  kini = '(di luar skenario)';
}
function tutup(judul, wajib) {
  for (const w of wajib) if (!jalan.includes(w)) belum(w, 'skenario wajib tidak dijalankan');
  const n = (s) => hasil.filter((h) => h.status === s).length;
  console.log(`\n=== RINGKASAN ${judul} ===`);
  for (const h of hasil) if (h.status !== 'YA') console.log(`${h.status}\t[${h.skenario}] ${h.label}`);
  console.log(`YA=${n('YA')} TIDAK=${n('TIDAK')} BELUM_TERVERIFIKASI=${n('BELUM TERVERIFIKASI')}`);
  if (!hasil.length || n('YA') !== hasil.length) process.exitCode = 1;
  ditutup = true;
}
process.on('exit', () => { if (!ditutup) { console.log('[CEK] BELUM TERVERIFIKASI :: proses selesai sebelum ringkasan'); process.exitCode = 1; } });
module.exports = { periksa, belum, skenario, tutup };
