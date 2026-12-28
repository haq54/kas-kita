/* AUDIT BACA-SAJA P1-2: relasi akun/tautMid/anggota yang putus dan foto bukti tanpa induk. HANYA memanggil get(); tidak menulis apa pun.
 * Cara pakai: buka aplikasi, masuk sebagai Dev, buka konsol peramban, tempel SELURUH isi berkas ini, Enter. Hasil = objek JSON.
 * Biaya: kira-kira satu baca per dokumen akun, tautMid, anggota, klaim, arsip, dan riwayat, plus minimal satu baca per anggota.
 * Tidak bisa ditemukan dari klien: bukti di bawah anggota/arsip yang tidak meninggalkan jejak sama sekali, dan room yang dokumen induknya sudah dihapus. */
(async function () {
  var db = firebase.firestore(), S = { source: 'server' };
  var hasil = { waktu: new Date().toISOString(), jumlahRoom: 0, dokumenDibaca: 0, temuan: [], gagal: [] };
  async function ambil(q) { var s = await q.get(S); var d = s.docs || (s.exists ? [s] : []); hasil.dokumenDibaca += Math.max(1, d.length); return d; }
  var rooms = await ambil(db.collection('groups'));
  hasil.jumlahRoom = rooms.length;
  for (var r = 0; r < rooms.length; r++) {
    var kode = rooms[r].id, root = db.collection('groups').doc(kode);
    var lapor = function (jenis, path) { hasil.temuan.push({ room: kode, jenis: jenis, path: path }); };
    try {
      var peta = async function (c) { var m = new Map(); (await ambil(root.collection(c))).forEach(function (x) { m.set(x.id, x.data()); }); return m; };
      var akun = await peta('akun'), taut = await peta('tautMid'), anggota = await peta('members'), klaim = await peta('klaim'), arsip = await peta('klaimArsip'), log = await peta('log');
      taut.forEach(function (t, mid) {
        var a = akun.get(t.uid);
        if (!anggota.has(mid)) lapor('tautMid-tanpa-anggota', 'tautMid/' + mid);
        if (!a) lapor('tautMid-tanpa-akun', 'tautMid/' + mid);
        else if (a.status !== 'terverifikasi' || a.mid !== mid) lapor('tautMid-tidak-cocok-dengan-akun', 'tautMid/' + mid);
      });
      var mids = new Set([].concat(Array.from(anggota.keys()), Array.from(taut.keys()))), aids = [];
      akun.forEach(function (a, uid) {
        if (a.mid) mids.add(a.mid);
        if (a.status !== 'terverifikasi') return;
        if (!a.mid || !anggota.has(a.mid)) lapor('akun-tanpa-anggota', 'akun/' + uid);
        if (!a.mid || !taut.has(a.mid) || taut.get(a.mid).uid !== uid) lapor('akun-tanpa-tautMid', 'akun/' + uid);
      });
      log.forEach(function (x, id) { var m = /^a-(.+)-[A-Za-z0-9]{20}$/.exec(id); if (m) { mids.add(m[1]); aids.push(id); } });   // id riwayat klaim = aid arsipnya
      var cek = async function (induk, id, jenis) {
        (await ambil(root.collection(induk).doc(id).collection('bukti'))).forEach(function (b) { lapor(jenis, induk + '/' + id + '/bukti/' + b.id); });
      };
      for (var mid of mids) if (!klaim.has(mid)) await cek('klaim', mid, 'bukti-klaim-tanpa-induk');
      for (var i = 0; i < aids.length; i++) if (!arsip.has(aids[i])) await cek('klaimArsip', aids[i], 'bukti-arsip-tanpa-induk');
    } catch (e) { hasil.gagal.push({ room: kode, galat: e.code || e.message }); }
  }
  console.log(JSON.stringify(hasil, null, 2));
  return hasil;
})()
