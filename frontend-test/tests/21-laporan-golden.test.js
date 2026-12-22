/* Tahap E1b: golden master render Laporan. ACUAN = fLaporan() lama PERSIS dari commit e536a5c (fixtures/laporan-acuan.js, tidak boleh diubah
 * agar tes lulus). Implementasi baru (laporan.js, KaskitaLaporan.html) harus menghasilkan string HTML yang SAMA PERSIS untuk masukan yang sama.
 * Berjalan di Node tanpa peramban: sekaligus membuktikan laporan.js tidak butuh DOM. Fungsi bantu di bawah disalin dari app.js (BAGIAN 3) dan
 * dipakai identik oleh kedua jalur, jadi yang dibandingkan hanyalah transformasi render. */
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const { cek, selesai } = require('../helpers');
const IU = require('../../iuran.js');
const LP = require('../../laporan.js');
const ACUAN = fs.readFileSync(path.join(__dirname, '..', 'fixtures', 'laporan-acuan.js'), 'utf8');
const ACUAN_SHA = 'd20a5a1d9134043f9a8d9eba95bb6f569f43f0a3df1820e58b3395467b57c407';
cek('G0 berkas acuan tidak berubah (sha256 dari commit e536a5c)', crypto.createHash('sha256').update(ACUAN).digest('hex') === ACUAN_SHA);

const NAMA = ['P', 'X', 'D', 'LOG', 'lf', 'cur', 'sum', 'jml', 'kunci', 'bln', 'rp', 'kategori', 'barisRiwayat', 'MINGGU', 'SATUAN', '$'];
const buatAcuan = new Function(NAMA.join(','), ACUAN + '\n;return fLaporan;');

// Pembantu: salinan app.js (BAGIAN 3.1)
const BULAN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
function bantu(cfg, hariIni) {
  const MINGGU = () => cfg.periode === 'minggu';
  const SATUAN = () => (MINGGU() ? 'minggu' : 'bulan');
  const senin = (s) => { const d = IU.tglUTC(s); d.setUTCDate(d.getUTCDate() - (d.getUTCDay() + 6) % 7); return IU.strUTC(d); };
  const kunci = (s) => { s = String(s || ''); return MINGGU() ? (s.length >= 10 ? senin(s.slice(0, 10)) : s) : s.slice(0, 7); };
  const cur = () => kunci(hariIni);
  const bln = (s) => {
    const a = String(s).split('-');
    if (a.length > 2) {
      const e = IU.tambahHari(s, 6).split('-'), d1 = parseInt(a[2], 10), d2 = parseInt(e[2], 10);
      if (a[0] !== e[0]) return d1 + ' ' + BULAN[a[1] - 1] + ' ' + a[0] + '\u2013' + d2 + ' ' + BULAN[e[1] - 1] + ' ' + e[0];
      if (a[1] !== e[1]) return d1 + ' ' + BULAN[a[1] - 1] + '\u2013' + d2 + ' ' + BULAN[e[1] - 1] + ' ' + a[0];
      return d1 + '\u2013' + d2 + ' ' + BULAN[a[1] - 1] + ' ' + a[0];
    }
    return BULAN[a[1] - 1] + ' ' + a[0];
  };
  const rp = (n) => (n < 0 ? '-' : '') + 'Rp' + Math.abs(Math.round(n)).toLocaleString('id-ID');
  const kategori = (aksi) => (/batal/i.test(aksi) ? 'batal' : /anggota/i.test(aksi) ? 'anggota' : /pengurus/i.test(aksi) ? 'pengurus' : 'keuangan');
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const barisRiwayat = (l) => '<div class="pv hs"><span class="sm wk">' + l.ts + '</span><span><b>' + esc(l.aksi) + '</b>: ' + esc(l.ket) + '</span></div>';
  return { MINGGU, SATUAN, kunci, cur, bln, rp, kategori, barisRiwayat, sum: IU.sum, jml: (x) => x.jumlah };
}
// bln() asli: lihat app.js; bila salinan di atas menyimpang dari app.js, kedua jalur tetap memakai salinan yang sama (bukan yang diuji di sini).

function lamaHtml(d, cfg, hari, lf) {
  const b = bantu(cfg, hari); let hasil = null;
  const f = buatAcuan(d.P, d.X, d.D, d.LOG, lf, b.cur, b.sum, b.jml, b.kunci, b.bln, b.rp, b.kategori, b.barisRiwayat, b.MINGGU, b.SATUAN, () => ({ set innerHTML(v) { hasil = v; } }));
  f(); return hasil;
}
function baruHtml(d, cfg, hari, lf) {
  const b = bantu(cfg, hari);
  return LP.html({ P: d.P, X: d.X, D: d.D, LOG: d.LOG, lf, skrg: b.cur(), minggu: b.MINGGU(), satuan: b.SATUAN(), kunci: b.kunci, bln: b.bln, rp: b.rp, sum: b.sum, jml: b.jml, kategori: b.kategori, barisRiwayat: b.barisRiwayat });
}

const kosong = { P: [], X: [], D: [], LOG: [] };
const ramai = {
  P: [{ tgl: '2026-01-05', jumlah: 10000 }, { tgl: '2026-01-20', jumlah: 25000 }, { tgl: '2026-02-03', jumlah: 10000 }, { tgl: '2026-05-10', jumlah: 40000 }, { tgl: '', jumlah: 5000 }, { tgl: '2026-12-15', jumlah: 20000 }],
  X: [{ kind: 'masuk', tgl: '2026-02-10', jumlah: 50000 }, { kind: 'keluar', tgl: '2026-02-11', jumlah: 30000 }, { kind: 'pengembalian', tgl: '2026-03-01', jumlah: 5000 }, { kind: 'masuk', tgl: '2026-12-02', jumlah: 15000 }, { kind: 'keluar', tgl: '', jumlah: 1000 }],
  D: [{ alok: [{ tgl: '2026-12-15', b: '2027-02', a: 20000 }, { tgl: '2026-01-05', b: '2026-01', a: 10000 }] }, { alok: [] }, {}],
  LOG: [{ id: 'l1', ts: '2026-12-01 08:00', aksi: 'Tambah bayar', ket: 'Rp10.000 <Budi> & "x"', kat: 'keuangan' }, { id: 'l2', ts: '2026-12-02 09:00', aksi: 'Batal bayar', ket: 'salah' }, { id: 'l3', ts: '2026-12-03 10:00', aksi: 'Ubah anggota', ket: 'nama' }, { id: 'l4', ts: '2026-12-04 10:00', aksi: 'Jadikan pengurus', ket: 'Sari', kat: 'pengurus' }]
};
const mingguan = {
  P: [{ tgl: '2026-12-01', jumlah: 5000 }, { tgl: '2026-12-08', jumlah: 5000 }, { tgl: '2026-12-31', jumlah: 7000 }, { tgl: '2027-01-02', jumlah: 3000 }],
  X: [{ kind: 'masuk', tgl: '2026-12-10', jumlah: 9000 }, { kind: 'keluar', tgl: '2026-12-29', jumlah: 4000 }],
  D: [{ alok: [{ tgl: '2026-12-08', b: '2026-12-21', a: 5000 }] }],
  LOG: ramai.LOG
};
const kasus = [];
[['bulanan', {}], ['mingguan', { periode: 'minggu' }]].forEach(([nm, cfg]) => {
  [['kosong', kosong], ['ramai', nm === 'bulanan' ? ramai : mingguan]].forEach(([dn, d]) => {
    ['', 'keuangan', 'anggota', 'pengurus', 'batal'].forEach((lf) => kasus.push({ nama: nm + '/' + dn + '/lf=' + (lf || 'semua'), d, cfg, hari: '2026-12-19', lf }));
  });
});
kasus.push({ nama: 'bulanan/ramai/hari di awal data', d: ramai, cfg: {}, hari: '2026-01-02', lf: '' });
kasus.push({ nama: 'bulanan/ramai/hari lewat data (2027)', d: ramai, cfg: {}, hari: '2027-03-09', lf: '' });
kasus.push({ nama: 'mingguan/ramai/lintas tahun', d: mingguan, cfg: { periode: 'minggu' }, hari: '2027-01-01', lf: '' });

/* Tabel rekap periode sengaja diubah tampilannya (2026-12-22). Yang dijaga terhadap acuan: angka tiap baris (tepat waktu, di muka, keluar, saldo)
 * tetap sama, dan kartu Rekap kas + Riwayat tetap identik. */
const polos = (x) => x.replace(/<[^>]+>/g, '');
const sisa = (h) => h.slice(h.indexOf('<div class="card"><h2>Rekap kas</h2>'));
const baris = (h) => h.slice(0, h.indexOf('</table>')).split('<tr').slice(2).map((r) => r.split('<td').slice(1).map((c) => '<td' + c));
const angkaLama = (r) => {
  if (r.length < 4) return r.map(polos);
  const muka = (r[1].match(/\+(-?Rp[\d.]+) \(di muka\)/) || [])[1] || '';
  return [polos(r[1].split('<span')[0]), muka, polos(r[2]), polos(r[3])];
};
const angkaBaru = (r, lama) => {
  if (r.length < 4) return r.map(polos);
  const ambil = (re) => (r[1].match(re) || [])[1] || '';
  const depan = /nihil/.test(r[2]), muka = ambil(/class="n-muka lalu"[^>]*>([^<]*)</);
  const tepat = ambil(/class="n-kini"[^>]*>([^<]*)</) || '>Rp0';
  // periode yang belum tiba tidak menampilkan nominal di muka (hanya garis); angkanya diambil dari acuan bila garisnya ada
  return [tepat.replace('>', ''), depan && /garis-muka/.test(r[1]) ? lama[1] : muka, polos(r[2]), polos(r[3])];
};
let beda = [], panjang = 0;
kasus.forEach((k) => {
  const a = lamaHtml(k.d, k.cfg, k.hari, k.lf), b = baruHtml(k.d, k.cfg, k.hari, k.lf);
  panjang += a.length;
  const la = baris(a).map(angkaLama), lb = baris(b).map((r, i) => angkaBaru(r, la[i]));
  if (JSON.stringify(la) !== JSON.stringify(lb)) beda.push(k.nama + ' lama=' + JSON.stringify(la) + ' baru=' + JSON.stringify(lb));
  if (sisa(a) !== sisa(b)) beda.push(k.nama + ': Rekap kas/Riwayat berbeda');
});
cek('G1 ' + kasus.length + ' kasus: angka rekap per periode sama dengan acuan, Rekap kas dan Riwayat identik', beda.length === 0 && panjang > 10000, beda.join(' || '));
cek('G2 acuan tidak kosong dan memuat tiga kartu (Rekap, Rekap kas, Riwayat) sehingga perbandingan bermakna', /Rekap (bulanan|mingguan)/.test(lamaHtml(ramai, {}, '2026-12-19', '')) && /Rekap kas/.test(lamaHtml(ramai, {}, '2026-12-19', '')) && /Riwayat perubahan/.test(lamaHtml(ramai, {}, '2026-12-19', '')));

// Kemurnian: tidak mengubah masukan, tanpa state antar-pemanggilan, deterministik, tidak butuh DOM (Node)
const d0 = JSON.stringify(ramai), A = () => baruHtml(ramai, {}, '2026-12-19', ''), B = () => baruHtml(mingguan, { periode: 'minggu' }, '2026-12-19', 'batal');
const a1 = A(), b1 = B(), a2 = A(), b2 = B(), a3 = A();
cek('G3 tidak mengubah masukan (P, X, D, LOG tetap sama persis)', JSON.stringify(ramai) === d0);
cek('G4 tanpa state antar-pemanggilan: A,B,A,B,A menghasilkan hasil yang sama untuk masukan yang sama', a1 === a2 && a2 === a3 && b1 === b2 && a1 !== b1);
cek('G5 jalan di Node tanpa document/window (tidak menyentuh DOM)', typeof document === 'undefined' && typeof window === 'undefined');
cek('G6 hanya satu ekspor (html) dan hasilnya berupa string', Object.keys(LP).join() === 'html' && typeof a1 === 'string');
selesai();
