/* =========================================================
 * laporan.js · Render tab Laporan (sebelumnya fLaporan di BAGIAN 11 app.js, dipindah pada Tahap E1b)
 * FUNGSI RENDER MURNI: html(c) mengembalikan string HTML kartu Rekap bulanan/mingguan, Rekap kas, dan Riwayat perubahan.
 * Tidak menyentuh DOM, tidak membaca state global, tidak menyimpan apa pun antar-pemanggilan, dan tidak mengubah masukannya.
 * Semua masukan lewat c (snapshot baca-saja yang dibuat app.js tiap kali menggambar): P, X, D, LOG, lf (data), skrg (kunci periode berjalan),
 *   minggu (boolean), satuan ('minggu'|'bulan'), dan fungsi bantu milik app.js: kunci, bln, rp, sum, jml, kategori, barisRiwayat.
 * app.js tetap memiliki seluruh state dan penulisan (lf, innerHTML, penangan klik); fLaporan() di app.js hanya adaptor tipis.
 * Badan fungsi dipindah apa adanya; nama lokal di bawah sengaja sama dengan nama lama agar isi tidak berubah (dijaga golden master, tes 21).
 * Dimuat dengan <script defer> SEBELUM app.js. Di browser: window.KaskitaLaporan. Di Node: module.exports.
 * ========================================================= */
(function (root) {
  function html(c) {
    var P = c.P, X = c.X, D = c.D, LOG = c.LOG, lf = c.lf;
    var kunci = c.kunci, bln = c.bln, rp = c.rp, sum = c.sum, jml = c.jml, kategori = c.kategori, barisRiwayat = c.barisRiwayat;
    var cur = function () { return c.skrg; };
    var MINGGU = function () { return c.minggu; };
    var SATUAN = function () { return c.satuan; };
    var skrg = cur();
    var lainTotal = sum(X.filter(function (x) { return x.kind === 'masuk'; }), jml);
    var total = sum(P, jml) + lainTotal - sum(X.filter(function (x) { return x.kind !== 'masuk'; }), jml);   // = saldo Beranda
    var per = {};
    var at = function (k) { return per[k] || (per[k] = { i: 0, o: 0, fwd: 0, muka: 0 }); };
    P.forEach(function (p) { var k = kunci(p.tgl); if (k) at(k).i += p.jumlah; });
    X.forEach(function (x) {
      var k = kunci(x.tgl); if (!k) return;
      if (x.kind === 'masuk') at(k).i += x.jumlah; else at(k).o += x.jumlah;
    });
    // alokasi pembayaran ke periode yang lebih baru dari tanggal bayarnya = "di muka"
    D.forEach(function (m) {
      (m.alok || []).forEach(function (z) {
        var kp = kunci(z.tgl);
        if (kp && kp < z.b) { at(kp).fwd += z.a; at(z.b).muka += z.a; }
      });
    });
    if (Object.keys(per).length) at(skrg);

    // Isi sel Masuk. Hanya penyajian: saldo tetap dihitung dari i - o (uang benar-benar diterima), bukan dari angka-angka ini.
    var angka = function (kelas, n, ket) { return '<span class="' + kelas + '"' + (ket ? ' title="' + ket + '" aria-label="' + ket + ' ' + rp(n) + '"' : '') + '>' + rp(n) + '</span>'; };
    // Angka di Masuk = uang yang benar-benar diterima periode itu (hijau + hitam). Periode yang sudah lunas sebelumnya cukup bergaris biru, tanpa angka.
    // Dua lajur tetap: kiri hitam (untuk periode depan), kanan hijau atau garis biru. Garis sepanjang nominal hitam terpanjang.
    var lebar = { muka: 0, kini: 0 };
    Object.keys(per).forEach(function (k) {
      if (per[k].fwd > 0) lebar.muka = Math.max(lebar.muka, rp(per[k].fwd).length);
    });
    Object.keys(per).forEach(function (k) {
      var o = per[k], tepat = o.i - o.fwd;
      if (tepat || (k <= skrg && !o.muka && !o.fwd)) lebar.kini = Math.max(lebar.kini, rp(tepat).length);
      else if (o.muka > 0) lebar.kini = Math.max(lebar.kini, lebar.muka);
    });
    var selMasuk = function (o, depan) {
      var tepat = o.i - o.fwd;
      var muka = o.fwd > 0 ? angka('n-muka', o.fwd, 'Diterima di muka') : '', kini = '';
      if (tepat) kini = angka('n-kini', tepat);
      else if (o.muka > 0) kini = '<span class="garis-muka" style="width:' + lebar.muka + 'ch" role="img" title="Sudah dibayar sebelumnya" aria-label="Sudah dibayar sebelumnya"></span>';
      else if (!depan && !o.fwd) kini = angka('n-kini', tepat);
      return '<span class="nm">' + (lebar.muka ? '<span class="lj" style="min-width:' + lebar.muka + 'ch">' + muka + '</span>' : '') +
        '<span class="lj" style="min-width:' + lebar.kini + 'ch">' + kini + '</span></span>';
    };

    var run = 0;
    var baris = Object.keys(per).sort().map(function (k) {
      var o = per[k], depan = k > skrg, kini = k === skrg;
      if (!depan) run += o.i - o.o;
      return '<tr><td class="per">' + bln(k) + (kini ? '<span class="dm" style="color:var(--muted)">berjalan</span>' : (depan ? '<span class="dm" style="color:var(--muted)">akan datang</span>' : '')) + '</td>' +
        '<td class="mono" data-l="Masuk">' + selMasuk(o, depan) + '</td>' +
        (depan
          ? '<td class="mono nihil">-</td><td class="mono nihil">-</td>'
          : '<td class="mono out" data-l="Keluar">' + rp(o.o) + '</td><td class="mono" data-l="Saldo">' + rp(kini ? total : run) + '</td>') + '</tr>';
    }).join('');

    var KAT = [['', 'Semua'], ['keuangan', 'Keuangan'], ['anggota', 'Anggota'], ['pengurus', 'Pengurus'], ['batal', 'Dibatalkan']];
    var riwayat = LOG.filter(function (l) { return !lf || (l.kat || kategori(l.aksi)) === lf; }).map(barisRiwayat).join('');

    var hasil =
      '<div class="card"><h2>Rekap ' + (MINGGU() ? 'mingguan' : 'bulanan') + '</h2><div style="overflow-x:auto"><table class="rekap">' +
        '<tr class="kepala"><th>' + (MINGGU() ? 'Minggu' : 'Bulan') + '</th><th>Masuk</th><th>Keluar</th><th>Saldo</th></tr>' +
        (baris || '<tr><td colspan="4" class="sm">Belum ada data.</td></tr>') +
      '</table></div>' +
      '<ul class="legenda sm">' +
        '<li><span class="contoh kini"></span>Hijau: iuran ' + SATUAN() + ' ini.</li>' +
        '<li><span class="contoh muka"></span>Hitam (putih di tema gelap): iuran dibayar di muka.</li>' +
        '<li><span class="contoh lalu"></span>Garis biru: sudah dibayar sebelumnya.</li></ul>' +
      '<p class="sm">Angka di kolom Masuk adalah uang yang benar-benar diterima, jadi sama dengan tambahan saldo. Hijau juga memuat pelunasan tunggakan. Saldo ' + SATUAN() + ' berjalan = seluruh uang di tangan bendahara (termasuk bayar di muka).</p>' +
      (lainTotal > 0 ? '<p class="sm">Kolom Masuk sudah termasuk pemasukan lain (hadiah, donasi) sebesar ' + rp(lainTotal) + '.</p>' : '') +
      '</div>' +
      '<div class="card"><h2>Rekap kas</h2><p class="sm">Bagikan atau simpan status kas semua anggota.</p>' +
        '<div class="row"><button class="btn ghost" type="button" data-a="xs">Salin ringkasan</button>' +
        '<button class="btn ghost" type="button" data-a="xc">Unduh rekap (CSV)</button>' +
        '<button class="btn ghost" type="button" data-a="xp">Cetak / PDF</button></div></div>' +
      '<div class="card"><h2>Riwayat perubahan</h2>' +
        '<p class="sm">Jejak 100 perubahan terakhir, termasuk yang dibatalkan. Angka kas dihitung dari data yang berlaku.</p>' +
        '<div class="chips">' + KAT.map(function (k) {
          return '<button type="button" data-lf="' + k[0] + '" aria-pressed="' + (lf === k[0]) + '">' + k[1] + '</button>';
        }).join('') + '</div>' +
        (riwayat || '<p class="sm">Tidak ada catatan di kelompok ini.</p>') + '</div>';
    return hasil;
  }

  var api = { html: html };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.KaskitaLaporan = api;
})(typeof window !== 'undefined' ? window : this);
