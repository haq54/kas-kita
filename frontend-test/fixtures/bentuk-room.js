/* Data SINTETIS per bentuk room (roadmap A1). Tidak berasal dari produksi.
 * Bentuk lama disusun dari Rules, KONTRAK-FRONTEND.md, dan kode pembaca di app.js/iuran.js; apakah semua bentuk yang
 * benar-benar ada di produksi sudah terwakili: BELUM TERVERIFIKASI. Tanggal acuan: 29 Desember 2026 (Selasa). */
'use strict';
const HARI_INI = '2026-12-29';
const DEV = 'bjA3cKodmmfTmgh7tjWPdQoLmKb2';
const FOTO = { data: 'data:image/png;base64,' + 'A'.repeat(200), ts: 3 };

const akun = (uid, mid, nim) => ({ uid, status: 'terverifikasi', nim, namaAkun: 'N ' + uid, email: uid + '@mail.test', ts: 1, mid, oleh: 'uHost' });
const taut = (uid) => ({ uid, ts: 1, oleh: 'uHost' });
const anggota = (nama, nim, mulai, lain) => Object.assign({ nama, nim, mulai, aktif: true, ts: 1 }, lain || {});

/** Room bulanan bentuk sekarang. Semua varian bulanan berangkat dari sini supaya angkanya bisa dibandingkan. */
function dasar() {
  return {
    '': { nama: 'Room Sintetis', dibuat: 1 },
    'akses/pembuat': { uid: 'uHost' },
    'akses/roles': { uHost: 'host', uBen: 'bendahara', label: { uHost: 'Host', uBen: 'Bendahara' } },
    'cfg/main': { base: 10000, naik: [], periode: 'bulan', tipeAnggota: 'individu' },
    'members/mHost': anggota('Host', '1', '2026-11'),
    'members/m1': anggota('Andi', '3', '2026-10'),
    'pay/p1': { mid: 'm1', tgl: '2026-11-05', jumlah: 15000, ts: 2 },
    'pay/p2': { mid: 'mHost', tgl: '2026-12-01', jumlah: 30000, ts: 3 },
    'exp/x1': { tgl: '2026-12-02', ket: 'Fotokopi', jumlah: 5000, kind: 'keluar', ts: 4 },
    'exp/x2': { tgl: '2026-12-03', ket: 'Sumbangan', jumlah: 2000, kind: 'masuk', ts: 5 },
    'log/l1': { ts: 6, aksi: 'Kas masuk', ket: 'Andi', uid: 'uHost', srv: 6 },
    'logPelaku/l1': { uid: 'uHost', peran: 'host', srv: 7 },
    'akun/uHost': akun('uHost', 'mHost', '1'), 'tautMid/mHost': taut('uHost'),
    'akun/uA': akun('uA', 'm1', '3'), 'tautMid/m1': taut('uA'),
    'klaim/m1': { mid: 'm1', uid: 'uA', jumlah: 10000, tgl: '2026-12-28', ts: 8, status: 'pending', aid: 'a-m1-seed0001' },
    'klaim/m1/bukti/foto': FOTO,
    'klaimArsip/a-m1-old00001': { mid: 'm1', jumlah: 15000, tgl: '2026-11-05', ts: 1, status: 'disetujui', putus: 2, foto: true, uid: 'uA', oleh: 'uHost' },
    'klaimArsip/a-m1-old00001/bukti/foto': FOTO
  };
}
const ubah = (d, isi) => { Object.keys(isi).forEach((k) => { if (isi[k] === undefined) delete d[k]; else d[k] = isi[k]; }); return d; };

const BENTUK = {
  'baru-bulanan': { kode: 'R7K2M9QX', isi: dasar() },

  /* Kode 7 karakter, tanpa akses/pembuat, cfg tanpa periode/tipeAnggota, riwayat tanpa uid/srv/kat, klaim tanpa aid. */
  'lama-tanpa-pembuat': { kode: 'KASLAMA', isi: ubah(dasar(), {
    'akses/pembuat': undefined,
    'akses/roles': { uHost: 'host', uBen: 'bendahara' },
    'cfg/main': { base: 10000, naik: [] },
    'log/l1': { ts: 6, aksi: 'Kas masuk', ket: 'Andi' },
    'logPelaku/l1': undefined,
    'klaim/m1': { mid: 'm1', uid: 'uA', jumlah: 10000, tgl: '2026-12-28', ts: 8, status: 'pending' }
  }) },

  /* Kode 6 karakter, anggota tanpa NIM dan tanpa penautan. */
  'lama-kode-6': { kode: 'KELAS1', isi: ubah(dasar(), {
    'members/m1': { nama: 'Andi', mulai: '2026-10', ts: 1 },
    'akun/uA': undefined, 'tautMid/m1': undefined, 'klaim/m1': undefined, 'klaim/m1/bukti/foto': undefined,
    'klaimArsip/a-m1-old00001': undefined, 'klaimArsip/a-m1-old00001/bukti/foto': undefined
  }) },

  /* Room mingguan yang menyimpan 'mulai' berformat bulan (sebelum 22 Des). ts 8 Des 2026 -> dihitung dari Senin 7 Des. */
  'mingguan-mulai-bulan': { kode: 'W4N8P2TD', isi: ubah(dasar(), {
    'cfg/main': { base: 10000, naik: [], periode: 'minggu', tipeAnggota: 'individu' },
    'members/m1': anggota('Andi', '3', '2026-12', { ts: Date.parse('2026-12-08T05:00:00Z') }),
    'members/mHost': anggota('Host', '1', '2026-12-14')
  }) },

  /* Room kelompok: jumlah orang berubah; Host = Pengelola yang tidak ditagih. */
  'kelompok': { kode: 'G5H7J3LM', isi: ubah(dasar(), {
    'cfg/main': { base: 10000, naik: [], periode: 'bulan', tipeAnggota: 'kelompok' },
    'members/mHost': anggota('Host', '1', '2026-11', { aktif: false, selesai: '0000-00' }),
    'members/m1': anggota('Regu Satu', '3', '2026-10', { jumlah: [{ dari: '2026-10', n: 3 }, { dari: '2026-12', n: 4 }] }),
    'members/m2': anggota('Regu Dua', '4', '2026-11'),
    'pay/p2': { mid: 'm2', tgl: '2026-12-01', jumlah: 20000, ts: 3 }
  }) },

  /* Tarif naik di Desember; satu anggota nonaktif yang lebih bayar. */
  'tarif-naik-nonaktif': { kode: 'T3V6B8NC', isi: ubah(dasar(), {
    'cfg/main': { base: 10000, naik: [{ dari: '2026-12', nominal: 15000 }], periode: 'bulan', tipeAnggota: 'individu' },
    'members/mHost': anggota('Budi', '2', '2026-10', { aktif: false, selesai: '2026-11' })
  }) },

  /* Fitur iuran bersama aktif. Uang iuran terpisah dari saldo kas. */
  'fitur-iuran': { kode: 'F2D4S6AE', isi: ubah(dasar(), {
    'cfg/fitur': { kas: true, iuran: true },
    'iur/i1': { nama: 'Kaos', per: 50000, ts: 1 },
    'ipay/q1': { iid: 'i1', mid: 'm1', tgl: '2026-12-10', jumlah: 50000, ts: 2 },
    'iexp/y1': { iid: 'i1', tgl: '2026-12-11', ket: 'Sablon', jumlah: 20000, ts: 3 }
  }) },

  /* Data yang ditulis aplikasi sekarang tetapi tidak ada di bentuk lain: cara bayar, pengaturan kode anggota, akun yang masih
   * menunggu (tanpa tautMid), anggota yang diaktifkan lagi (selesai: null) hasil impor (batch), dan riwayat ber-kat. */
  'lengkap': { kode: 'L9K4J2HD', isi: ubah(dasar(), {
    'cfg/main': { base: 10000, naik: [], periode: 'bulan', tipeAnggota: 'individu', kodeLabel: 'NIM', kodeTampil: true, kodeDigit: 3, kodeJenis: 'angka' },
    'cfg/bayar': { dompet: 'Bank', nomor: '123456', an: 'Kas Sintetis', ts: 9 },
    'members/m2': anggota('Citra', '4', '2026-12', { selesai: null, batch: 10 }),
    'akun/uTunggu': { uid: 'uTunggu', status: 'menunggu', nim: '4', namaAkun: 'N uTunggu', email: 'uTunggu@mail.test', ts: 1 },
    'log/l1': { ts: 6, aksi: 'Kas masuk', ket: 'Andi', kat: 'kas', uid: 'uHost', srv: 6 }
  }) },

  /* Data yatim: pembayaran, iuran, dan akun yang menunjuk anggota yang sudah tidak ada. */
  'yatim': { kode: 'Y8U2I4OP', isi: ubah(dasar(), {
    'cfg/fitur': { kas: true, iuran: true },
    'iur/i1': { nama: 'Kaos', per: 50000, ts: 1 },
    'ipay/q9': { iid: 'i1', mid: 'mHilang', tgl: '2026-12-10', jumlah: 50000, ts: 2 },
    'pay/p9': { mid: 'mHilang', tgl: '2026-12-10', jumlah: 7000, ts: 9 },
    'akun/uHilang': akun('uHilang', 'mHilang', '9'), 'tautMid/mHilang': taut('uHilang')
  }) }
};

/* Harapan dihitung TANGAN, bukan disalin dari keluaran aplikasi. per anggota: [total dibayar, total ditagih, kurang, di muka]. */
const HARAPAN = {
  'baru-bulanan':         { saldo: 42000, anggota: { m1: [15000, 30000, 15000, 0], mHost: [30000, 20000, 0, 10000] } },
  'lama-tanpa-pembuat':   { saldo: 42000, anggota: { m1: [15000, 30000, 15000, 0], mHost: [30000, 20000, 0, 10000] } },
  'lama-kode-6':          { saldo: 42000, anggota: { m1: [15000, 30000, 15000, 0], mHost: [30000, 20000, 0, 10000] } },
  'mingguan-mulai-bulan': { saldo: 42000, anggota: { m1: [15000, 40000, 25000, 0], mHost: [30000, 30000, 0, 0] } },
  'kelompok':             { saldo: 32000, anggota: { m1: [15000, 100000, 85000, 0], m2: [20000, 20000, 0, 0] } },
  'tarif-naik-nonaktif':  { saldo: 42000, anggota: { m1: [15000, 35000, 20000, 0], mHost: [30000, 20000, 0, 0] } },
  'fitur-iuran':          { saldo: 42000, anggota: { m1: [15000, 30000, 15000, 0], mHost: [30000, 20000, 0, 10000] } },
  'lengkap':              { saldo: 42000, anggota: { m1: [15000, 30000, 15000, 0], mHost: [30000, 20000, 0, 10000], m2: [0, 10000, 10000, 0] } },
  'yatim':                { saldo: 49000, anggota: { m1: [15000, 30000, 15000, 0], mHost: [30000, 20000, 0, 10000] } }
};

/** Peta path Firestore lengkap untuk satu bentuk. */
function peta(nama) {
  const b = BENTUK[nama], hasil = {};
  Object.keys(b.isi).forEach((k) => { hasil['groups/' + b.kode + (k ? '/' + k : '')] = JSON.parse(JSON.stringify(b.isi[k])); });
  return hasil;
}

module.exports = { HARI_INI, DEV, BENTUK, HARAPAN, peta };
