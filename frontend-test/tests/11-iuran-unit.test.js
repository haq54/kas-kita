/* Tahap C: uji unit rumus iuran (iuran.js) langsung di Node, tanpa peramban. Nilai harapan dihitung tangan. */
const { cek, selesai } = require('../helpers');
const path = require('path');
const IU = require(path.join(__dirname, '..', '..', 'iuran.js'));
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const H = (cfg, m, P, X, skrg) => IU.hitung(cfg, m, P || [], X || [], skrg || '2026-12');
const byr = (jumlah, tgl, ts) => ({ mid: 'm1', jumlah, tgl: tgl || '2026-10-05', ts: ts || 0 });
const m1 = { id: 'm1', mulai: '2026-10' };

cek('N1 nominal: tanpa pengaturan = 10000; base dipakai', IU.nominal({}, '2026-05') === 10000 && IU.nominal({ base: 20000 }, '2026-05') === 20000);
const naik = { base: 10000, naik: [{ dari: '2026-06', nominal: 15000 }] };
cek('N2 nominal: kenaikan berlaku mulai periodenya', IU.nominal(naik, '2026-05') === 10000 && IU.nominal(naik, '2026-06') === 15000 && IU.nominal(naik, '2026-12') === 15000);
cek('N3 nominal: urutan daftar kenaikan tidak penting', IU.nominal({ base: 1, naik: [{ dari: '2026-08', nominal: 3 }, { dari: '2026-02', nominal: 2 }] }, '2026-09') === 3);

const kel = { tipeAnggota: 'kelompok' }, mj = { jumlah: [{ dari: '2026-01', n: 30 }, { dari: '2026-07', n: 34 }] };
cek('J1 jumlahPada: bukan kelompok selalu 1', IU.jumlahPada({}, mj, '2026-09') === 1);
cek('J2 jumlahPada kelompok: riwayat jumlah per periode (sebelum awal memakai yang pertama)', IU.jumlahPada(kel, mj, '2025-12') === 30 && IU.jumlahPada(kel, mj, '2026-06') === 30 && IU.jumlahPada(kel, mj, '2026-07') === 34);
cek('J3 jumlahPada kelompok: tanpa data atau n=0 minimal 1', IU.jumlahPada(kel, {}, '2026-01') === 1 && IU.jumlahPada(kel, { jumlah: [{ dari: '2026-01', n: 0 }] }, '2026-01') === 1);

cek('K1 nextKey bulan lewat pergantian tahun', IU.nextKey({}, '2026-12') === '2027-01' && IU.nextKey({}, '2026-01') === '2026-02');
cek('K2 nextKey minggu +7 hari', IU.nextKey({ periode: 'minggu' }, '2026-12-28') === '2027-01-04');
cek('K3 rentangBulan bulan dan minggu', eq(IU.rentangBulan('2026-11', '2027-02'), ['2026-11', '2026-12', '2027-01', '2027-02']) && eq(IU.rentangBulan('2026-12-07', '2026-12-21'), ['2026-12-07', '2026-12-14', '2026-12-21']));

let h = H({}, m1);
cek('H1 tanpa bayar: 3 periode, tagih 30000, kurang 30000, status belum', h.rows.length === 3 && h.tagih === 30000 && h.kurang === 30000 && h.st === 'belum' && h.paid === 0, JSON.stringify([h.tagih, h.kurang, h.st]));
h = H({}, m1, [byr(10000)]);
cek('H2 bayar satu periode (periode lama): kurang 20000, status belum', h.kurang === 20000 && h.st === 'belum' && h.rows[0].c === 10000);
h = H({}, m1, [byr(25000)]);
cek('H3 cicilan: 10000, 10000, 5000; kurang 5000; status kurang', eq(h.rows.map((r) => r.c), [10000, 10000, 5000]) && h.kurang === 5000 && h.st === 'kurang');
h = H({}, m1, [byr(30000)]);
cek('H4 bayar pas: lunas, tanpa periode depan', h.kurang === 0 && h.st === 'lunas' && h.rows.length === 3 && h.dimuka === 0 && h.sd === '');
h = H({}, m1, [byr(45000)]);
cek('H5 bayar lebih: periode depan terisi (dimuka 15000), sd = 2027-01', h.kurang === 0 && h.rows.length === 5 && h.dimuka === 15000 && h.sd === '2027-01' && h.paid === 45000, JSON.stringify([h.rows.length, h.dimuka, h.sd]));
h = H({}, m1, [byr(10000, '2026-11-01'), byr(10000, '2026-10-01')]);
cek('H6 pembayaran diurut tanggal (FIFO): alokasi pertama tgl 2026-10-01 ke periode 2026-10', h.alok[0].tgl === '2026-10-01' && h.alok[0].b === '2026-10' && h.alok[1].b === '2026-11');
h = H({}, m1, [byr(30000)], [{ mid: 'm1', kind: 'kembali', jumlah: 10000 }, { mid: 'zz', kind: 'kembali', jumlah: 99999 }, { mid: 'm1', kind: 'lain', jumlah: 5 }]);
cek('H7 pengembalian milik anggota ini mengurangi; milik orang lain/jenis lain tidak', h.paid === 20000 && h.kurang === 10000);
h = H({}, m1, [byr(5000), { mid: 'zz', jumlah: 99999, tgl: '2026-10-01', ts: 0 }]);
cek('H8 pembayaran anggota lain diabaikan', h.paid === 5000);

h = H({}, { id: 'm1', mulai: '2026-10', aktif: false, selesai: '2026-11' }, [byr(50000)]);
cek('H9 nonaktif: hanya sampai bulan selesai (2 periode), tanpa periode depan, lebihan jadi kredit', h.rows.length === 2 && h.tagih === 20000 && h.kredit === 30000 && h.dimuka === 0, JSON.stringify([h.rows.length, h.tagih, h.kredit, h.dimuka]));
h = H(kel, { id: 'm1', mulai: '2026-10', aktif: false, selesai: '0000-00' });
cek('H10 catatan Host (Pengelola, selesai 0000-00): tanpa periode, tagih 0, kurang 0, lunas', h.rows.length === 0 && h.tagih === 0 && h.kurang === 0 && h.st === 'lunas');
h = H(kel, { id: 'm1', mulai: '2026-12', jumlah: [{ dari: '2026-12', n: 3 }] });
cek('H11 kelompok 3 orang: tagih 3 x 10000 = 30000', h.tagih === 30000 && h.rows[0].n === 30000);
h = H({ periode: 'minggu', base: 5000 }, { id: 'm1', mulai: '2026-12-07' }, [], [], '2026-12-14');
cek('H12 mingguan: dua periode Senin, tagih 10000', eq(h.rows.map((r) => r.b), ['2026-12-07', '2026-12-14']) && h.tagih === 10000);
h = H({ base: 10000, naik: [{ dari: '2026-11', nominal: 15000 }] }, m1);
cek('H13 kenaikan nominal: 10000 + 15000 + 15000 = 40000', eq(h.rows.map((r) => r.n), [10000, 15000, 15000]) && h.tagih === 40000);
h = H({}, { id: 'm1' });
cek('H14 anggota tanpa tanggal mulai: tidak ada periode dan tidak error', h.rows.length === 0 && h.tagih === 0);

const P0 = [byr(45000), byr(5000, '2026-09-01', 1)], X0 = [{ mid: 'm1', kind: 'kembali', jumlah: 1000 }], mm = { id: 'm1', mulai: '2026-10' }, cfg0 = { base: 10000, naik: [{ dari: '2026-11', nominal: 12000 }] };
const s0 = JSON.stringify([P0, X0, mm, cfg0]);
const a = IU.hitung(cfg0, mm, P0, X0, '2026-12'), b = IU.hitung(cfg0, mm, P0, X0, '2026-12');
cek('M1 murni: masukan tidak berubah dan dua panggilan hasilnya sama', JSON.stringify([P0, X0, mm, cfg0]) === s0 && eq(a, b));
cek('M2 iuran.js tidak butuh window (dimuat di Node)', typeof window === 'undefined' && typeof IU.hitung === 'function');
// W: room mingguan dengan 'mulai' berformat bulan (data lama anggota Host)
const mg = { periode: 'minggu', base: 5000 };
const host = { id: 'h', mulai: '2026-12', aktif: true, ts: new Date(2026, 11, 9, 12).getTime() };   // dibuat Rabu 9 Des
const hasil = (bayar, m) => IU.hitung(mg, m || host, bayar ? [{ mid: 'h', tgl: '2026-12-09', jumlah: bayar, ts: 1 }] : [], [], '2026-12-21');
const beku = JSON.stringify(host);
cek('W1 dibaca sebagai Senin minggu pembuatan', IU.mulaiEfektif(mg, host) === '2026-12-07');
cek('W2 belum bayar: tiga minggu tertagih', hasil(0).tagih === 15000 && hasil(0).kurang === 15000);
cek('W3 bayar 5.000: kurang 10.000', hasil(5000).kurang === 10000 && hasil(5000).paid === 5000);
cek('W4 bayar 30.000: lunas, di muka 15.000, tidak ada kunci NaN', hasil(30000).kurang === 0 && hasil(30000).dimuka === 15000 && hasil(30000).rows.every((r) => /^\d{4}-\d{2}-\d{2}$/.test(r.b)), JSON.stringify(hasil(30000).rows.map((r) => r.b)));
cek('W5 data anggota tidak diubah', JSON.stringify(host) === beku);
cek('W6 tanpa ts atau ts beda bulan: Senin pertama bulan itu', IU.mulaiEfektif(mg, { mulai: '2026-12' }) === '2026-12-07' && IU.mulaiEfektif(mg, { mulai: '2026-11', ts: host.ts }) === '2026-11-02' && IU.mulaiEfektif(mg, { mulai: '2027-02' }) === '2027-02-01');
cek('W7 room bulanan dan mulai bertanggal tidak berubah', IU.mulaiEfektif({ periode: 'bulan' }, host) === '2026-12' && IU.mulaiEfektif({}, host) === '2026-12' && IU.mulaiEfektif(mg, { mulai: '2026-12-14' }) === '2026-12-14');

selesai();
