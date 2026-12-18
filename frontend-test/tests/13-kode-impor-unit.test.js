/* Tahap D: uji unit aturan Kode Anggota, kode acak, dan pengurai impor (kode.js) langsung di Node. Nilai harapan dihitung tangan. */
const { cek, selesai } = require('../helpers');
const path = require('path');
const KD = require(path.join(__dirname, '..', '..', 'kode.js'));
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const P = (cfg, t) => KD.parseImpor(cfg, t);
const seq = (...v) => { let i = 0; return () => v[i++ % v.length]; };

cek('A1 bawaan: label "Kode Anggota", tampil, jenis angka, digit 0', KD.labelKode({}) === 'Kode Anggota' && KD.kodeTampil({}) === true && KD.kodeJenis({}) === 'angka' && KD.kodeDigit({}) === 0);
cek('A2 jenis tak dikenal jatuh ke angka; label spasi kosong jatuh ke bawaan; kodeTampil=false', KD.kodeJenis({ kodeJenis: 'aneh' }) === 'angka' && KD.labelKode({ kodeLabel: '  ' }) === 'Kode Anggota' && KD.labelKode({ kodeLabel: ' NIM ' }) === 'NIM' && KD.kodeTampil({ kodeTampil: false }) === false);
cek('C1 cekKode: kosong tidak diperiksa; sesuai aturan = ""', KD.cekKode({}, '') === '' && KD.cekKode({}, '12345') === '');
cek('C2 cekKode angka: huruf ditolak, label ikut', KD.cekKode({ kodeLabel: 'NIM' }, '12a') === 'NIM hanya boleh angka');
cek('C3 cekKode digit: panjang salah (angka vs karakter) dan gabungan pesan', KD.cekKode({ kodeDigit: 4 }, '123') === 'Kode Anggota harus 4 digit' && KD.cekKode({ kodeJenis: 'huruf', kodeDigit: 3 }, 'AB') === 'Kode Anggota harus 3 karakter' && KD.cekKode({ kodeDigit: 4 }, 'ab1') === 'Kode Anggota harus 4 digit dan hanya boleh angka');
cek('C4 cekKode huruf dan huruf-angka', KD.cekKode({ kodeJenis: 'huruf' }, 'AB1') === 'Kode Anggota hanya boleh huruf' && KD.cekKode({ kodeJenis: 'huruf-angka' }, 'A-1') === 'Kode Anggota hanya boleh huruf dan angka' && KD.cekKode({ kodeJenis: 'huruf-angka' }, 'A1b') === '');

cek('R1 panjang kode acak: bawaan 5, atau mengikuti digit', KD.panjangKodeAcak({}) === 5 && KD.panjangKodeAcak({ kodeDigit: 8 }) === 8);
cek('R2 huruf kode acak: angka 10, huruf 23, huruf-angka 31 (tanpa I L O 0 1)', KD.hurufKodeAcak({}).length === 10 && KD.hurufKodeAcak({ kodeJenis: 'huruf' }).length === 23 && KD.hurufKodeAcak({ kodeJenis: 'huruf-angka' }).length === 31 && !/[ILO01]/.test(KD.hurufKodeAcak({ kodeJenis: 'huruf-angka' })));
cek('R3 acakIndeks: sumber disuntikkan, tanpa bias (nilai di atas batas dibuang)', KD.acakIndeks(10, seq(4294967295, 25)) === 5 && KD.acakIndeks(10, seq(0)) === 0);
let h = KD.buatKodeBanyak({ kodeDigit: 3 }, {}, 3, seq(1, 2, 3, 4, 5, 6, 7, 8, 9));
cek('R4 buatKodeBanyak deterministik dengan sumber suntikan (3 digit angka)', eq(h, { kode: ['123', '456', '789'] }), JSON.stringify(h));
h = KD.buatKodeBanyak({ kodeDigit: 1 }, { 1: 1, 2: 1 }, 2, seq(1, 3, 4));
cek('R5 buatKodeBanyak melewati kode yang sudah dipakai dan duplikat dalam satu kelompok', eq(h, { kode: ['3', '4'] }), JSON.stringify(h));
h = KD.buatKodeBanyak({ kodeDigit: 1 }, { 1: 1, 2: 1, 3: 1, 4: 1, 5: 1, 6: 1, 7: 1, 8: 1 }, 3);
cek('R6 ruang kode tidak cukup: pesan galat, tanpa kode', h.err && /hanya menyediakan sekitar 2 kemungkinan lagi, kurang untuk 3/.test(h.err) && !h.kode, JSON.stringify(h));
h = KD.buatKodeBanyak({ kodeJenis: 'huruf-angka' }, { AAAAA: 1 }, 200);
cek('R7 dengan crypto bawaan: 200 kode unik, panjang 5, sesuai aturan', h.kode && h.kode.length === 200 && new Set(h.kode).size === 200 && h.kode.every((k) => k.length === 5 && KD.cekKode({ kodeJenis: 'huruf-angka' }, k) === ''));

cek('B1 bacaJumlah', KD.bacaJumlah('34') === 34 && KD.bacaJumlah(' 7 ') === 7 && KD.bacaJumlah('0') === 0 && KD.bacaJumlah('100000') === 0 && KD.bacaJumlah('abc') === 0 && KD.bacaJumlah(null) === 0);

cek('I1 individu: nama dirapikan, kode angka 5+ digit di akhir', eq(P({}, 'budi santoso 12345678'), [{ nama: 'Budi Santoso', nim: '12345678' }]));
cek('I2 individu: nomor urut dibuang, baris kosong dilewati, kode dipisah koma/tab', eq(P({}, '1. siti aminah, 2111\n\n2) rina\t3333'), [{ nama: 'Siti Aminah', nim: '2111' }, { nama: 'Rina', nim: '3333' }]));
cek('I3 individu jenis angka: angka menempel di nama diambil sebagai kode', eq(P({}, 'Putri3333'), [{ nama: 'Putri', nim: '3333' }]));
cek('I4 jenis huruf: kode huruf hanya bila dipisah koma; tanpa koma semuanya nama', eq(P({ kodeJenis: 'huruf' }, 'Budi, ABC\nAni Rahma'), [{ nama: 'Budi', nim: 'ABC' }, { nama: 'Ani Rahma', nim: '' }]));
cek('I5 kodeTampil=false: kode pendek tidak diambil (tetap di nama); kode 5+ digit tetap terbaca (pratinjau app yang mengosongkannya)', eq(P({ kodeTampil: false }, 'Budi 12'), [{ nama: 'Budi 12', nim: '' }]) && eq(P({ kodeTampil: false }, 'Budi 12345'), [{ nama: 'Budi', nim: '12345' }]));
cek('I6 CRLF diterima', P({}, 'Budi 12345\r\nAni 67890').length === 2);

const kel = { tipeAnggota: 'kelompok' };
cek('G1 kelompok: "Nama, jumlah"; kolom kode kosong tidak meninggalkan koma di nama', eq(P(kel, 'Kelas A, ,34\nKelas B,,36'), [{ nama: 'Kelas A', nim: '', orang: 34 }, { nama: 'Kelas B', nim: '', orang: 36 }]));
cek('G2 kelompok: kode opsional di tengah', eq(P(kel, 'Kelas D, K7M2, 10'), [{ nama: 'Kelas D', nim: 'K7M2', orang: 10 }]));
cek('G3 kelompok: tanpa jumlah, orang = 0', eq(P(kel, 'Kelas E'), [{ nama: 'Kelas E', nim: '', orang: 0 }]));
cek('G4 kelompok dengan kodeTampil=false: kode tidak dipisah, tetap bagian nama', eq(P({ tipeAnggota: 'kelompok', kodeTampil: false }, 'Kelas F, K9, 5'), [{ nama: 'Kelas F, K9', nim: '', orang: 5 }]));
selesai();
