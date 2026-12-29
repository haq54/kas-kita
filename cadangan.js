/* =========================================================
 * cadangan.js · Cadangan dan pemulihan room (sebelumnya di BAGIAN 4 dan 14.3 app.js, dipindah pada Tahap B1)
 * DATA SAJA: menyusun isi file cadangan, memeriksa file cadangan, membaca isi room, dan menulis pemulihan.
 * Tidak menyentuh DOM, tidak membaca state global, dan tidak menyimpan apa pun antar-pemanggilan: Firestore (fdb), auth, dan data
 * diterima sebagai parameter. app.js tetap memiliki state (dvPulih, DVLIST, CFG, M, P, dst.), pesan di layar, unduhan berkas, dan catatan audit unduhan.
 * pulihkan() MENGUBAH masukannya (menghapus field srv pada log yang belum ada di server), sama seperti sebelum dipindah.
 * Format file tidak berubah: versi 2 (cadangan Host, tidak dapat dipulihkan) dan versi 4 (cadangan Dev); pemulihan menerima versi 3 dan 4.
 * Dimuat dengan <script defer> SEBELUM app.js. Di browser: window.KaskitaCadangan. Di Node: module.exports.
 * ========================================================= */
(function (root) {
  var KOL_ID = ['akun', 'tautMid'];   // identitas: akun (UID -> anggota) dan tautMid (anggota -> UID)
  var KOL = ['members', 'pay', 'exp', 'log', 'cfg', 'iur', 'ipay', 'iexp'];   // 'akses/roles' dibaca/dihapus sebagai dokumen (aturan tidak mengizinkan list)

  /** Cadangan Host (versi 2), disusun dari data yang sedang dimuat di layar. */
  function isiHost(s) {
    return { versi: 2, room: s.room, kode: s.kode, waktu: s.waktu, cfg: s.cfg, fitur: s.fitur, bayar: s.bayar, members: s.members, pay: s.pay, exp: s.exp, log: s.log, iur: s.iur, ipay: s.ipay, iexp: s.iexp };
  }

  /** Baca seluruh isi satu room. */
  function muatRoom(fdb, kode) {
    var root = fdb.collection('groups').doc(kode);
    var KB = KOL.concat(KOL_ID);   // koleksi biasa + koleksi identitas (akun, tautMid)
    return Promise.all([root.get(), root.collection('akses').doc('roles').get(), root.collection('akses').doc('pembuat').get()]
      .concat(KB.map(function (c) { return root.collection(c).get(); }))).then(function (h) {
      var o = { meta: h[0].exists ? h[0].data() : {} };
      o.akses = h[1].exists ? [{ id: 'roles', d: h[1].data() }] : [];
      o.pembuat = h[2].exists ? (h[2].data() || {}).uid || '' : '';   // UID pembuat ada di akses/pembuat, bukan di dokumen room
      KB.forEach(function (c, i) { o[c] = h[i + 3].docs.map(function (d) { return { id: d.id, d: d.data() }; }); });
      return o;
    });
  }
  /** Cadangan Dev (versi 4) dari hasil muatRoom(). */
  function isiRoom(kode, o, waktu) {
    var one = function (c) { return (o[c.n] || []).filter(function (x) { return c.id ? x.id === c.id : true; }); };
    return {
      versi: 4, kode: kode, nama: o.meta.nama || kode, pembuat: o.pembuat || '', dibuat: o.meta.dibuat || 0, waktu: waktu,
      akses: (one({ n: 'akses', id: 'roles' })[0] || {}).d || null,
      cfg: (one({ n: 'cfg', id: 'main' })[0] || {}).d || null,
      bayar: (one({ n: 'cfg', id: 'bayar' })[0] || {}).d || null,
      fitur: (one({ n: 'cfg', id: 'fitur' })[0] || {}).d || null,
      members: o.members, pay: o.pay, exp: o.exp, log: o.log, iur: o.iur, ipay: o.ipay, iexp: o.iexp,
      akun: o.akun, tautMid: o.tautMid
    };
  }

  /** Teks file cadangan -> objek; melempar galat bila bukan cadangan yang bisa dipulihkan. kodeSah = pemeriksa kode room milik app.js. */
  function urai(teks, kodeSah) {
    var d = JSON.parse(teks);
    if ((d.versi !== 3 && d.versi !== 4) || !kodeSah(d.kode) || typeof d.nama !== 'string' || !Array.isArray(d.members)) throw new Error('x');
    return d;
  }

  /** Tulis isi cadangan ke Firestore. Hasil: Promise jumlah dokumen. auth dipakai untuk UID pemanggil (field 'oleh' pada tautMid). */
  function pulihkan(fdb, auth, d) {
    var kode = d.kode, root = fdb.collection('groups').doc(kode);
    return root.collection('log').get().then(function (ls) {
      var ada = {}; ls.docs.forEach(function (x) { ada[x.id] = 1; });
      var ops = [[root, { nama: d.nama, dibuat: d.dibuat }]];   // dokumen room hanya nama dan dibuat (aturan)
      if (d.pembuat) ops.push([root.collection('akses').doc('pembuat'), { uid: d.pembuat }]);
      if (d.akses) ops.push([root.collection('akses').doc('roles'), d.akses]);
      if (d.cfg) ops.push([root.collection('cfg').doc('main'), d.cfg]);
      if (d.bayar) ops.push([root.collection('cfg').doc('bayar'), d.bayar]);
      if (d.fitur) ops.push([root.collection('cfg').doc('fitur'), d.fitur]);
      ['members', 'pay', 'exp', 'iur', 'ipay', 'iexp'].forEach(function (c) { (d[c] || []).forEach(function (x) { ops.push([root.collection(c).doc(x.id), x.d]); }); });
      (d.log || []).forEach(function (x) { if (!ada[x.id]) delete x.d.srv; ops.push([root.collection('log').doc(x.id), x.d]); });
      ops.push([fdb.collection('audit').doc(), { ts: Date.now(), kode: kode, nama: d.nama, aksi: 'Pulihkan room', ket: d.members.length + ' anggota' }]);
      var p = Promise.resolve();
      for (var i = 0; i < ops.length; i += 400) {
        (function (potong) {
          p = p.then(function () { var bt = fdb.batch(); potong.forEach(function (o) { bt.set(o[0], o[1]); }); return bt.commit(); });
        })(ops.slice(i, i + 400));
      }
      // Identitas dipulihkan SETELAH anggota ada. Aturan tautMid memakai existsAfter(akun): pasangan akun+tautMid harus satu batch.
      // 'oleh' diganti UID Dev karena aturan mewajibkan oleh == pemanggil. Hanya akun terverifikasi yang punya tautMid.
      var tm = {}; (d.tautMid || []).forEach(function (x) { tm[x.id] = x.d; });
      var pasang = [], tanpa = [];
      (d.akun || []).forEach(function (a) {
        var t = a.d && a.d.status === 'terverifikasi' && a.d.mid && tm[a.d.mid] && tm[a.d.mid].uid === a.id ? tm[a.d.mid] : null;
        if (t) pasang.push([[root.collection('akun').doc(a.id), a.d], [root.collection('tautMid').doc(a.d.mid), { uid: t.uid, ts: t.ts, oleh: auth.currentUser.uid }]]);
        else tanpa.push([root.collection('akun').doc(a.id), a.d]);
      });
      for (var j = 0; j < pasang.length; j += 100) {
        (function (potong) {
          p = p.then(function () { var bt = fdb.batch(); potong.forEach(function (pr) { pr.forEach(function (o) { bt.set(o[0], o[1]); }); }); return bt.commit(); });
        })(pasang.slice(j, j + 100));
      }
      p = p.then(function () {
        var q = Promise.resolve();
        for (var k = 0; k < tanpa.length; k += 400) {
          (function (potong) { q = q.then(function () { var b2 = fdb.batch(); potong.forEach(function (o) { b2.set(o[0], o[1]); }); return b2.commit(); }); })(tanpa.slice(k, k + 400));
        }
        return q;
      });
      return p.then(function () { return ops.length + pasang.length * 2 + tanpa.length; });
    });
  }

  var api = { KOL: KOL, KOL_ID: KOL_ID, isiHost: isiHost, muatRoom: muatRoom, isiRoom: isiRoom, urai: urai, pulihkan: pulihkan };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.KaskitaCadangan = api;
})(typeof self !== 'undefined' ? self : this);
