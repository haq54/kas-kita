/* =========================================================
 * catat.js · Render riwayat dan opsi anggota tab Catat (sebelumnya bagian dari fCatat/editForm di BAGIAN 10 app.js, dipindah pada Tahap E1c)
 * FUNGSI RENDER MURNI: opsiAnggota(c), riwayat(c), editForm(c, h) mengembalikan string HTML. Tanpa DOM, tanpa state global,
 * tanpa state antar-pemanggilan, dan tidak mengubah masukan (c.D, c.P, c.X, c.M, c.ed tetap sama).
 * Masukan lewat c (snapshot baca-saja dari app.js): D, P, X, M, ed (catatan yang sedang diubah), armed, histN, dan fungsi bantu milik app.js:
 *   isAktif, urut, atrKode, teksKode, terbaru, esc, rp.
 * Tetap di app.js: seluruh state, pembacaan/penulisan isian DOM (#pm, #hist, #htg, #hjm, #hkt), penyimpanan ketikan ke ed, maskRupiah,
 *   penangan klik, simpanUbah, tambahIuran, tambahLain, tambahPengeluaran (operasi Firestore, opId) dan fCatatI.
 * Badan fungsi dipindah apa adanya (nama lokal sama dengan nama lama; dijaga golden master, tes 22).
 * Dimuat dengan <script defer> SEBELUM app.js. Di browser: window.KaskitaCatat. Di Node: module.exports.
 * ========================================================= */
(function (root) {
  function opsiAnggota(c) {
    var D = c.D, isAktif = c.isAktif, urut = c.urut, esc = c.esc, atrKode = c.atrKode, teksKode = c.teksKode, rp = c.rp;
    var aktif = D.filter(isAktif).sort(urut);

    return '<option value="">Pilih anggota</option>' + aktif.map(function (m) {
      return '<option value="' + m.id + '" data-lbl="' + esc(m.nama) + '"' + atrKode(m) + (m.kurang > 0 ? ' data-tag="kurang ' + rp(m.kurang) + '"' : ' data-tag="lunas"') + '>' + esc(m.nama) + teksKode(m) +
             (m.kurang > 0 ? ' - kurang ' + rp(m.kurang) : '') + '</option>';
    }).join('');
  }

  function riwayat(c) {
    var P = c.P, X = c.X, M = c.M, ed = c.ed, armed = c.armed, histN = c.histN, terbaru = c.terbaru, esc = c.esc, rp = c.rp;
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

    return (H.map(function (h) {
      if (ed && ed.id === h.id && ed.a === h.e) return editForm(c, h);
      return '<div class="pv hv"><span>' + esc(h.tgl) + '</span><span>' + esc(h.ket) + '</span>' +
             '<span class="mono ' + h.t + '">' + (h.t === 'in' ? '+' : '-') + rp(h.j) + '</span>' +
             '<span class="acts">' +
               (h.e ? '<button class="btn ghost sm2" data-a="' + h.e + '" data-id="' + h.id + '">Ubah</button>' : '') +
               '<button class="btn ghost sm2 del" data-a="' + h.a + '" data-id="' + h.id + '">' +
                 (armed === h.a + h.id ? 'Yakin?' : 'Hapus') + '</button>' +
             '</span></div>';
    }).join('') || '<p class="sm ks">Belum ada catatan.</p>') +
      (semuaH.length > histN ? '<button class="btn ghost" type="button" data-a="more" style="margin-top:8px">Tampilkan lebih banyak</button>' : '');
  }

  /** Form ubah satu catatan; dipakai di tab Catat dan di rincian anggota. */
  function editForm(c, h) {
    var ed = c.ed, esc = c.esc;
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

  var api = { opsiAnggota: opsiAnggota, riwayat: riwayat, editForm: editForm };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.KaskitaCatat = api;
})(typeof window !== 'undefined' ? window : this);
