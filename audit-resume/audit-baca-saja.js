/* AUDIT BACA-SAJA P1-2: relasi akun/tautMid/anggota/klaim yang putus dan foto bukti tanpa induk. Hanya memanggil get().
 *
 * JANGAN dijalankan di produksi tanpa persetujuan pemilik proyek.
 *
 * SEBELUM MENEMPEL
 * - Pakai komputer (butuh konsol peramban), di JENDELA PRIVAT/PENYAMARAN, lalu tutup jendelanya sesudah selesai.
 * - Buka aplikasi TANPA kode room di alamat (tanpa ?r=...) dan masuk sebagai Dev. Jangan membuka room mana pun:
 *   saat Dev membuka room, APLIKASI menulis catatan audit "Masuk room" (itu tulisan aplikasi, bukan skrip ini).
 * - Lakukan saat aplikasi sepi. Audit dibaca bertahap, BUKAN snapshot atomik. Yang berubah selama diperiksa ditandai
 *   "tidak_konklusif"; ulangi untuk memastikan.
 * - Ini BUKAN backup dan tidak memperbaiki apa pun.
 *
 * CARA PAKAI: tempel seluruh berkas, Enter (belum ada yang dibaca), lalu:
 *   await auditP12.satuRoom('KODEROOM')                      // pilihan awal, satu room
 *   await auditP12.semuaRoom({ setuju: 'SEMUA ROOM' })       // semua room, harus disebut eksplisit
 *   opsi tambahan: { batasBaca: 5000 }                       // berhenti bila perkiraan baca melewati batas
 *   auditP12.asli('A1')                                      // nilai asli sebuah label, hanya di memori; JANGAN dibagikan
 *
 * YANG BOLEH DIBAGIKAN: hanya objek hasil (kode room, UID, ID anggota, aid sudah disamarkan). Jangan bagikan tangkapan
 * layar konsol yang berisi kode room atau hasil asli(), dan jangan bagikan isi tab Network.
 *
 * BIAYA: satu baca per dokumen (koleksi kosong tetap 1) untuk room, akun, tautMid, members, klaim, klaimArsip, log;
 * satu query bukti per ID anggota tanpa klaim dan per aid tanpa arsip (termasuk aid klaim yang masih menunggu);
 * satu baca per dokumen yang dibaca ulang untuk memastikan temuan. Jumlahnya baru diketahui sambil berjalan.
 *
 * TIDAK BISA DITEMUKAN: bukti di bawah anggota/arsip yang tidak meninggalkan jejak ID sama sekali; room terhapus
 * pada mode semua room (mode satu room bisa, bila kodenya diketahui); koleksi kas (pay, exp, iuran) tidak diperiksa. */
(function () {
  'use strict';
  var PROYEK = 'kas-kelas-b3e65';
  var DEV = 'bjA3cKodmmfTmgh7tjWPdQoLmKb2';   // sama dengan dev() di firestore.rules
  var SERVER = { source: 'server' };
  var petaTerakhir = {};

  function henti(pesan) { var e = new Error('DIHENTIKAN: ' + pesan + ' Tidak ada data yang dibaca.'); e.aman = true; return e; }
  function kodeGalat(e) {
    if (e && e.anggaran) return 'batas-baca';
    var c = e && e.code;
    return typeof c === 'string' && /^[a-z\/-]{2,40}$/.test(c) ? c : 'galat';   // pesan asli tidak pernah dipakai: bisa memuat path
  }
  function penjaga() {
    var opsi;
    try { opsi = firebase.app().options; } catch (e) { throw henti('aplikasi Firebase belum dimuat.'); }
    if (!opsi || opsi.projectId !== PROYEK) throw henti('proyek Firebase bukan ' + PROYEK + '.');
    var u = firebase.auth().currentUser;
    if (!u || u.uid !== DEV) throw henti('akun yang masuk bukan Dev (atau belum masuk).');
    return u;
  }
  /* Instance terpisah: cache hanya di memori, sehingga hasil baca tidak masuk IndexedDB seperti pada instance aplikasi. */
  async function siapkan(u) {
    var app = firebase.initializeApp(firebase.app().options, 'audit-p12-' + Date.now());
    try {
      var auth = firebase.auth(app);
      await auth.setPersistence(firebase.auth.Auth.Persistence.NONE);
      await auth.updateCurrentUser(u);
      if (!auth.currentUser || auth.currentUser.uid !== DEV) throw new Error('uid');
      return { db: firebase.firestore(app), tutup: async function () { try { await auth.signOut(); await app.delete(); } catch (e) {} } };
    } catch (e) {
      try { await app.delete(); } catch (x) {}
      throw henti('sesi audit terpisah tidak bisa dibuat (' + kodeGalat(e) + ').');
    }
  }

  function pembaca(batas) {
    var n = { query: 0, queryGagal: 0, dokumen: 0, perkiraanBaca: 0 };
    function lewat() { var e = new Error('batas'); e.anggaran = true; return e; }
    async function jalankan(fn) {
      if (batas - n.perkiraanBaca < 1) throw lewat();
      n.query++;
      try { return await fn(batas - n.perkiraanBaca); } catch (e) { n.queryGagal++; throw e; }
    }
    return {
      n: n,
      koleksi: async function (ref) {
        var sisa, s = await jalankan(function (x) { sisa = x; return ref.limit(x + 1).get(SERVER); });
        n.dokumen += s.docs.length; n.perkiraanBaca += Math.max(1, s.docs.length);
        if (s.docs.length > sisa) throw lewat();
        return new Map(s.docs.map(function (d) { return [d.id, d.data() || {}]; }));
      },
      satu: async function (ref) {
        var s = await jalankan(function () { return ref.get(SERVER); });
        n.dokumen += s.exists ? 1 : 0; n.perkiraanBaca += 1;
        return { ada: s.exists, data: s.exists ? s.data() || {} : null };
      }
    };
  }

  function penyamar() {
    var peta = {}, balik = {}, hitung = {};
    function label(awalan, asli, ruang) {   // ruang: label yang hanya bermakna di dalam satu room
      var k = awalan + '|' + (ruang || '') + '|' + asli;
      if (!peta[k]) { hitung[awalan] = (hitung[awalan] || 0) + 1; peta[k] = awalan + hitung[awalan]; balik[peta[k]] = asli; }
      return peta[k];
    }
    petaTerakhir = balik;
    return label;
  }

  function baku(v) {
    return JSON.stringify(v, function (k, x) {
      return x && typeof x === 'object' && !Array.isArray(x) ? Object.keys(x).sort().reduce(function (a, m) { a[m] = x[m]; return a; }, {}) : x;
    });
  }
  function idSah(x) { return typeof x === 'string' && x.length > 0 && x.indexOf('/') < 0; }

  /* Satu masalah = satu kejadian: temuan yang berbagi anggota atau akun digabung. */
  function kelompokkan(temuan, label, R) {
    var induk = {};
    function akar(x) { if (induk[x] === undefined) induk[x] = x; while (induk[x] !== x) x = induk[x]; return x; }
    temuan.forEach(function (t) { t.kait.slice(1).forEach(function (k) { induk[akar(k)] = akar(t.kait[0]); }); akar(t.kait[0]); });
    var grup = new Map();
    temuan.forEach(function (t) { var a = akar(t.kait[0]); if (!grup.has(a)) grup.set(a, []); grup.get(a).push(t); });
    return Array.from(grup.values()).map(function (isi) {
      var anggota = new Set(), akun = new Set();
      isi.forEach(function (t) { t.kait.forEach(function (k) { if (k[0] === 'a') anggota.add(label('A', k.slice(2), R)); if (k[0] === 'u') akun.add(label('U', k.slice(2))); }); });
      return {
        kejadian: label('K', isi[0].kait[0], R),
        status: isi.some(function (t) { return t.hasil.status === 'terkonfirmasi'; }) ? 'terkonfirmasi' : 'tidak_konklusif',
        anggota: Array.from(anggota), akun: Array.from(akun), temuan: isi.map(function (t) { return t.hasil; })
      };
    });
  }

  async function periksaRoom(db, baca, kode, label, opsi) {
    var R = label('R', kode), root = db.collection('groups').doc(kode);
    var hasil = { room: R, status: 'lengkap', dokumenRoom: null, gagal: [], kejadian: [] };
    function gagal(tahap, e) { hasil.gagal.push({ tahap: tahap, kode: kodeGalat(e) }); if (hasil.status === 'lengkap') hasil.status = 'tidak_lengkap'; }

    /* Tahap 1: dokumen room dan enam koleksi. Satu saja gagal = room ini TIDAK diperiksa (bukan nihil). */
    var tahap = 'room', isi = {}, KOL = ['akun', 'tautMid', 'members', 'klaim', 'klaimArsip', 'log'];
    try {
      hasil.dokumenRoom = (await baca.satu(root)).ada;
      for (var i = 0; i < KOL.length; i++) { tahap = KOL[i]; isi[tahap] = await baca.koleksi(root.collection(tahap)); }
    } catch (e) { gagal(tahap, e); hasil.status = 'gagal'; hasil.kejadian = null; return hasil; }
    if (!hasil.dokumenRoom && KOL.every(function (c) { return !isi[c].size; })) {
      hasil.status = 'tidak_ditemukan'; hasil.kejadian = null; return hasil;   // kode salah ketik tidak boleh terbaca "bersih"
    }
    var akun = isi.akun, taut = isi.tautMid, anggota = isi.members, klaim = isi.klaim, arsip = isi.klaimArsip;

    var kandidat = [], sudah = new Set();
    /* dok = [path, ada saat tahap awal, data saat tahap awal] dari SEMUA dokumen yang menentukan temuan itu. */
    function calon(jenis, tampil, kait, dok) {
      var k = jenis + '|' + dok[0][0];
      if (!sudah.has(k)) { sudah.add(k); kandidat.push({ jenis: jenis, tampil: tampil, kait: kait, dok: dok }); }
    }
    function dariPeta(nama, peta, id) { return [nama + '/' + id, peta.has(id), peta.has(id) ? peta.get(id) : null]; }
    function A(mid) { return 'a:' + mid; }
    function U(uid) { return 'u:' + uid; }

    taut.forEach(function (t, mid) {
      var uid = idSah(t.uid) ? t.uid : null, a = uid ? akun.get(uid) : undefined;
      var kait = [A(mid)].concat(uid ? [U(uid)] : []), sendiri = dariPeta('tautMid', taut, mid), pasangan = uid ? [dariPeta('akun', akun, uid)] : [];
      var tampil = function () { return 'tautMid/' + label('A', mid, R); };
      if (!anggota.has(mid)) calon('tautMid-tanpa-anggota', tampil, kait, [sendiri, dariPeta('members', anggota, mid)]);
      if (!a) calon('tautMid-tanpa-akun', tampil, kait, [sendiri].concat(pasangan));
      else if (a.status !== 'terverifikasi' || a.mid !== mid) calon('tautMid-tidak-cocok-dengan-akun', tampil, kait, [sendiri].concat(pasangan));
    });
    akun.forEach(function (a, uid) {
      if (a.status !== 'terverifikasi') return;
      var mid = idSah(a.mid) ? a.mid : null, sendiri = dariPeta('akun', akun, uid), kait = [U(uid)].concat(mid ? [A(mid)] : []);
      var tampil = function () { return 'akun/' + label('U', uid); };
      if (!mid || !anggota.has(mid)) calon('akun-tanpa-anggota', tampil, kait, [sendiri].concat(mid ? [dariPeta('members', anggota, mid)] : []));
      if (!mid || !taut.has(mid) || taut.get(mid).uid !== uid) calon('akun-tanpa-tautMid', tampil, kait, [sendiri].concat(mid ? [dariPeta('tautMid', taut, mid)] : []));
    });
    klaim.forEach(function (c, mid) {
      if (anggota.has(mid)) return;
      calon('klaim-tanpa-anggota', function () { return 'klaim/' + label('A', mid, R); }, [A(mid)].concat(idSah(c.uid) ? [U(c.uid)] : []),
        [dariPeta('klaim', klaim, mid), dariPeta('members', anggota, mid)]);
    });

    /* Tahap 2: bukti tanpa induk. ID induk yang diketahui: anggota, tautan, akun, arsip, riwayat, dan klaim menunggu. */
    var mids = new Set(), aids = new Map();   // aid -> mid (bila diketahui)
    [anggota, taut].forEach(function (m) { m.forEach(function (v, id) { mids.add(id); }); });
    akun.forEach(function (a) { if (idSah(a.mid)) mids.add(a.mid); });
    arsip.forEach(function (x) { if (idSah(x.mid)) mids.add(x.mid); });
    isi.log.forEach(function (x, id) { var m = /^a-(.+)-[A-Za-z0-9]{20}$/.exec(id); if (m && idSah(m[1])) { mids.add(m[1]); aids.set(id, m[1]); } });
    klaim.forEach(function (c, mid) { if (idSah(c.aid)) aids.set(c.aid, mid); });
    var cekKlaim = Array.from(mids).filter(function (m) { return !klaim.has(m); });
    var cekArsip = Array.from(aids.keys()).filter(function (a) { return !arsip.has(a); });
    var info = { room: R, queryBuktiKlaim: cekKlaim.length, queryBuktiArsip: cekArsip.length, temuanAwal: kandidat.length, perkiraanBacaSejauhIni: baca.n.perkiraanBaca };
    console.log('[auditP12] tahap 2 ' + JSON.stringify(info));
    if (opsi.padaTahap) await opsi.padaTahap('bukti', info);

    async function cekBukti(induk, id, jenis, kait, namaLabel) {
      (await baca.koleksi(root.collection(induk).doc(id).collection('bukti'))).forEach(function (v, b) {
        calon(jenis, function () { return induk + '/' + label(namaLabel, id, R) + '/bukti/' + (b === 'foto' ? 'foto' : label('B', b, R)); }, kait,
          [[induk + '/' + id + '/bukti/' + b, true, undefined], [induk + '/' + id, false, null]]);   // undefined: isi foto tidak dibandingkan
      });
    }
    var daftar = cekKlaim.map(function (m) { return ['klaim', m, 'bukti-klaim-tanpa-induk', [A(m)], 'A', 'bukti-klaim']; })
      .concat(cekArsip.map(function (a) { return ['klaimArsip', a, 'bukti-arsip-tanpa-induk', [A(aids.get(a))], 'AR', 'bukti-arsip']; }));
    for (var j = 0; j < daftar.length; j++) {
      var d = daftar[j];
      try { await cekBukti(d[0], d[1], d[2], d[3], d[4]); }
      catch (e) { gagal(d[5], e); if (e && e.anggaran) break; }
    }

    /* Tahap 3: baca ulang. Dokumen yang sama cukup sekali; semua pembacaan ulang terjadi sesudah tahap 1 dan 2. */
    var ulang = new Map();
    for (var x = 0; x < kandidat.length; x++) {
      var c = kandidat[x], status = 'terkonfirmasi', alasan = null;
      try {
        for (var y = 0; y < c.dok.length; y++) {
          var path = c.dok[y][0], seg = path.split('/');
          if (!ulang.has(path)) {
            var ref = root.collection(seg[0]).doc(seg[1]);
            if (seg.length === 4) ref = ref.collection(seg[2]).doc(seg[3]);
            ulang.set(path, await baca.satu(ref));
          }
          var kini = ulang.get(path);
          if (kini.ada !== c.dok[y][1] || (c.dok[y][2] !== undefined && baku(kini.data) !== baku(c.dok[y][2]))) { status = 'tidak_konklusif'; alasan = 'berubah selama pemeriksaan'; }
        }
      } catch (e) { status = 'tidak_konklusif'; alasan = 'baca ulang gagal'; gagal('baca-ulang', e); }
      var t = { jenis: c.jenis, status: status, path: c.tampil() };
      if (alasan) t.alasan = alasan;
      c.hasil = t;
    }
    hasil.kejadian = kelompokkan(kandidat, label, R);
    return hasil;
  }

  async function audit(mode, kode, opsi) {
    var batas = opsi.batasBaca === undefined ? (mode === 'satu' ? 3000 : 10000) : opsi.batasBaca;
    if (!(batas >= 1 && Math.floor(batas) === batas)) throw henti('batasBaca harus bilangan bulat positif.');
    var u = penjaga(), sesi = await siapkan(u);
    var label = penyamar(), baca = pembaca(batas), rooms = [], galatDaftar = null, belum = 0;
    console.log('[auditP12] mulai, mode ' + mode + ' room, batas ' + batas + ' baca. Per room: 1 dokumen room + 6 koleksi (sebanyak isinya), lalu query bukti dan baca ulang temuan.');
    try {
      var kodes = [kode];
      if (mode === 'semua') {
        try { kodes = Array.from((await baca.koleksi(sesi.db.collection('groups'))).keys()); } catch (e) { galatDaftar = kodeGalat(e); kodes = []; }
      }
      for (var i = 0; i < kodes.length; i++) {
        if (batas - baca.n.perkiraanBaca < 1) { belum = kodes.length - i; break; }
        try { rooms.push(await periksaRoom(sesi.db, baca, kodes[i], label, opsi)); }
        catch (e) { rooms.push({ room: label('R', kodes[i]), status: 'gagal', gagal: [{ tahap: 'internal', kode: kodeGalat(e) }], kejadian: null }); }
      }
    } finally { await sesi.tutup(); }

    var diperiksa = rooms.filter(function (r) { return r.kejadian; });
    var semuaKejadian = diperiksa.reduce(function (a, r) { return a.concat(r.kejadian); }, []);
    var pasti = semuaKejadian.filter(function (k) { return k.status === 'terkonfirmasi'; }).length, ragu = 0;
    semuaKejadian.forEach(function (k) { ragu += k.temuan.filter(function (t) { return t.status !== 'terkonfirmasi'; }).length; });
    var status = galatDaftar || (rooms.length && !diperiksa.length) ? 'gagal'
      : (belum || rooms.some(function (r) { return r.status !== 'lengkap'; }) ? 'tidak_lengkap' : 'lengkap');
    var kesimpulan = status !== 'lengkap' ? 'TIDAK BISA DINYATAKAN BERSIH (audit ' + status + ')' + (pasti ? '; ada temuan terkonfirmasi' : '')
      : pasti ? 'ADA TEMUAN terkonfirmasi' : ragu ? 'PERLU DIULANG: ada yang berubah selama pemeriksaan' : 'Tidak ada temuan pada cakupan yang diperiksa';
    var hasil = {
      waktu: new Date().toISOString(), mode: mode, status: status, kesimpulan: kesimpulan,
      jumlahRoom: rooms.length + belum, roomBelumDiperiksa: belum, gagalDaftarRoom: galatDaftar,
      kejadianTerkonfirmasi: pasti, temuanTidakKonklusif: ragu, baca: baca.n, rooms: rooms
    };
    console.log(JSON.stringify(hasil, null, 2));
    return hasil;
  }

  async function aman(fn) {
    try { return await fn(); }
    catch (e) { throw e && e.aman ? e : new Error('Audit gagal (' + kodeGalat(e) + ').'); }   // jangan teruskan pesan asli
  }
  window.auditP12 = {
    satuRoom: function (kode, opsi) {
      return aman(function () {
        var k = String(kode || '').trim().toUpperCase();
        if (!/^[A-Z0-9]{6,8}$/.test(k)) throw henti('isi kode room (6-8 huruf/angka).');
        return audit('satu', k, opsi || {});
      });
    },
    semuaRoom: function (opsi) {
      return aman(function () {
        if (!opsi || opsi.setuju !== 'SEMUA ROOM') throw henti("mode semua room butuh { setuju: 'SEMUA ROOM' }.");
        return audit('semua', null, opsi);
      });
    },
    asli: function (label) { return petaTerakhir[label]; }
  };
  console.log("[auditP12] siap. Belum ada yang dibaca. Satu room: await auditP12.satuRoom('KODE')");
})();
