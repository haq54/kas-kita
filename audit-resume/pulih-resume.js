  /* RANCANGAN EKSPERIMEN (bukan kode produksi). Pengganti pulihRoom() yang bisa dilanjutkan:
   * periksa relasi di FILE -> baca semua -> tolak bila ada dokumen BEDA atau TAMBAHAN -> tulis hanya yang BELUM ADA, lewat transaksi -> baca ulang. */
  function pulihRoom() {
    var d = dvPulih, pm = $('#dvPm');
    if (!d || !pm) return;
    /* Cakupan pemeriksaan: semua koleksi room di firestore.rules, plus SEMUA dokumen klaim/{mid}/bukti untuk tiap anggota di file
     * (ID apa pun): bukti yang tertinggal di sana membuat klaim anggota itu ditolak Rules. TIDAK diperiksa: klaimArsip/{aid}/bukti
     * tanpa induk (aid tidak diketahui; klaim baru memakai aid acak baru) dan klaim/{mid}/bukti untuk mid di luar file. */
    var UKURAN = 10, KOL_R = ['cfg', 'members', 'pay', 'exp', 'log', 'iur', 'ipay', 'iexp', 'akun', 'tautMid', 'klaim', 'klaimArsip', 'logPelaku'];
    var kode = d.kode, root = fdb.collection('groups').doc(kode), SERVER = { source: 'server' };
    var jumlahRencana = 0, sudahAda = 0, mulaiTulis = false, refAudit = fdb.collection('audit').doc();   // satu ID audit per percobaan

    /* Relasi akun <-> tautMid di file, dua arah, diperiksa sebelum membaca atau menulis apa pun. */
    function periksaFile() {
      var salah = [], anggota = new Map(), akun = new Map(), taut = new Map();
      function indeks(daftar, peta, nama) {
        (daftar || []).forEach(function (x) { if (peta.has(x.id)) salah.push(nama + '/' + x.id + ': ganda'); peta.set(x.id, x.d || {}); });
      }
      indeks(d.members, anggota, 'members'); indeks(d.akun, akun, 'akun'); indeks(d.tautMid, taut, 'tautMid');
      taut.forEach(function (t, mid) {
        var a = akun.get(t.uid), p = 'tautMid/' + mid + ': ';
        if (!a) salah.push(p + 'akun ' + t.uid + ' tidak ada');
        else if (a.status !== 'terverifikasi') salah.push(p + 'akun ' + t.uid + ' belum terverifikasi');
        else if (a.mid !== mid) salah.push(p + 'akun ' + t.uid + ' menunjuk anggota ' + a.mid);
        if (!anggota.has(mid)) salah.push(p + 'anggota tidak ada');
      });
      akun.forEach(function (a, uid) {
        var p = 'akun/' + uid + ': ';
        if (a.uid !== uid) salah.push(p + 'field uid berbeda');
        if (a.status !== 'terverifikasi') return;
        if (!a.mid || !taut.has(a.mid)) salah.push(p + 'terverifikasi tanpa tautMid');
        else if (taut.get(a.mid).uid !== uid) salah.push(p + 'tautMid ' + a.mid + ' milik uid lain');
      });
      return salah;
    }
    var cacat = periksaFile();
    if (cacat.length) {
      pm.className = 'err';
      pm.textContent = 'File cadangan tidak utuh: ' + cacat.length + ' relasi bermasalah. Tidak ada yang ditulis. ' + cacat.slice(0, 3).join('; ');
      return;
    }
    pm.className = 'sm'; pm.textContent = 'Memeriksa…';

    function baku(v) {
      return JSON.stringify(v, function (k, x) {
        return x && typeof x === 'object' && !Array.isArray(x) ? Object.keys(x).sort().reduce(function (a, n) { a[n] = x[n]; return a; }, {}) : x;
      });
    }
    /* Identik = sama persis, kecuali log.srv (jam server, tidak bisa dipulihkan). tautMid.oleh hanya boleh salah satu dari dua:
     * penyetuju asli (dari cadangan) atau UID pemulih (hasil pemulihan sebelumnya). */
    function sama(o, lama) {
      var a = Object.assign({}, lama), b = Object.assign({}, o.data);
      if (o.jenis === 'log') { delete a.srv; delete b.srv; }
      if (o.jenis === 'tautMid') {
        if (a.oleh !== b.oleh && a.oleh !== o.olehAsli) return false;
        delete a.oleh; delete b.oleh;
      }
      return baku(a) === baku(b);
    }
    function item(jenis, ref, data) { return { jenis: jenis, ref: ref, data: data }; }
    function susun() {
      var dasar = [item('room', root, { nama: d.nama, dibuat: d.dibuat })];
      if (d.pembuat) dasar.push(item('akses', root.collection('akses').doc('pembuat'), { uid: d.pembuat }));
      if (d.akses) dasar.push(item('akses', root.collection('akses').doc('roles'), d.akses));
      ['main', 'bayar', 'fitur'].forEach(function (id) { var v = id === 'main' ? d.cfg : d[id]; if (v) dasar.push(item('cfg', root.collection('cfg').doc(id), v)); });
      ['members', 'pay', 'exp', 'iur', 'ipay', 'iexp'].forEach(function (c) { (d[c] || []).forEach(function (x) { dasar.push(item(c, root.collection(c).doc(x.id), x.d)); }); });
      (d.log || []).forEach(function (x) { var v = Object.assign({}, x.d); delete v.srv; dasar.push(item('log', root.collection('log').doc(x.id), v)); });
      var tm = {}; (d.tautMid || []).forEach(function (x) { tm[x.id] = x.d; });
      var pasang = [], tanpa = [];
      (d.akun || []).forEach(function (a) {
        var t = a.d && a.d.status === 'terverifikasi' && a.d.mid && tm[a.d.mid] && tm[a.d.mid].uid === a.id ? tm[a.d.mid] : null;
        var ia = item('akun', root.collection('akun').doc(a.id), a.d);
        if (t) {
          var it = item('tautMid', root.collection('tautMid').doc(a.d.mid), { uid: t.uid, ts: t.ts, oleh: auth.currentUser.uid });
          it.olehAsli = t.oleh;
          pasang.push([ia, it]);
        }
        else tanpa.push(ia);
      });
      return { dasar: dasar, pasang: pasang, tanpa: tanpa };
    }
    /* Peta path -> data untuk semua yang sekarang ada di room. */
    function bacaRoom() {
      var ada = {};
      var satu = [root, root.collection('akses').doc('pembuat'), root.collection('akses').doc('roles')].map(function (r) {
        return r.get(SERVER).then(function (s) { if (s.exists) ada[r.path] = s.data(); });
      });
      var banyak = KOL_R.map(function (c) { return root.collection(c).get(SERVER).then(function (s) { s.docs.forEach(function (x) { ada[x.ref.path] = x.data(); }); }); });
      var bukti = (d.members || []).map(function (m) {
        return root.collection('klaim').doc(m.id).collection('bukti').get(SERVER).then(function (s) { s.docs.forEach(function (x) { ada[x.ref.path] = x.data(); }); });
      });
      return Promise.all(satu.concat(banyak, bukti)).then(function () { return ada; });
    }
    function nilai(rencana, ada) {
      var h = { beda: [], tambahan: [], dasar: [], pasang: [], tanpa: [], ada: 0 }, dikenal = {};
      function cek(o) {
        dikenal[o.ref.path] = 1;
        if (!(o.ref.path in ada)) return true;
        if (sama(o, ada[o.ref.path])) h.ada++; else h.beda.push(o.ref.path);
        return false;
      }
      h.dasar = rencana.dasar.filter(cek);
      h.tanpa = rencana.tanpa.filter(cek);
      rencana.pasang.forEach(function (pr) {
        var kurang = pr.filter(cek);
        // tautMid ada tetapi akunnya tidak: bukan hasil pemulihan (keduanya selalu satu transaksi, akun dulu)
        if (kurang.length === 1 && kurang[0].jenis === 'akun') h.beda.push(pr[1].ref.path + ' (tanpa akun)');
        if (kurang.length) h.pasang.push(kurang);
      });
      Object.keys(ada).forEach(function (p) { if (!dikenal[p]) h.tambahan.push(p); });
      h.tambahan.sort(function (a, b) { return (b.indexOf('/bukti/') > 0) - (a.indexOf('/bukti/') > 0); });   // bukti tertinggal disebut lebih dulu
      return h;
    }
    function konflik(beda, tambahan) { var e = new Error('konflik'); e.konflik = { beda: beda, tambahan: tambahan }; return e; }
    /* Satu transaksi: baca ulang tiap sasaran (termasuk dokumen audit), buat hanya yang belum ada, batalkan bila ada yang beda. */
    function tulis(potong, pakaiAudit) {
      return fdb.runTransaction(function (tx) {
        var baca = potong.map(function (o) { return tx.get(o.ref); });
        if (pakaiAudit) baca.push(tx.get(refAudit));
        return Promise.all(baca).then(function (snaps) {
          var beda = [];
          potong.forEach(function (o, i) {
            if (!snaps[i].exists) { mulaiTulis = true; tx.set(o.ref, o.data); }
            else if (!sama(o, snaps[i].data())) beda.push(o.ref.path);
          });
          if (beda.length) throw konflik(beda, []);
          if (pakaiAudit && !snaps[potong.length].exists) tx.set(refAudit, { ts: Date.now(), kode: kode, nama: d.nama, aksi: 'Pulihkan room', ket: d.members.length + ' anggota' });
        });
      });
    }

    var rencana = susun();
    bacaRoom().then(function (ada) {
      var h = nilai(rencana, ada);
      if (h.beda.length || h.tambahan.length) throw konflik(h.beda, h.tambahan);
      sudahAda = h.ada;
      // Dihitung dari keadaan awal, bukan dari respons commit (respons bisa hilang lalu transaksi diulang SDK).
      jumlahRencana = rencana.dasar.length + rencana.tanpa.length + rencana.pasang.reduce(function (n, pr) { return n + pr.length; }, 0);
      pm.textContent = 'Memulihkan…';
      var potongan = [], i;
      for (i = 0; i < h.dasar.length; i += 400) potongan.push(h.dasar.slice(i, i + 400));
      for (i = 0; i < h.pasang.length; i += UKURAN) potongan.push([].concat.apply([], h.pasang.slice(i, i + UKURAN)));
      for (i = 0; i < h.tanpa.length; i += 400) potongan.push(h.tanpa.slice(i, i + 400));
      return potongan.reduce(function (p, potong, n) { return p.then(function () { return tulis(potong, n === 0); }); }, Promise.resolve());
    }).then(bacaRoom).then(function (ada) {
      var h = nilai(rencana, ada);
      if (h.beda.length || h.tambahan.length) throw konflik(h.beda, h.tambahan);
      if (h.dasar.length || h.pasang.length || h.tanpa.length) throw new Error('belum lengkap');
      simpanRoom(kode, d.nama);
      if (!(DVLIST || []).some(function (r) { return r.kode === kode; })) { DVLIST = (DVLIST || []).concat([{ kode: kode, nama: d.nama, uid: d.pembuat || '', label: (d.akses && d.akses.label && d.akses.label[d.pembuat]) || '' }]); }
      dvGrup[d.pembuat || '-'] = true;
      delete dvInfo[kode]; dvPulih = null;
      tampilSemuaRoom(); muatAudit();
      var el = $('#dvPm'); if (el) { el.className = 'ok'; el.textContent = 'Room ' + kode + ' lengkap: ' + (jumlahRencana - sudahAda) + ' dipulihkan, ' + sudahAda + ' sudah ada.'; }
    }).catch(function (e) {
      var el = $('#dvPm'); if (!el) return;
      el.className = 'err';
      if (e && e.konflik) {
        el.textContent = 'Konflik: ' + e.konflik.beda.length + ' beda, ' + e.konflik.tambahan.length + ' tambahan. Tidak ada yang ditimpa' +
          (mulaiTulis ? ' (sebagian dokumen mungkin sudah tersimpan sebelum konflik muncul)' : '') + '. ' + e.konflik.beda.concat(e.konflik.tambahan).slice(0, 3).join(', ');
      } else {
        el.textContent = 'Pemulihan belum selesai (' + ((e && e.code) || 'galat') + '). Tekan Pulihkan lagi untuk melanjutkan.';
      }
    });
  }

