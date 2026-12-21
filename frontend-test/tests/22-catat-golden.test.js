/* Tahap E1c: golden master render tab Catat. ACUAN = fCatat() dan editForm() lama PERSIS dari commit ff16417 (fixtures/catat-acuan.js, tidak boleh
 * diubah agar tes lulus). Implementasi baru = adaptor fCatat/editForm (salinan teks app.js di bawah) + catat.js (KaskitaCatat). Untuk masukan yang sama
 * keduanya harus menghasilkan: isi #pm, nilai #pm, isi #hist, keadaan akhir `ed` (termasuk penyimpanan ketikan dan reset ed basi), dan pemanggilan maskRupiah.
 * Berjalan di Node (DOM tiruan). Fungsi bantu (esc, rp, urut, terbaru, ...) adalah salinan sederhana yang dipakai identik oleh kedua jalur. */
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const { cek, selesai } = require('../helpers');
const LC = require('../../catat.js');
const ACUAN = fs.readFileSync(path.join(__dirname, '..', 'fixtures', 'catat-acuan.js'), 'utf8');
cek('H0 berkas acuan tidak berubah (sha256 dari commit ff16417)', crypto.createHash('sha256').update(ACUAN).digest('hex') === 'ff6e1d2f2a629bdbca9d582f7fd1285ee3ee1ad3e05c953c5499e1dfed50bee4');

const NAMA = ['ed', '$', 'D', 'P', 'X', 'M', 'isAktif', 'urut', 'atrKode', 'teksKode', 'esc', 'rp', 'terbaru', 'histN', 'armed', 'maskRupiah'];
const buatAcuan = new Function(NAMA.join(','), ACUAN + '\n;return { fCatat: fCatat, editForm: editForm, ed: function () { return ed; } };');

const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const rp = (n) => (n < 0 ? '-' : '') + 'Rp' + Math.abs(Math.round(n)).toLocaleString('id-ID');
const isAktif = (m) => m.aktif !== false;
const byNama = (a, b) => a.nama.localeCompare(b.nama, 'id');
const urut = (a, b) => ((b.kurang || 0) - (a.kurang || 0)) || byNama(a, b);
const terbaru = (a, b) => String(b.tgl || '').localeCompare(String(a.tgl || '')) || ((b.ts || 0) - (a.ts || 0));
const kodeOn = (on) => ({
  atrKode: (m) => (on && m.nim ? ' data-sub="' + esc('NIM ' + m.nim) + '" data-kode="' + esc(m.nim) + '" data-cari="' + esc('Cari nama atau NIM') + '"' : ''),
  teksKode: (m) => (on && m.nim ? ' (' + esc(m.nim) + ')' : '')
});

const D = [
  { id: 'm1', nama: 'Budi <A>', nim: '1001', kurang: 20000, aktif: true }, { id: 'm2', nama: 'Ani', nim: '1002', kurang: 0 },
  { id: 'm3', nama: 'Cici "C"', nim: '', kurang: 5000 }, { id: 'm4', nama: 'Dodi', nim: '1004', kurang: 0, aktif: false }
];
const M = [{ id: 'm1', nama: 'Budi <A>' }, { id: 'm2', nama: 'Ani' }, { id: 'm3', nama: 'Cici "C"' }];
const P = [
  { id: 'p1', mid: 'm1', tgl: '2026-12-10', ts: 5, jumlah: 10000 }, { id: 'p2', mid: 'm2', tgl: '2026-12-10', ts: 9, jumlah: 20000 },
  { id: 'p3', mid: 'zz', tgl: '2026-11-01', jumlah: 5000 }, { id: 'p4', mid: 'm3', tgl: '2026-10-01', jumlah: 7000 }
];
const X = [
  { id: 'x1', kind: 'masuk', tgl: '2026-12-12', ket: 'Donasi & "hadiah"', jumlah: 50000 }, { id: 'x2', kind: 'keluar', tgl: '2026-12-01', ket: 'ATK', jumlah: 15000 },
  { id: 'x3', kind: 'kembali', tgl: '2026-09-01', ket: 'Pengembalian', jumlah: 3000 }, { id: 'x4', kind: 'keluar', tgl: '', ket: 'tanpa tanggal', jumlah: 1000 }
];
const salin = (o) => JSON.parse(JSON.stringify(o));

function elemen(v) { return { value: v, innerHTML: '' }; }
function dom(kasus) {
  const e = { '#pm': elemen(kasus.pilihan || ''), '#hist': elemen('') };
  if (kasus.inputs) { e['#htg'] = elemen(kasus.inputs.tgl); e['#hjm'] = elemen(kasus.inputs.jml); if (kasus.inputs.ket !== undefined) e['#hkt'] = elemen(kasus.inputs.ket); }
  return e;
}
const maskLog = (e) => (el) => { e.__mask = (e.__mask || []).concat(Object.keys(e).filter((k) => e[k] === el)); };

function jalankanLama(k) {
  const e = dom(k), kd = kodeOn(k.kode), edAwal = salin(k.ed);
  const a = buatAcuan(edAwal, (s) => e[s] || null, D, P, X, M, isAktif, urut, kd.atrKode, kd.teksKode, esc, rp, terbaru, k.histN, k.armed, maskLog(e));
  a.fCatat();
  return { pm: e['#pm'].innerHTML, pmv: e['#pm'].value, hist: e['#hist'].innerHTML, ed: a.ed(), mask: e.__mask || [], ef: k.h ? a.editForm(k.h) : null };
}
// Salinan teks adaptor di app.js (fCatat bagian bawah dan editForm); bagian atas (penyimpanan ketikan, reset ed basi) identik dengan app.js dan acuan.
function jalankanBaru(k) {
  const e = dom(k), kd = kodeOn(k.kode); let ed = salin(k.ed);
  const $ = (s) => e[s] || null, armed = k.armed, histN = k.histN, atrKode = kd.atrKode, teksKode = kd.teksKode, maskRupiah = maskLog(e);
  function editForm(h) { return LC.editForm({ ed: ed, esc: esc }, h); }
  (function fCatat() {
    if (ed && $('#htg')) { ed.tgl = $('#htg').value; ed.jml = $('#hjm').value; if ($('#hkt')) ed.ket = $('#hkt').value; }
    if (ed && !(ed.a === 'ep' ? P : X).some(function (r) { return r.id === ed.id; })) ed = null;
    var s = $('#pm'), pilihan = s.value;
    s.innerHTML = LC.opsiAnggota({ D: D, isAktif: isAktif, urut: urut, esc: esc, atrKode: atrKode, teksKode: teksKode, rp: rp });
    s.value = pilihan;
    $('#hist').innerHTML = LC.riwayat({ P: P, X: X, M: M, ed: ed, armed: armed, histN: histN, terbaru: terbaru, esc: esc, rp: rp });
    if ($('#hjm')) maskRupiah($('#hjm'));
  })();
  return { pm: e['#pm'].innerHTML, pmv: e['#pm'].value, hist: e['#hist'].innerHTML, ed, mask: e.__mask || [], ef: k.h ? editForm(k.h) : null };
}

const dasar = { ed: null, histN: 12, armed: '', kode: true };
const kasus = [
  { nama: 'tanpa ed', ...dasar },
  { nama: 'tanpa ed, kode anggota mati', ...dasar, kode: false },
  { nama: 'pilihan anggota terpilih dipertahankan', ...dasar, pilihan: 'm2' },
  { nama: 'konfirmasi hapus dua ketukan (armed)', ...dasar, armed: 'dxx2' },
  { nama: 'armed pada catatan kas', ...dasar, armed: 'dpp2' },
  { nama: 'histN kecil: ada tombol Tampilkan lebih banyak', ...dasar, histN: 2 },
  { nama: 'ubah kas (ep), isian belum ada di DOM', ...dasar, ed: { a: 'ep', id: 'p1', tgl: '2026-12-10', jml: '10000', ket: '' }, h: { id: 'p1', t: 'in', ket: 'Budi <A>' } },
  { nama: 'ubah kas (ep) dengan ketikan di DOM tersimpan ke ed', ...dasar, ed: { a: 'ep', id: 'p2', tgl: '2026-12-10', jml: '20000', ket: '' }, inputs: { tgl: '2026-12-11', jml: '25.000' }, h: { id: 'p2', t: 'in', ket: 'Ani' } },
  { nama: 'ubah pengeluaran (ex) dengan keterangan di DOM', ...dasar, ed: { a: 'ex', id: 'x2', tgl: '2026-12-01', jml: '15000', ket: 'ATK' }, inputs: { tgl: '2026-12-02', jml: '16.000', ket: 'ATK <baru>' }, h: { id: 'x2', t: 'out', ket: 'ATK' } },
  { nama: 'ubah pemasukan lain (ex, kind masuk)', ...dasar, ed: { a: 'ex', id: 'x1', tgl: '2026-12-12', jml: '50000', ket: 'Donasi' }, h: { id: 'x1', t: 'in', ket: 'Donasi' } },
  { nama: 'ed basi (catatan sudah terhapus) di-reset', ...dasar, ed: { a: 'ep', id: 'hilang', tgl: '2026-01-01', jml: '1', ket: '' }, inputs: { tgl: 'x', jml: 'y' } },
  { nama: 'ed ex basi tanpa isian DOM', ...dasar, ed: { a: 'ex', id: 'hilang', tgl: '2026-01-01', jml: '1', ket: 'k' } },
  { nama: 'catatan yang diubah bergeser dari histN teratas tetap tampil', ...dasar, histN: 2, ed: { a: 'ep', id: 'p4', tgl: '2026-10-01', jml: '7000', ket: '' } },
  { nama: 'ubah catatan kembali (kind kembali, tanpa tombol Ubah)', ...dasar, histN: 12, ed: { a: 'ex', id: 'x3', tgl: '2026-09-01', jml: '3000', ket: 'Pengembalian' }, h: { id: 'x3', t: 'out', ket: 'Pengembalian' } }
];
let beda = [], total = 0;
kasus.forEach((k) => {
  const a = jalankanLama(k), b = jalankanBaru(k); total += a.hist.length + a.pm.length;
  ['pm', 'pmv', 'hist', 'ef'].forEach((f) => { if (a[f] !== b[f]) { let i = 0; const x = String(a[f]), y = String(b[f]); while (x[i] === y[i]) i++; beda.push(k.nama + ' [' + f + '] @' + i + ' lama=' + JSON.stringify(x.slice(i, i + 50)) + ' baru=' + JSON.stringify(y.slice(i, i + 50))); } });
  if (JSON.stringify(a.ed) !== JSON.stringify(b.ed)) beda.push(k.nama + ' [ed] lama=' + JSON.stringify(a.ed) + ' baru=' + JSON.stringify(b.ed));
  if (JSON.stringify(a.mask) !== JSON.stringify(b.mask)) beda.push(k.nama + ' [maskRupiah] lama=' + JSON.stringify(a.mask) + ' baru=' + JSON.stringify(b.mask));
});
cek('H1 ' + kasus.length + ' kasus (ed kosong/ep/ex/basi, ketikan di DOM, armed, histN kecil, catatan bergeser, kode anggota hidup/mati, pilihan terpilih): #pm, #hist, ed akhir, maskRupiah, editForm SAMA PERSIS dengan acuan', beda.length === 0 && total > 5000, beda.join(' || '));
const sanity = jalankanLama(kasus[6]);
cek('H2 acuan bermakna: form ubah muncul, opsi anggota nonaktif tidak tampil, tombol Ubah ada', /class="ed"/.test(sanity.hist) && !/Dodi/.test(sanity.pm) && /data-a="ep"/.test(jalankanLama(kasus[0]).hist) && /kurang Rp20\.000/.test(sanity.pm));

// Kemurnian
const c = { D, P, X, M, ed: { a: 'ep', id: 'p1', tgl: 't', jml: 'j', ket: '' }, armed: '', histN: 12, isAktif, urut, atrKode: kodeOn(true).atrKode, teksKode: kodeOn(true).teksKode, terbaru, esc, rp };
const snap = JSON.stringify([D, P, X, M, c.ed]);
const r1 = LC.riwayat(c), o1 = LC.opsiAnggota(c), f1 = LC.editForm(c, { id: 'p1', t: 'in', ket: 'Budi' });
const r2 = LC.riwayat(Object.assign({}, c, { ed: null, armed: 'dpp1' })), r3 = LC.riwayat(c), o3 = LC.opsiAnggota(c), f3 = LC.editForm(c, { id: 'p1', t: 'in', ket: 'Budi' });
cek('H3 tidak mengubah masukan (D, P, X, M, ed tetap sama persis; sort tidak mengurutkan ulang array asli)', JSON.stringify([D, P, X, M, c.ed]) === snap);
cek('H4 tanpa state antar-pemanggilan: panggilan selang-seling menghasilkan hasil sama untuk masukan sama', r1 === r3 && o1 === o3 && f1 === f3 && r1 !== r2);
cek('H5 jalan di Node tanpa document/window; ekspor hanya opsiAnggota, riwayat, editForm', typeof document === 'undefined' && typeof window === 'undefined' && Object.keys(LC).join() === 'opsiAnggota,riwayat,editForm');
selesai();
