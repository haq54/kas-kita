/* ACUAN GOLDEN MASTER (jangan diubah). fLaporan() PERSIS seperti di app.js pada commit e536a5c (sebelum E1b), baris 2700-2752.
 * Dipakai tes 21 sebagai implementasi lama; dijalankan di Node dengan nama-nama tertutup IIFE diberikan sebagai parameter. Bukan bagian aplikasi (tidak dimuat peramban). */
  function fLaporan() {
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

    var run = 0;
    var baris = Object.keys(per).sort().map(function (k) {
      var o = per[k], depan = k > skrg, kini = k === skrg;
      if (!depan) run += o.i - o.o;
      return '<tr><td>' + bln(k) + (kini ? '<span class="dm" style="color:var(--muted)">berjalan</span>' : (depan ? '<span class="dm" style="color:var(--muted)">akan datang</span>' : '')) + '</td>' +
        '<td class="mono in">' + rp(o.i - o.fwd) + (o.muka > 0 ? '<span class="dm">+' + rp(o.muka) + ' (di muka)</span>' : '') + '</td>' +
        (depan
          ? '<td class="mono">-</td><td class="mono">-</td>'
          : '<td class="mono out">' + rp(o.o) + '</td><td class="mono">' + rp(kini ? total : run) + '</td>') + '</tr>';
    }).join('');

    var KAT = [['', 'Semua'], ['keuangan', 'Keuangan'], ['anggota', 'Anggota'], ['pengurus', 'Pengurus'], ['batal', 'Dibatalkan']];
    var riwayat = LOG.filter(function (l) { return !lf || (l.kat || kategori(l.aksi)) === lf; }).map(barisRiwayat).join('');

    $('#rep').innerHTML =
      '<div class="card"><h2>Rekap ' + (MINGGU() ? 'mingguan' : 'bulanan') + '</h2><div style="overflow-x:auto"><table>' +
        '<tr><th>' + (MINGGU() ? 'Minggu' : 'Bulan') + '</th><th>Masuk</th><th>Keluar</th><th>Saldo</th></tr>' +
        (baris || '<tr><td colspan="4" class="sm">Belum ada data.</td></tr>') +
      '</table></div>' +
      '<p class="sm">Masuk = uang yang dibayar pada ' + SATUAN() + ' itu; tulisan biru kecil = bagian yang sudah dibayar lebih awal untuk ' + SATUAN() + ' itu. Saldo ' + SATUAN() + ' berjalan = seluruh uang di tangan bendahara (termasuk bayar di muka).</p>' +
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
  }
