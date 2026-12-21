/* ACUAN GOLDEN MASTER (jangan diubah). fCatat() dan editForm() PERSIS seperti di app.js pada commit ff16417 (sebelum E1c), baris 2521-2578 (komentar dokumentasi editForm ikut).
 * Dipakai tes 22 sebagai implementasi lama; dijalankan di Node dengan nama-nama tertutup IIFE diberikan sebagai parameter. Bukan bagian aplikasi (tidak dimuat peramban). */
  function fCatat() {
    // simpan ketikan yang sedang berlangsung supaya tidak hilang saat data diperbarui
    if (ed && $('#htg')) {
      ed.tgl = $('#htg').value;
      ed.jml = $('#hjm').value;
      if ($('#hkt')) ed.ket = $('#hkt').value;
    }
    if (ed && !(ed.a === 'ep' ? P : X).some(function (r) { return r.id === ed.id; })) ed = null;

    var s = $('#pm'), pilihan = s.value;
    var aktif = D.filter(isAktif).sort(urut);

    s.innerHTML = '<option value="">Pilih anggota</option>' + aktif.map(function (m) {
      return '<option value="' + m.id + '" data-lbl="' + esc(m.nama) + '"' + atrKode(m) + (m.kurang > 0 ? ' data-tag="kurang ' + rp(m.kurang) + '"' : ' data-tag="lunas"') + '>' + esc(m.nama) + teksKode(m) +
             (m.kurang > 0 ? ' - kurang ' + rp(m.kurang) : '') + '</option>';
    }).join('');
    s.value = pilihan;

    var masuk = P.map(function (p) {
      var pm = M.find(function (m) { return m.id === p.mid; }) || {};
      return { id: p.id, tgl: p.tgl, t: 'in', ket: pm.nama || '?', j: p.jumlah, a: 'dp', e: 'ep' };
    });
    var keluar = X.map(function (x) {   // catatan pengembalian lama ikut tampil agar bisa dihapus
      return { id: x.id, tgl: x.tgl, t: x.kind === 'masuk' ? 'in' : 'out', ket: x.kind === 'masuk' ? 'Pemasukan lain: ' + x.ket : x.ket, j: x.jumlah, a: 'dx', e: x.kind === 'kembali' ? '' : 'ex' };
    });
    var semuaH = masuk.concat(keluar).sort(terbaru);
    var H = semuaH.slice(0, histN);
    if (ed) {   // catatan yang sedang diubah tetap tampil walau bergeser dari daftar teratas
      var edh = semuaH.filter(function (h) { return h.id === ed.id && h.e === ed.a; })[0];
      if (edh && H.indexOf(edh) < 0) H.push(edh);
    }

    $('#hist').innerHTML = (H.map(function (h) {
      if (ed && ed.id === h.id && ed.a === h.e) return editForm(h);
      return '<div class="pv hv"><span>' + esc(h.tgl) + '</span><span>' + esc(h.ket) + '</span>' +
             '<span class="mono ' + h.t + '">' + (h.t === 'in' ? '+' : '-') + rp(h.j) + '</span>' +
             '<span class="acts">' +
               (h.e ? '<button class="btn ghost sm2" data-a="' + h.e + '" data-id="' + h.id + '">Ubah</button>' : '') +
               '<button class="btn ghost sm2 del" data-a="' + h.a + '" data-id="' + h.id + '">' +
                 (armed === h.a + h.id ? 'Yakin?' : 'Hapus') + '</button>' +
             '</span></div>';
    }).join('') || '<p class="sm ks">Belum ada catatan.</p>') +
      (semuaH.length > histN ? '<button class="btn ghost" type="button" data-a="more" style="margin-top:8px">Tampilkan lebih banyak</button>' : '');
    if ($('#hjm')) maskRupiah($('#hjm'));
  }

  /** Form ubah satu catatan; dipakai di tab Catat dan di rincian anggota. */
  function editForm(h) {
    return '<div class="ed">' +
             '<b class="sm">Ubah ' + (ed.a === 'ep' ? 'kas: ' + esc(h.ket) : (h.t === 'in' ? 'pemasukan lain' : 'pengeluaran')) + '</b>' +
             (ed.a === 'ex' ? '<input id="hkt" value="' + esc(ed.ket) + '" placeholder="Keterangan">' : '') +
             '<div class="row"><input id="htg" type="date" value="' + esc(ed.tgl) + '">' +
               '<input id="hjm" inputmode="numeric" value="' + esc(ed.jml) + '" placeholder="Jumlah (Rp)"></div>' +
             '<div class="row"><button class="btn sm2" data-a="hs" data-id="' + h.id + '">Simpan perubahan</button>' +
               '<button class="btn ghost sm2" data-a="hb" data-id="' + h.id + '">Batal</button></div>' +
             '<p id="hmsg" class="err"></p>' +
           '</div>';
  }
