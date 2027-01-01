(function () {
  'use strict';
  /* Rumus iuran ada di iuran.js (Tahap C) dan aturan kode + pengurai impor di kode.js (Tahap D), bukaLogin/tutupLogin di login.js (Tahap E1), render Laporan di laporan.js (Tahap E1b), dan render riwayat Catat di catat.js (Tahap E1c), semuanya dimuat sebelum app.js. Bila belum ada (index.html lama berpasangan dengan app.js baru saat pembaruan), muat ulang sekali. */
  var IU = window.KaskitaIuran, KD = window.KaskitaKode, LP = window.KaskitaLaporan, LC = window.KaskitaCatat;
  if (!IU || !KD || typeof bukaLogin !== 'function' || typeof tutupLogin !== 'function' || !LP || !LC) { try { if (!sessionStorage.getItem('__iu')) { sessionStorage.setItem('__iu', '1'); location.reload(); } } catch (e) {} return; }
  try { sessionStorage.removeItem('__iu'); } catch (e) {}

  /* =========================================================
   * DAFTAR ISI app.js
   *
   * STRUKTUR BERKAS: berkas ini berisi SATU fungsi yang langsung dijalankan (IIFE). Pemilih <select> dulu menjadi IIFE kedua di sini; sejak Tahap B ada di pemilih.js.
   *   IIFE ini (baris 1 sampai penutup "})();" di akhir berkas) = seluruh aplikasi, BAGIAN 1-17. Semua state bersama adalah variabel tertutup
   *     di BAGIAN 2; bagian lain memanggil satu sama lain secara bebas (banyak saling-panggil), jadi bagian-bagian ini adalah PETA TANGGUNG JAWAB,
   *     bukan modul yang berdiri sendiri.
   *   Berkas lain: catat.js (render riwayat dan opsi anggota tab Catat + editForm: KaskitaCatat, fungsi murni tanpa DOM/state, dimuat sebelum app.js, Tahap E1c);
   *     laporan.js (render tab Laporan: KaskitaLaporan.html(c), fungsi murni tanpa DOM/state, dimuat sebelum app.js, Tahap E1b);
   *     login.js (bukaLogin, tutupLogin; hanya DOM, dimuat sebelum app.js, Tahap E1);
   *     kode.js (aturan Kode Anggota, kode acak, bacaJumlah, parseImpor; murni, dimuat sebelum app.js, Tahap D);
   *     iuran.js (rumus iuran murni: nominal, jumlahPada, hitung, nextKey, rentangBulan, pembantu tanggal; dimuat SEBELUM app.js, Tahap C);
   *     pemilih.js (BAGIAN 18, Pemilih <select>), dimuat setelah app.js; tidak berbagi state dan hanya menyentuh DOM.
   *
   * KONVENSI: cari "BAGIAN n" untuk bagian dan "BAGIAN n.m" untuk sub-bagian. Dokumen ini hanya komentar; mengubahnya tidak mengubah perilaku.
   *
   * LISTENER YANG DIPASANG SAAT BERKAS DIMUAT (urutan penting, masing-masing hanya sekali):
   *   document input (4.1), resize/orientationchange (6.1), #rpill dan #role (6.2), visibilitychange (6.2), #nav dan #modebar (6.3),
   *   #view keydown dan klik (8.3), document keydown (12), popstate (14.1), #lgGoogle (akhir BAGIAN 16), lalu init() dan service worker (17).
   *
   * DAFTAR BAGIAN:
   *   BAGIAN 1  KONFIGURASI FIREBASE  [konstanta Firebase]
   *   BAGIAN 2  STATE BERSAMA  [variabel state bersama]
   *   BAGIAN 3  UTIL  [pembantu umum dan aturan Kode Anggota]
   *   BAGIAN 4  ROOM (banyak kelompok dalam satu aplikasi)  [room, peran, ekspor/cetak]
   *   BAGIAN 5  PERHITUNGAN IURAN  [pembungkus tipis ke iuran.js: hitung() dan jumlah orang kelompok]
   *   BAGIAN 6  TAB DAN RENDER UTAMA  [kapsul tab, sapaan, show()/fill()]
   *   BAGIAN 7  TAB BERANDA  [Beranda dan klaim bayar]
   *   BAGIAN 8  TAB ANGGOTA, DETAIL ANGGOTA, DAN PENANGAN KLIK UTAMA  [tab Anggota, detail, penangan klik utama]
   *   BAGIAN 9  ANGGOTA: TAMBAH, IMPOR, IURAN, PENGINGAT  [tambah/impor anggota, kode acak, pengingat]
   *   BAGIAN 10 TAB CATAT  [catat kas]
   *   BAGIAN 11 TAB LAPORAN  [adaptor fLaporan; render di laporan.js sejak Tahap E1b]
   *   BAGIAN 12 FITUR ROOM DAN IURAN BERSAMA  [Iuran bersama dan form ubah anggota]
   *   BAGIAN 13 PENGATURAN: DAFTAR KE SUB-HALAMAN  [gaya UI dan mode hemat]
   *   BAGIAN 14 RIWAYAT TOMBOL BACK, LAYAR PENGATURAN (fSet), DAN PANEL DEV  [riwayat back, layar Pengaturan, panel Dev]
   *   BAGIAN 15 LOGIN BENDAHARA  [dipindah ke berkas login.js pada Tahap E1: bukaLogin, tutupLogin]
   *   BAGIAN 16 GERBANG AKSES  [gerbang akses dan persetujuan penautan]
   *   BAGIAN 17 MULAI  [pemuatan data, init, service worker]
   *   BAGIAN 18 PEMILIH <select>  [dipindah ke berkas pemilih.js pada Tahap B]
   * ========================================================= */

  /* =========================================================
   * BAGIAN 1 · KONFIGURASI FIREBASE
   * Tanggung jawab: konstanta konfigurasi proyek Firebase (kunci web publik; keamanan data ada di firestore.rules, bukan di kunci ini).
   * Isi: FIREBASE_CONFIG, TOTAL_SUMBER (jumlah sumber data yang ditunggu sebelum tampilan pertama).
   * ========================================================= */
  var FIREBASE_CONFIG = {
    apiKey: 'AIzaSyDzBP0ULv5qs-TB5ygQcT8YJDYyD39kjiE',
    authDomain: 'kas-kelas-b3e65.firebaseapp.com',
    projectId: 'kas-kelas-b3e65',
    storageBucket: 'kas-kelas-b3e65.firebasestorage.app',
    messagingSenderId: '423093944122',
    appId: '1:423093944122:web:b87e9413efbfe5dc8fda03'
  };
  var TOTAL_SUMBER = 6; // members, pay, exp, log, cfg/main, cfg/fitur

  /* =========================================================
   * BAGIAN 2 · STATE BERSAMA
   * Tanggung jawab: SEMUA state aplikasi hidup di sini sebagai variabel tertutup IIFE ini (bukan global window).
   * Kelompok: koneksi (db, auth, fdb), identitas dan peran (isDev, isHost, ROLES, AKUN, TAUTS), data room (M, P, X, LOG, CFG, K, AR, IUR/IP/IX),
   *   hasil turunan (D), dan state tampilan (tab, sub, sel, q, ed, PV, ...).
   * Catatan: hampir semua bagian lain membaca bagian ini, dan banyak yang menulisnya. Mengubah nama atau arti variabel di sini berdampak luas.
   * ========================================================= */
  var db = null, auth = null;
  var canEdit = false;
  var M = [];                        // anggota (mentah)
  var P = [];                        // pembayaran kas anggota
  var X = [];                        // pengeluaran (termasuk pengembalian)
  var DEV_UID = 'bjA3cKodmmfTmgh7tjWPdQoLmKb2';   // pemilik aplikasi; izin sebenarnya ada di firestore.rules
  var isDev = false, devEdit = false, devKuasa = false;
  var KODE = '', RNAMA = '', pesanRoom = '', ROLES = {}, isHost = false, fdb = null, unsubRoles = null;
  // Gerbang akses: dokumen akun/{uid} milik pengguna (status penautan ke anggota) dan penanda pemuatan
  var AKUN = null, akunTunda = false, akunMuat = false, rolesMuat = false, unsubAkun = null, uidSebelum = null;
  var roomMulai = false, dataMulai = false, mulaiData = null, mulaiRoomDoc = null;
  var AKUNS = [], TAUTS = {}, unsubAkuns = null, unsubTaut = null;   // pengurus: semua ajuan/akun di room dan peta anggota -> UID yang tertaut
  var ALFABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';   // tanpa I, O (mirip 1, 0)
  var LOG = [];                      // riwayat perubahan
  var PELAKU = {}, atribusiAktif = false, ATRIBUSI_MENIT = 5;   // logPelaku yang sudah diterima server; aktif hanya bila server terbukti mengenalnya
  var atribusiDiperiksa = false, atribusiDitolak = false, atrKueri = [], ATRIBUSI_KUERI = 8;   // langganan atribusi yang aktif: { ids, lepas }
  var atribusiTunggu = {}, atribusiDikirim = {};   // menunggu hasil pemeriksaan Rules; sudah pernah dikirim (per ID log)
  var CFG = { base: 10000, naik: [] };
  var BAYAR = null, bayarLangkah = 0;   // cara bayar (cfg/bayar) dan langkah pengingat sebelum nomor tampil
  var D = [];                        // anggota + hasil hitungan (derive)
  var FITUR = null, IUR = [], IP = [], IX = [];   // sakelar fitur (cfg/fitur), daftar iuran bersama, dan pembayarannya
  var IBMUAT = { iur: false, ipay: false, iexp: false };
  var K = [];                                   // klaim bayar yang menunggu konfirmasi (klaim/{idAnggota})
  var kForm = { j: '', t: '', foto: '', info: '' };   // isian klaim anggota; disimpan di sini supaya tidak hilang saat layar digambar ulang
  var AR = {};                                  // arsip klaim yang sudah diputuskan; kunci = id catatan riwayat (hanya terbaca pengurus)
  var kBukti = {}, klBuka = '';                 // foto bukti yang sudah dimuat (hanya pengurus) dan klaim yang sedang dibuka
  var ibMenu = false;   // menu titik tiga di kartu detail iuran terbuka
  var ibBuat = false, ibF = { n: '', p: '', t: '' };   // form Tambah iuran di Beranda Iuran bersama: terbuka atau tidak, dan isian sementara
  var iSel = '', edBuka = '', qPre = '';   // iuran yang dibuka, anggota yang form ubahnya terbuka, iuran terpilih di tab Catat
  var tab = 'home', sel = null, q = '';
  // urutan anggota diingat di perangkat ini: Anggota, Catat iuran, dan pengingat memakai urutan yang sama
  var sortBy = (function () { try { var v = localStorage.getItem('kk-urut'); return ['nama', 'nim', 'kurang'].indexOf(v) > -1 ? v : 'nama'; } catch (e) { return 'nama'; } })();
  var loaded = 0, loadTimer = null;
  var armed = '', armTimer = null;   // konfirmasi hapus dua ketukan
  var ed = null;                     // catatan yang sedang diubah: {a, id, tgl, jml, ket}
  var dup = '';                      // kunci catatan kembar yang sudah diperingatkan
  var PV = [];                       // pratinjau impor
  var prevTab = 'home', sub = '';    // layar Pengaturan: tab sebelumnya dan sub-halamannya
  var histN = 12;                    // jumlah catatan di tab Catat
  var memEd = null;                  // ketikan di form ubah anggota (agar tidak hilang saat data diperbarui)
  var pengingat = '';                // teks pesan pengingat yang sedang tampil
  var lf = '';                       // filter riwayat di tab Laporan
  var filt = '';                     // filter status di tab Anggota
  var tertunda = 0;                  // jumlah penyimpanan yang belum dikonfirmasi server
  var dariCache = {}, tundaKol = {}, staleTimer = null;

  /* =========================================================
   * BAGIAN 3 · UTIL
   * Tanggung jawab: pembantu lintas fitur: penyaring DOM ($), escape HTML (esc), format rupiah (rp), tanggal/bulan, pesan singkat (note),
   *   konfirmasi dua ketukan (arm), penyimpanan ke Firestore (simpan) dan pencatatan riwayat (tulis), serta aturan Kode Anggota.
   * Sub-bagian: 3.1 pembantu dasar, 3.2 Kode Anggota, 3.3 kode acak.
   * Catatan: simpan() adalah pintu tulis Firestore dari layar; jangan menulis langsung dari bagian lain tanpa alasan.
   * ========================================================= */
  /* ----- BAGIAN 3.1 · Pembantu dasar: bulan, rupiah, pesan singkat, konfirmasi dua ketukan, simpan ke Firestore ----- */
  var $ = function (s) { return document.querySelector(s); };

  var rp = function (n) {
    return (n < 0 ? '-' : '') + 'Rp' + Math.abs(Math.round(n)).toLocaleString('id-ID');
  };

  var esc = function (s) {
    var map = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };
    return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return map[c]; });
  };

  /** Isi batang progres. Di Material You panjangnya persentase asli, dan > 0% sampai 5% diberi class "kecil". */
  var isiBar = function (ada, target) {
    var p = target > 0 ? Math.max(0, Math.min(100, ada / target * 100)) : 0;
    if (document.documentElement.getAttribute('data-ui') !== 'material-you') return '<i style="width:' + Math.round(p) + '%"></i>';
    return '<i' + (p > 0 && ada * 100 <= target * 5 ? ' class="kecil"' : '') + ' style="width:' + +p.toFixed(3) + '%"></i>';
  };

  var pad2 = IU.pad2;   // iuran.js

  var today = function () {
    var d = new Date();
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  };

  var MINGGU = function () { return CFG.periode === 'minggu'; };
  var SATUAN = function () { return MINGGU() ? 'minggu' : 'bulan'; };
  var tglUTC = IU.tglUTC, strUTC = IU.strUTC, tambahHari = IU.tambahHari;   // iuran.js
  var senin = function (s) { var d = tglUTC(s); d.setUTCDate(d.getUTCDate() - (d.getUTCDay() + 6) % 7); return strUTC(d); };
  /** Tanggal/bulan apa pun -> kunci periode ruang ini (bulan: YYYY-MM, minggu: tanggal Senin). */
  var kunci = function (s) { s = String(s || ''); return MINGGU() ? (s.length >= 10 ? senin(s.slice(0, 10)) : s) : s.slice(0, 7); };
  var cur = function () { return kunci(today()); };

  var BULAN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  var bln = function (s) {
    var a = String(s).split('-');
    if (a.length > 2) {   // minggu: rentang Senin-Minggu
      var e = tambahHari(s, 6).split('-'), d1 = parseInt(a[2], 10), d2 = parseInt(e[2], 10);
      if (a[0] !== e[0]) return d1 + ' ' + BULAN[a[1] - 1] + ' ' + a[0] + '\u2013' + d2 + ' ' + BULAN[e[1] - 1] + ' ' + e[0];
      if (a[1] !== e[1]) return d1 + ' ' + BULAN[a[1] - 1] + '\u2013' + d2 + ' ' + BULAN[e[1] - 1] + ' ' + a[0];
      return d1 + '\u2013' + d2 + ' ' + BULAN[a[1] - 1] + ' ' + a[0];
    }
    return BULAN[a[1] - 1] + ' ' + a[0];
  };
  /** Akhir periode untuk label "Lunas (s.d. ...)": minggu -> "6 Des", bulan -> "Des 2026". */
  var akhirLabel = function (b) {
    if (String(b).length <= 7) return bln(b);
    var e = tambahHari(b, 6).split('-');
    return parseInt(e[2], 10) + ' ' + BULAN[e[1] - 1] + (e[0] !== today().slice(0, 4) ? ' ' + e[0] : '');
  };
  var tglByr = function (s) {
    var a = String(s || '').split('-');
    return a.length < 3 ? '-' : parseInt(a[2], 10) + ' ' + BULAN[a[1] - 1] + ' ' + a[0];
  };
  /** Kunci periode sesudah b (minggu: +7 hari, bulan: bulan berikutnya tanpa lompatan akhir bulan). */
  var nextKey = function (b) { return IU.nextKey(CFG, b); };   // rumus di iuran.js

  var sum = IU.sum;   // iuran.js
  var jml = function (x) { return x.jumlah; };

  var num = function (s) { return parseInt(String(s).replace(/\D/g, '') || '0', 10); };

  var byNama = function (a, b) { return a.nama.localeCompare(b.nama, 'id'); };
  var urut = function (a, b) {
    if (sortBy === 'kurang') return ((b.kurang || 0) - (a.kurang || 0)) || byNama(a, b);
    if (urutDipakai() === 'nim') return String(a.nim || '').localeCompare(String(b.nim || ''), 'id', { numeric: true }) || byNama(a, b);
    return byNama(a, b);
  };
  /* Terbaru dulu; tanggal sama diurutkan menurut waktu input supaya urutan tidak melompat. */
  var terbaru = function (a, b) { return String(b.tgl || '').localeCompare(String(a.tgl || '')) || ((b.ts || 0) - (a.ts || 0)); };
  var kap = function (t) { t = String(t || ''); return t.charAt(0).toUpperCase() + t.slice(1); };
  var isAktif = function (m) { return m.aktif !== false; };
  /* Catatan Host (Pengelola) di room kelompok: bukan penagih. Penandanya selesai = '0000-00' (sebelum mulai), jadi tidak punya periode tagihan sama sekali. */
  var PENGELOLA_SELESAI = '0000-00';
  var isPengelola = function (m) { return !!m && m.aktif === false && m.selesai === PENGELOLA_SELESAI; };
  var anggotaSungguhan = function (m) { return !isPengelola(m); };

  /** Daftar bulan 'YYYY-MM' dari a sampai b (inklusif). */
  var rentangBulan = IU.rentangBulan;   // iuran.js

  /** Format input rupiah: 1500000 -> 1.500.000 */
  function maskRupiah(el) {
    el.addEventListener('input', function () {
      var d = el.value.replace(/\D/g, '').slice(0, 12);
      el.value = d ? Number(d).toLocaleString('id-ID') : '';
    });
  }

  function note(msg, cls) {
    $('#note').innerHTML = msg ? '<div class="alert ' + (cls || '') + '">' + msg + '</div>' : '';
  }

  /** Tombol dua ketukan: true bila ketukan kedua terjadi dalam 3,5 detik. */
  function arm(k) {
    clearTimeout(armTimer);
    if (armed === k) { armed = ''; return true; }
    armed = k;
    armTimer = setTimeout(function () { armed = ''; segarkan(); }, 3500);
    segarkan();
    return false;
  }

  /** Gambar ulang layar; untuk halaman berisi isian, ketikan dipertahankan. */
  function segarkan() {
    if (tab === 'set' && (sub === 'room' || sub === 'pengurus' || sub === 'tambah')) {
      var ids = ['pu', 'pn', 'rk', 'rn', 'rp', 'rta', 'rb'], v = {};
      ids.forEach(function (i) { if ($('#' + i)) v[i] = $('#' + i).value; });
      fSet();
      ids.forEach(function (i) { if ($('#' + i) && v[i] != null) $('#' + i).value = v[i]; });
    } else fill();
  }

  /** Tunggu hasil tulis ke Firestore: true bila berhasil, false (dengan pemberitahuan) bila ditolak. */
  function tulis(promise, rekon) {
    tertunda++;
    var tmr = setTimeout(function () { if (tertunda > 0) note('Menyimpan… menunggu koneksi. Jangan tutup aplikasi dulu.'); }, 2500);
    return promise.then(function () { return true; }, function () {
      // rekon (opsional): periksa ke server apakah tulisan itu ternyata sudah tercatat; bila ya, hasilnya sukses, bukan kegagalan
      return (rekon ? rekon() : Promise.resolve(false)).then(function (sudah) {
        if (!sudah) note('Gagal menyimpan. Cek koneksi atau izin akun.', 'red');
        return !!sudah;
      });
    }).then(function (ok) {
      clearTimeout(tmr);
      tertunda--;
      if (ok && !tertunda && /^Menyimpan/.test($('#note').textContent)) note('');
      return ok;
    });
  }

  /** Kelompok riwayat: batal (hapus), anggota, pengurus, atau keuangan. */
  function kategori(aksi) {
    var a = String(aksi || '').toLowerCase();
    if (/^(hapus|batalkan)/.test(a)) return 'batal';
    if (/pengurus|host|room|fitur/.test(a)) return 'pengurus';
    if (/anggota|impor/.test(a)) return 'anggota';
    return 'keuangan';
  }

  /** Pelaku satu catatan riwayat. Akunnya HANYA dari uid (Rules memaksa uid = akun penulis); aksi dan ket teks bebas dari klien.
   *  Peran dan nama HANYA dari logPelaku, yang divalidasi Rules terhadap akses/roles, akun, dan daftar anggota SAAT DITERIMA SERVER (bukan jaminan saat aktivitas
   *  dilakukan, terutama untuk catatan offline). Tidak ada = "tidak tercatat", tidak ditebak.
   *  Email dari dokumen akun (Rules: harus sama dengan email login, tidak bisa diubah orang lain) hanya terbaca pengurus. */
  function pelaku(l) {
    var uid = String(l.uid || ''), ket = String(l.ket || '');
    if (uid === DEV_UID) return { ket: ket, teks: 'Dev' };
    ket = ket.replace(/^(\[(Dev|Host|Bendahara|Pengurus)[^\]]*\]\s*)+/, '');   // tanda pelaku palsu di awal teks
    if (!uid) return { ket: ket, teks: 'akun tidak tercatat' };
    var a = AKUNS.filter(function (x) { return x.id === uid; })[0], kode = 'akun …' + uid.slice(-6);
    var teks = a && a.email ? a.email + ' (' + kode + ')' : kode;
    if (auth.currentUser && uid === auth.currentUser.uid) teks += ', kamu';
    var p = PELAKU[l.id], t = jamMs(l.srv), jeda = p ? jamMs(p.srv) - t : -1;
    var sah = p && p.uid === uid && t && jeda >= 0 && jeda < ATRIBUSI_MENIT * 60000 && (p.peran === 'host' || p.peran === 'bendahara');
    teks += sah ? ' · saat tercatat di server: ' + (p.peran === 'host' ? 'Host' : 'Bendahara') + (p.nama ? ', di daftar anggota: ' + p.nama : '') : ' · peran tidak tercatat';
    return { ket: ket, teks: teks };
  }
  function jamMs(t) { return !t ? 0 : typeof t === 'number' ? t : t.toMillis ? t.toMillis() : 0; }
  function jamServer() { return window.firebase.firestore.FieldValue.serverTimestamp(); }
  /** Isi log yang dikirim: ditambah jam server hanya bila Rules di server sudah mengenal atribusi (kalau tidak, bentuknya persis seperti dulu). */
  function isiLog(d) { return atribusiAktif ? Object.assign({}, d, { srv: jamServer() }) : d; }
  /** Snapshot pelaku SAAT TOMBOL DITEKAN: { uid, peran, mid?, nama? }; null bila bukan pengurus (atau Dev). Tidak pernah diperbarui sesudahnya. */
  function fotoPelaku() {
    var u = auth && auth.currentUser;
    if (!u || isDev || (ROLES[u.uid] !== 'host' && ROLES[u.uid] !== 'bendahara')) return null;
    var f = { uid: u.uid, peran: ROLES[u.uid] }, mid = akuId(), m = M.filter(function (x) { return x.id === mid; })[0];
    if (m) { f.mid = mid; f.nama = m.nama; }
    return f;
  }
  /** Atribusi pelaku: tulisan TERPISAH yang dikirim HANYA SESUDAH server mengonfirmasi log-nya (Rules membaca log lewat get()), isinya HANYA dari
   *  snapshot (tanpa snapshot = tidak ditulis, tidak dibuat dari keadaan sekarang). Gagal apa pun diabaikan: transaksi tidak ikut gagal dan tidak dikirim ulang.
   *  Akibatnya, bila aplikasi ditutup sebelum konfirmasi tiba, hanya lima operasi idempoten yang atribusinya bisa menyusul (snapshot tersimpan di entri). */
  function catatPelaku(idLog, f) {
    try {
      var u = auth.currentUser;
      if (!f || !u || f.uid !== u.uid || atribusiDitolak || atribusiDikirim[idLog]) return;
      if (!atribusiAktif) { atribusiTunggu[idLog] = f; return; }   // mis. sesudah aplikasi dimulai ulang: pemeriksaan belum dijawab
      atribusiDikirim[idLog] = true;
      var d = { uid: f.uid, peran: f.peran, srv: jamServer() };
      if (typeof f.mid === 'string' && typeof f.nama === 'string') { d.mid = f.mid; d.nama = f.nama; }
      db.collection('logPelaku').doc(idLog).set(d).catch(function () {});
    } catch (e) {}
  }
  /** Sekali per pembukaan aplikasi (hanya pengurus, satu-satunya yang menulis): apakah Rules di server sudah mengenal logPelaku?
   *  Kueri 1 dokumen; langganannya dilepas begitu SERVER menjawab. Offline: menunggu sampai tersambung. Ditolak: tidak dicoba lagi. */
  function periksaAtribusi() {
    if (atribusiDiperiksa || !db) return;
    atribusiDiperiksa = true;
    var lepas = null, selesai = false;
    lepas = db.collection('logPelaku').limit(1).onSnapshot({ includeMetadataChanges: true }, function (s) {
      if (selesai || s.metadata.fromCache) return;
      selesai = true; atribusiAktif = true;
      if (lepas) lepas();
      var t = atribusiTunggu; atribusiTunggu = {};
      Object.keys(t).forEach(function (id) { catatPelaku(id, t[id]); });
    }, function () { selesai = true; atribusiDitolak = true; atribusiAktif = false; atribusiTunggu = {}; });
    if (selesai && lepas) lepas();
  }
  /** Atribusi untuk tampilan: diambil berdasarkan ID log yang sedang ditampilkan (LOG, maksimal 100), bukan menurut urutan srv yang bisa berbeda dari
   *  urutan ts. Langganan dipertahankan saat pindah tab (tidak membaca ulang), dilepas bila semua ID-nya sudah tidak ditampilkan, dan jumlahnya tidak
   *  pernah lebih dari ATRIBUSI_KUERI. Ganti akun atau room memuat ulang halaman, jadi ikut terlepas. Log tanpa srv (lama) dan milik Dev dilewati. */
  function muatPelaku() {
    if (atribusiDitolak || !db) return;
    pangkasPelaku();
    var layak = LOG.filter(function (l) { return l.srv && l.uid !== DEV_UID; }).map(function (l) { return l.id; }), diminta = {};
    atrKueri.forEach(function (q) { q.ids.forEach(function (id) { diminta[id] = true; }); });
    var baru = layak.filter(function (id) { return !diminta[id]; });
    if (!baru.length) return;
    if (atrKueri.length + Math.ceil(baru.length / 30) > ATRIBUSI_KUERI) {   // terlalu banyak kueri kecil: gabungkan yang tidak penuh
      atrKueri = atrKueri.filter(function (q) {
        var hidup = q.ids.filter(function (id) { return layak.indexOf(id) >= 0; });
        if (hidup.length === 30) return true;
        q.lepas(); baru = baru.concat(hidup);
        return false;
      });
    }
    for (var i = 0; i < baru.length; i += 30) atrKueri.push(pantauPelaku(baru.slice(i, i + 30)));   // kueri 'in' Firestore dibatasi 30 nilai
  }
  /** Lepas langganan yang tidak lagi punya satu pun ID di riwayat yang ditampilkan. Tidak meminta apa pun. */
  function pangkasPelaku() {
    var tampil = {};
    LOG.forEach(function (l) { tampil[l.id] = true; });
    atrKueri = atrKueri.filter(function (q) {
      if (q.ids.some(function (id) { return tampil[id]; })) return true;
      q.lepas(); q.ids.forEach(function (id) { delete PELAKU[id]; });
      return false;
    });
  }
  function pantauPelaku(ids) {
    function terapkan(baru, pasti) {   // pasti = jawaban server: hanya itu yang boleh menghapus atribusi yang sudah diterima
      var berubah = false;
      ids.forEach(function (id) {
        if (baru[id]) { if (JSON.stringify(baru[id]) !== JSON.stringify(PELAKU[id])) { PELAKU[id] = baru[id]; berubah = true; } }
        else if (pasti && PELAKU[id]) { delete PELAKU[id]; berubah = true; }
      });
      if (berubah && tab === 'laporan') fill();
    }
    var lepas = db.collection('logPelaku').where(window.firebase.firestore.FieldPath.documentId(), 'in', ids).onSnapshot({ includeMetadataChanges: true }, function (s) {
      var baru = {};
      s.docs.forEach(function (d) { if (!d.metadata.hasPendingWrites) baru[d.id] = d.data(); });   // yang belum diterima server belum terverifikasi
      terapkan(baru, !s.metadata.fromCache);
    }, function () { terapkan({}, true); });   // galat: tidak dicoba ulang (ID tetap tercatat sudah diminta)
    return { ids: ids, lepas: lepas };
  }

  /** Satu perubahan = data + catatan riwayatnya, disimpan bersama atau tidak sama sekali. */
  function simpan(isi, aksi, ket, logId, foto) {
    var pel = foto === undefined ? fotoPelaku() : foto;   // null = sengaja tanpa atribusi
    var b = db.batch();
    isi(b);
    var lref = logId ? db.collection('log').doc(logId) : db.collection('log').doc();
    b.set(lref, isiLog({ ts: Date.now(), aksi: aksi, ket: (isDev ? '[Dev] ' : '') + ket, kat: kategori(aksi), uid: auth.currentUser.uid }));
    if (isDev) audit(KODE, RNAMA, aksi, ket, b);
    var p = b.commit();
    catatSesudah(p, lref.id, pel);
    return tulis(p);
  }

  /** Kirim atribusi sesudah tulisan log diterima server (janji tulis selesai). Ditolak atau belum tersambung: tidak ada yang dikirim.
   *  pel dikosongkan bila log dikirim tanpa srv, karena Rules pasti menolak atribusinya. */
  function catatSesudah(janji, idLog, pel) {
    var f = atribusiAktif ? pel : null;
    janji.then(function () { catatPelaku(idLog, f); }, function () {});
  }

  /* ----- BAGIAN 2.1 · Operasi idempoten (lima pencatatan: kas masuk, pemasukan lain, pengeluaran, bayar iuran, keluar iuran) -----
   * Satu klik Simpan = satu opId (UUID acak). ID dokumen data, log, dan audit (Dev) diturunkan dari opId, jadi mengirim operasi yang sama
   * lagi menulis ke dokumen yang sama, bukan dokumen baru. Isi dibekukan bersama opId; klik Simpan berikutnya selalu opId baru, sehingga dua
   * transaksi sah yang isinya sama tetap tercatat terpisah. Firestore Persistence tetap satu-satunya antrean tulis offline; localStorage hanya
   * menyimpan konteks operasi dan status tampilan, tidak pernah mengirim apa pun sendiri (kirim ulang hanya atas ketukan pengguna).
   * Log hanya boleh dibuat (Rules): batch kedua dengan ID log yang sama ditolak seluruhnya, sehingga mengirim ulang tidak bisa menggandakan transaksi. */
  var OP_AWAL = 'kk-op:', OP_MAKS = 20, OP_UMUR = 30 * 24 * 3600 * 1000;
  var OPS = {};   // opId -> { e: entri, st: status, un: fungsi berhenti memantau, kirim: commit sedang berjalan di tab ini, sn: snapshot dokumen terakhir }
  var OP_AWALAN_ID = { pay: 'p-', exp: 'x-', ipay: 'ip-', iexp: 'ix-' };
  var opMemantau = false, opRusak = 0;
  /** opId HANYA dari crypto.getRandomValues; bila tidak tersedia atau gagal, melempar galat (pemanggil membatalkan pencatatan). Tidak ada pembangkit cadangan. */
  function acak32() {
    var a = new Uint8Array(16), h = '';
    crypto.getRandomValues(a);
    for (var j = 0; j < 16; j++) h += (a[j] < 16 ? '0' : '') + a[j].toString(16);
    return h;
  }
  function opAwalKunci() { return OP_AWAL + KODE + ':' + (auth && auth.currentUser ? auth.currentUser.uid : '') + ':'; }
  /** Tulis entri ke localStorage dan BACA KEMBALI; hanya true bila isinya benar-benar tersimpan. */
  function opSimpanLS(e) {
    try { var k = opAwalKunci() + e.opId, v = JSON.stringify(e); localStorage.setItem(k, v); return localStorage.getItem(k) === v; } catch (x) { return false; }
  }
  function opHapusLS(opId) { try { localStorage.removeItem(opAwalKunci() + opId); } catch (x) {} }
  /** Entri milik akun dan room yang aktif saja. Kunci dan isi harus cocok; yang rusak dibuang (dihitung). */
  function opDaftarLS() {
    var hasil = { ada: [], rusak: 0 }, aw = opAwalKunci(), uid = auth && auth.currentUser ? auth.currentUser.uid : '';
    if (!KODE || !uid) return hasil;
    try {
      var ks = [];
      for (var i = 0; i < localStorage.length; i++) { var k = localStorage.key(i); if (k && k.indexOf(aw) === 0) ks.push(k); }
      ks.forEach(function (k) {
        var e = null;
        try { e = JSON.parse(localStorage.getItem(k)); } catch (x) {}
        if (e && e.v === 1 && e.opId === k.slice(aw.length) && e.kode === KODE && e.uid === uid && OP_AWALAN_ID[e.koleksi] &&
            typeof e.idData === 'string' && typeof e.idLog === 'string' && e.data && typeof e.data === 'object' && e.log && typeof e.log === 'object') hasil.ada.push(e);
        else { hasil.rusak++; try { localStorage.removeItem(k); } catch (x) {} }
      });
    } catch (x) {}
    return hasil;
  }
  /** Buat operasi baru: isi dibekukan, ID diturunkan dari opId, konteks DISIMPAN dan dibaca kembali SEBELUM commit. Gagal = tidak ada yang ditulis. */
  function opMulai(koleksi, data, aksi, ket) {
    var u = auth && auth.currentUser;
    if (!u || !KODE) return { err: 'Masuk dulu dengan akun Google.' };
    if (opDaftarLS().ada.length >= OP_MAKS) return { err: 'Ada ' + OP_MAKS + ' catatan yang belum terkonfirmasi. Selesaikan dulu lewat kartu "Menunggu konfirmasi", lalu catat lagi.' };
    var id, t = Date.now();
    try { id = acak32(); } catch (x) { return { err: 'Peramban ini tidak menyediakan pembangkit angka acak yang aman, jadi catatan TIDAK dikirim. Perbarui peramban lalu coba lagi.' }; }
    var e = {
      v: 1, opId: id, kode: KODE, uid: u.uid, koleksi: koleksi,
      idData: OP_AWALAN_ID[koleksi] + id, idLog: 'l-' + id, idAudit: isDev ? 'a-' + id : '',
      data: data,
      log: { ts: t, aksi: aksi, ket: (isDev ? '[Dev] ' : '') + ket, kat: kategori(aksi), uid: u.uid },
      audit: isDev ? { ts: t, kode: KODE, nama: RNAMA || '', aksi: aksi, ket: ket || '' } : null,
      ringkas: aksi + ': ' + ket, dibuat: t,
      atr: fotoPelaku()   // ikut dibekukan dan disimpan: kirim ulang (juga sesudah aplikasi dimulai ulang) tidak memakai jabatan baru
    };
    if (!opSimpanLS(e)) return { err: 'Penyimpanan di perangkat ini penuh atau diblokir, jadi catatan TIDAK dikirim. Kosongkan ruang atau izinkan penyimpanan situs, lalu coba lagi.' };
    OPS[id] = { e: e, st: 'kirim', un: null, kirim: false, sn: null };
    return { e: e };
  }
  /** Batch dibangun SELALU dari entri beku (isi, ID, ts log sama persis pada setiap pengiriman). */
  function opBatch(e) {
    var b = db.batch();
    b.set(db.collection(e.koleksi).doc(e.idData), e.data);
    b.set(db.collection('log').doc(e.idLog), isiLog(e.log));   // jam server ditambahkan saat kirim, tidak ikut dibekukan
    if (e.audit && fdb) b.set(fdb.collection('audit').doc(e.idAudit), e.audit);
    return b;
  }
  /** Sumber SERVER saja: dokumen data ada, tanpa tulisan lokal tertunda. Cache tidak pernah dianggap konfirmasi. */
  function opAdaDiServer(e) {
    return db.doc(e.koleksi + '/' + e.idData).get({ source: 'server' }).then(function (s) {
      return !!(s.exists && !s.metadata.fromCache && !s.metadata.hasPendingWrites);
    }, function () { return false; });
  }
  function opKirim(e) {
    var o = OPS[e.opId] || (OPS[e.opId] = { e: e, st: 'kirim', un: null, kirim: false, sn: null });
    o.kirim = true; o.st = 'kirim'; o.sn = null; opLupaLog(o);
    var p;
    try { p = opBatch(e).commit(); } catch (x) { p = Promise.reject(x); }
    opPantau(o);   // dipasang SESUDAH commit: tulisan lokalnya sudah terlihat pada snapshot pertama
    opSegar();
    return tulis(p, function () { return opAdaDiServer(e); }).then(function (ok) {
      o.kirim = false;
      if (ok) opTerkonfirmasi(e); else opNilai(o);
      return ok;
    });
  }
  /** Server sudah menyimpan data beserta log-nya (satu batch): baru atribusinya boleh dikirim, dari snapshot yang tersimpan di entri. */
  function opTerkonfirmasi(e) { catatPelaku(e.idLog, e.atr); opSelesai(e.opId); }
  function opSelesai(opId) {
    var o = OPS[opId];
    if (o && o.un) { try { o.un(); } catch (x) {} }
    delete OPS[opId]; opHapusLS(opId); opSegar();
  }
  function opPantau(o) {
    if (o.un) return;
    var e = o.e;
    o.un = db.doc(e.koleksi + '/' + e.idData).onSnapshot({ includeMetadataChanges: true }, function (s) {
      o.galat = false;
      o.sn = { ada: s.exists, tunda: !!s.metadata.hasPendingWrites, cache: !!s.metadata.fromCache };
      if (s.exists) opLupaLog(o);
      opNilai(o);
    }, function () { o.galat = true; o.sn = null; opNilai(o); });
  }
  /** Klasifikasi konservatif. Hanya peristiwa SERVER (fromCache=false) yang bisa menyatakan "sukses" atau "tidak ada". */
  function opNilai(o) {
    if (!OPS[o.e.opId]) return;
    var sn = o.sn, s;
    if (sn && sn.ada && !sn.tunda && !sn.cache) s = 'sukses';
    else if (o.kirim) s = 'kirim';
    else if (o.galat || !sn) s = 'cek';
    else if (sn.ada && sn.tunda) s = 'tertunda';
    else if (sn.ada) s = 'cek';                               // ada di cache tanpa tulisan tertunda: bisa snapshot lama
    else if (sn.cache) s = 'cek';                             // tidak ada di cache: belum tentu tidak ada di server
    else if (o.logAda === true) s = 'hilang';                 // log ada di server, data tidak: pernah tercatat lalu dihapus
    else if (o.logAda === false) s = 'aman';                  // server menyatakan data dan log tidak ada
    else { s = 'cek'; opCekLog(o); }
    if (s === 'sukses') { opTerkonfirmasi(o.e); return; }
    o.st = s; opSegar();
  }
  /** Lupakan hasil pembacaan log (status berubah); pembacaan yang masih berjalan menjadi basi dan hasilnya dibuang. */
  function opLupaLog(o) { o.logAda = undefined; o.gen = (o.gen || 0) + 1; o.logP = null; }   // logP direset: pemeriksaan baru WAJIB membuat Promise baru, bukan memakai yang lama
  /** Baca log dari SERVER. Mengembalikan Promise yang selesai SETELAH hasilnya diterapkan; satu pembacaan berjalan dipakai bersama.
   *  Hasil belum pasti (galat, atau dari cache) membuat logAda tetap undefined, yaitu status "belum bisa diperiksa". */
  function opCekLog(o) {
    if (o.logP) return o.logP;
    var g = o.gen || 0, p;
    p = db.doc('log/' + o.e.idLog).get({ source: 'server' }).then(function (s) {
      if (o.logP === p) o.logP = null;       // jangan menghapus Promise generasi yang lebih baru
      if (g !== (o.gen || 0)) return;        // hasil generasi lama dibuang
      if (s.metadata.fromCache) { o.logAda = undefined; return; }
      o.logAda = !!s.exists; opNilai(o);
    }, function () { if (o.logP === p) o.logP = null; });
    o.logP = p;
    return p;
  }
  /** Periksa ulang atas permintaan pengguna: baca server (bukan cache), lalu klasifikasi lagi. Tidak mengirim apa pun. */
  function opPeriksa(o) {
    opLupaLog(o); o.galat = false;
    return db.doc(o.e.koleksi + '/' + o.e.idData).get({ source: 'server' }).then(function (s) {
      o.sn = { ada: s.exists, tunda: !!s.metadata.hasPendingWrites, cache: !!s.metadata.fromCache };
      if (s.exists) opLupaLog(o);
    }, function () { o.galat = true; o.sn = null; }).then(function () {
      opNilai(o);          // bila data tidak ada di server, ini memulai pembacaan log (o.logP)
      return o.logP;       // TUNGGU pembacaan log selesai sebelum status dipakai untuk memutuskan apa pun
    }).then(function () { return OPS[o.e.opId] ? OPS[o.e.opId].st : 'sukses'; });
  }
  function opKirimUlang(opId) {
    var o = OPS[opId]; if (!o || o.kirim || o.periksa) return;
    o.periksa = true;      // ketukan ganda tidak memulai dua pemeriksaan
    opPeriksa(o).then(function () {
      o.periksa = false;
      if (!OPS[opId]) { note('Ternyata sudah tercatat di server. Tidak dikirim ulang.'); return; }
      if (o.st !== 'aman') { note('Belum aman dikirim ulang (status: ' + opLabel(o) + ').', 'red'); return; }
      return opKirim(o.e).then(function (ok) { note(ok ? 'Tersimpan.' : 'Gagal menyimpan. Isi tetap tersimpan di kartu "Menunggu konfirmasi".', ok ? '' : 'red'); });
    }, function () { o.periksa = false; });
  }
  function opBuang(opId) {
    var o = OPS[opId]; if (!o) return;
    var lama = Date.now() - o.e.dibuat > OP_UMUR;
    if (!(o.st === 'aman' || o.st === 'hilang' || (lama && o.st === 'cek'))) return;   // yang masih diurus Firestore tidak boleh dibuang
    if (!arm('opb' + opId)) { opSegar(); return; }
    opSelesai(opId);
  }
  function opLabel(o) {
    return ({ kirim: 'sedang mengirim', tertunda: 'menunggu server', cek: 'belum bisa diperiksa', aman: 'belum tersimpan di server', hilang: 'sudah pernah tercatat, lalu dihapus' })[o.st] || o.st;
  }
  function opHtml(jenis) {
    var kol = jenis === 'ib' ? ['ipay', 'iexp'] : ['pay', 'exp'];
    var l = Object.keys(OPS).map(function (k) { return OPS[k]; }).filter(function (o) { return kol.indexOf(o.e.koleksi) >= 0; }).sort(function (a, b) { return a.e.dibuat - b.e.dibuat; });
    var info = opRusak ? '<p class="sm err">' + opRusak + ' catatan operasi yang rusak dibuang saat dimuat.</p>' : '';
    if (!l.length) return info ? '<div class="card">' + info + '</div>' : '';
    return '<div class="card"><h2>Menunggu konfirmasi (' + l.length + ')</h2>' + info + l.map(function (o) {
      var lama = Date.now() - o.e.dibuat > OP_UMUR, tb = '';
      var teks = {
        kirim: 'Sedang mengirim…',
        tertunda: 'Menunggu server. Tersimpan di perangkat ini dan dikirim otomatis saat tersambung. Jangan dicatat ulang.',
        cek: 'Belum bisa diperiksa (offline atau tidak ada izin baca). Jangan dicatat ulang dulu.',
        aman: 'Belum tersimpan di server. Aman dikirim ulang.',
        hilang: 'Sudah pernah tercatat, lalu dihapus. Tidak dikirim ulang.'
      }[o.st] || '';
      if (o.st === 'cek') tb += '<button class="btn ghost sm2" type="button" data-a="opcek" data-id="' + esc(o.e.opId) + '">Periksa lagi</button> ';
      if (o.st === 'aman') tb += '<button class="btn sm2" type="button" data-a="opkirim" data-id="' + esc(o.e.opId) + '">Kirim ulang</button> ';
      if (o.st === 'aman' || o.st === 'hilang' || (lama && o.st === 'cek')) tb += '<button class="btn ghost sm2" type="button" data-a="opbuang" data-id="' + esc(o.e.opId) + '">' + (armed === 'opb' + o.e.opId ? 'Ketuk lagi untuk membuang' : 'Buang') + '</button>';
      return '<p class="sm"><b>' + esc(o.e.ringkas) + '</b><br>' + esc(teks) + (lama ? ' <b>Kedaluwarsa (lebih dari 30 hari): periksa dulu sebelum dibuang.</b>' : '') + '</p>' + (tb ? '<div class="row">' + tb + '</div>' : '');
    }).join('') + '</div>';
  }
  function opSegar() {
    var bx = document.querySelectorAll('.opbox');
    for (var i = 0; i < bx.length; i++) bx[i].innerHTML = opHtml(bx[i].getAttribute('data-k'));
  }
  /** Setelah muat: pulihkan konteks operasi milik akun dan room ini. TIDAK mengirim apa pun; Firestore yang me-replay tulisan tertunda. */
  function opPulihkan() {
    var d = opDaftarLS();
    opRusak = d.rusak;   // ditampilkan di kartu (catatan umum terhapus oleh pemuatan data)
    d.ada.forEach(function (e) {
      if (OPS[e.opId]) return;
      OPS[e.opId] = { e: e, st: 'cek', un: null, kirim: false, sn: null };
      opPantau(OPS[e.opId]);
    });
    if (!opMemantau) {
      opMemantau = true;
      // tab lain membuat atau menyelesaikan operasi: ikuti, tanpa koordinasi tambahan (ID deterministik + log hanya-buat yang menjaga kebenaran)
      window.addEventListener('storage', function (ev) {
        if (!ev.key || ev.key.indexOf(opAwalKunci()) !== 0) return;
        var ada = {}; opDaftarLS().ada.forEach(function (e) { ada[e.opId] = e; });
        Object.keys(OPS).forEach(function (k) { if (!ada[k]) opSelesai(k); });
        Object.keys(ada).forEach(function (k) { if (!OPS[k]) { OPS[k] = { e: ada[k], st: 'cek', un: null, kirim: false, sn: null }; opPantau(OPS[k]); } });
        opSegar();
      });
    }
    opSegar();
  }
  var GAGAL_OP = 'Gagal menyimpan. Isinya tidak hilang: kirim ulang atau buang lewat kartu "Menunggu konfirmasi" di bawah.';

  /* ----- BAGIAN 3.2 · Kode Anggota: label, jenis, digit, validasi, pencarian, cek kembar ----- */
  /* Kode identitas anggota: field di database tetap `nim`, hanya labelnya yang diatur per room (cfg/main). */
  /* Aturannya ada di kode.js (murni, cfg lewat parameter); di sini pembungkus tipis yang membaca CFG. */
  function labelKode() { return KD.labelKode(CFG); }
  function kodeTampil() { return KD.kodeTampil(CFG); }
  function kodeJenis() { return KD.kodeJenis(CFG); }
  function kodeDigit() { return KD.kodeDigit(CFG); }
  // papan ketik angka: ikut jenis kode bila sudah diatur; bila belum, tebak dari label (NIM, NIS, No. Absen)
  function kodeAngka() { return CFG.kodeJenis ? CFG.kodeJenis === 'angka' : /^(nim|nis|no\.? ?absen)$/i.test(labelKode()); }
  /** Pemeriksaan kode terhadap aturan room. Mengembalikan teks masalah, atau '' bila sesuai (kode kosong tidak diperiksa di sini). */
  function cekKode(kode) { return KD.cekKode(CFG, kode); }
  var kodeDiperingatkan = '';   // kode yang sudah diperingatkan: ketukan kedua dengan isi yang sama tetap disimpan
  /** true bila kode boleh disimpan; bila tidak sesuai aturan, tampilkan peringatan dan minta ketuk sekali lagi. */
  function lolosKode(kode, id, msg) {
    var p = kodeTampil() ? cekKode(kode) : '';
    if (!p) { kodeDiperingatkan = ''; return true; }
    var kunciPeringatan = id + '|' + kode;
    if (kodeDiperingatkan === kunciPeringatan) { kodeDiperingatkan = ''; return true; }
    kodeDiperingatkan = kunciPeringatan;
    msg.className = 'err';
    msg.textContent = p + '. Ketuk sekali lagi untuk tetap menyimpan.';
    return false;
  }
  /** Atribut <option> anggota untuk lembar pemilih (lembar itu di luar fungsi utama, jadi datanya dititipkan di sini). */
  function atrKode(m) {
    return kodeTampil() && m.nim
      ? ' data-sub="' + esc(labelKode() + ' ' + m.nim) + '" data-kode="' + esc(m.nim) + '" data-cari="' + esc('Cari nama atau ' + labelKode()) + '"'
      : '';
  }
  function teksKode(m) { return kodeTampil() && m.nim ? ' (' + esc(m.nim) + ')' : ''; }
  function cocokCari(m, f) {
    return !f || m.nama.toLowerCase().indexOf(f) > -1 || (kodeTampil() && String(m.nim || '').toLowerCase().indexOf(f) > -1);
  }
  function subKode(m) { return kodeTampil() ? '<small>' + esc(m.nim ? labelKode() + ' ' + m.nim : 'tanpa ' + labelKode()) + '</small>' : ''; }
  function phCari() { return esc(kodeTampil() ? 'Cari nama / ' + (labelKode().length > 8 ? 'kode' : labelKode()) : 'Cari nama'); }   /* label panjang terpotong di HP */
  function opsiUrutKode() { return kodeTampil() ? '<option value="nim">' + esc('Urut ' + labelKode()) + '</option>' : ''; }
  function urutDipakai() { return sortBy === 'nim' && !kodeTampil() ? 'nama' : sortBy; }

  function nimDipakai(nim, kecuali) {
    return !!nim && M.some(function (m) { return m.nim === nim && m.id !== kecuali; });
  }

  /* ----- BAGIAN 3.3 · Kode acak buatan sistem. Mengikuti jenis dan jumlah digit di Label identitas anggota.
   * Panjang 5 hanyalah NILAI BAWAAN saat jumlah digit dikosongkan; bukan batas minimum (kode yang lebih pendek
   * tetap valid bila sesuai pengaturan). Huruf besar saja, tanpa karakter yang mudah tertukar (I, L, O, 0, 1). */
  function panjangKodeAcak() { return KD.panjangKodeAcak(CFG); }
  /** Buat `butuh` kode unik yang belum ada di `dipakai` (objek kode -> 1). Hasil: { kode: [...] } atau { err: 'teks' }. Logikanya di kode.js. */
  function buatKodeBanyak(dipakai, butuh) { return KD.buatKodeBanyak(CFG, dipakai, butuh); }
  function kodeTerpakai(tambahan) {
    var o = {};
    M.forEach(function (m) { if (m.nim) o[m.nim] = 1; });
    (tambahan || []).forEach(function (k) { if (k) o[k] = 1; });
    return o;
  }
  var ACAK_IMPOR = {};   // kunci baris pratinjau (nama + urutan) -> kode acak, supaya bertahan saat pratinjau digambar ulang

  /* =========================================================
   * BAGIAN 4 · ROOM (banyak kelompok dalam satu aplikasi)
   * Tanggung jawab: kode room, daftar room di perangkat ini, masuk/buat room, peran (Host/pengurus), serta ekspor/cetak/cadangan data room.
   * Sub-bagian: 4.1 kode room dan daftar, 4.2 peran dan masuk/buat room, 4.3 data lama dan ekspor/cetak, 4.4 pengurus dan Host.
   * Catatan: pembuatan room menulis dokumen anggota Host dan akses/pembuat dalam satu batch (diwajibkan firestore.rules).
   * ========================================================= */
  /* ----- BAGIAN 4.1 · Kode room, daftar room di perangkat ini, dan penyalinan ----- */
  function normKode(s) { return String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); }
  function kodeSah(s) { return /^[A-Z0-9]{6,8}$/.test(s); }

  /** Ambil kode room dari ketikan atau tempelan: bisa kode biasa, atau tautan undangan (...?r=KODE). Hasil selalu kapital. */
  function ambilKode(raw) {
    var t = String(raw || '').trim(), m = t.match(/[?&]r=([^&#\s]+)/i);
    if (m) { try { m = decodeURIComponent(m[1]); } catch (e) { m = m[1]; } return normKode(m).slice(0, 8); }
    return normKode(t).slice(0, 8);
  }

  /** Pesan singkat melayang (toast) */
  var toastT = 0;
  function toast(teks) {
    var el = document.getElementById('toast');
    if (!el) {
      el = document.createElement('div');
      el.id = 'toast'; el.setAttribute('role', 'status'); el.setAttribute('aria-live', 'polite');
      document.body.appendChild(el);
    }
    el.textContent = teks;
    el.classList.add('on');
    clearTimeout(toastT);
    toastT = setTimeout(function () { el.classList.remove('on'); }, 4000);
  }

  /** Tombol "Tempel kode": baca clipboard, isi kolom kode room. Bila izin ditolak, tampilkan toast petunjuk. */
  function tempelKode() {
    var el = $('#rk'); if (!el) return;
    var cadangan = 'Izin clipboard ditolak. Tekan lama di kolom kode, lalu pilih Tempel.';
    if (!navigator.clipboard || !navigator.clipboard.readText) { toast(cadangan); el.focus(); return; }
    navigator.clipboard.readText().then(function (t) {
      var k = ambilKode(t);
      if (!k) { toast('Clipboard kosong atau tidak berisi kode room.'); el.focus(); return; }
      el.value = k; el.focus();
    }).catch(function () { toast(cadangan); el.focus(); });
  }

  /** Kolom kode room otomatis kapital (nilai sebenarnya, bukan hanya tampilan); tautan undangan yang ditempel diubah jadi kodenya. */
  document.addEventListener('input', function (e) {
    var el = e.target;
    if (!el || el.id !== 'rk') return;
    var pos = el.selectionStart, awal = el.value, baru = ambilKode(awal);
    if (baru === awal) return;
    var adaTautan = /[?&]r=/i.test(awal);
    el.value = baru;
    try { var q = adaTautan ? baru.length : ambilKode(awal.slice(0, pos)).length; el.setSelectionRange(q, q); } catch (er) {}
  });

  /** Isian kode room + tombol Tempel + petunjuk (dipakai halaman Room dan Tambah room) */
  function kotakKode() {
    return '<div class="rk-row"><div class="rk-in">' +
        '<input id="rk" class="rk" placeholder="Mis. KT7M4XR2" autocapitalize="characters" autocorrect="off" autocomplete="off" spellcheck="false" aria-label="Kode room" aria-describedby="rkh">' +
        '<button type="button" class="rk-tempel" data-a="tk" aria-label="Tempel kode dari clipboard">Tempel</button></div>' +
      '<button class="btn" type="button" data-a="jr">Masuk</button></div>' +
      '<p id="rkh" class="sm rk-hint">Pernah masuk sebelumnya? Tempel tautan undangan atau ketik ulang kode room.</p>';
  }
  function daftarRoom() {
    try {
      var a = JSON.parse(lsGet('kk-rooms') || '[]');
      return Array.isArray(a) ? a.filter(function (r) { return r && kodeSah(r.kode); }) : [];
    } catch (e) { return []; }
  }
  function simpanRoom(kode, nama) {
    var a = daftarRoom().filter(function (r) { return r.kode !== kode; });
    a.unshift({ kode: kode, nama: nama || kode });
    lsSet('kk-rooms', JSON.stringify(a.slice(0, 12)));
  }
  function lupakanRoom(kode) {
    lsSet('kk-rooms', JSON.stringify(daftarRoom().filter(function (r) { return r.kode !== kode; })));
  }
  function muatUlang() { if (location.search) location.replace(location.pathname); else location.reload(); }
  function pilihRoom(kode, nama) { simpanRoom(kode, nama); lsSet('kk-room-aktif', kode); muatUlang(); }

  /** Pintasan ke data satu room: groups/{kode}/... */
  function ruang(kode) {
    var root = fdb.collection('groups').doc(kode);
    return {
      collection: function (c) { return root.collection(c); },
      doc: function (p) { var a = p.split('/'); return root.collection(a[0]).doc(a[1]); },
      batch: function () { return fdb.batch(); }
    };
  }

  // Kode room baru: 8 karakter, minimal 2 huruf dan 2 angka, tanpa pola yang mudah ditebak
  // (aturan yang sama dikunci di Firestore Rules, kecuali pola berulang yang hanya dicek di sini)
  function kodeLemah(k) {
    var n = k.length, i, j;
    if ((k.match(/[0-9]/g) || []).length < 2 || (k.match(/[A-Z]/g) || []).length < 2) return true;
    if (/(.)\1{3}/.test(k)) return true;                       // 4 karakter sama berurutan
    function urut(t) {                                          // naik atau turun, mis. ABCD / 4321
      var a = true, d = true;
      for (i = 1; i < t.length; i++) {
        var c = t.charCodeAt(i) - t.charCodeAt(i - 1);
        if (c !== 1) a = false;
        if (c !== -1) d = false;
      }
      return a || d;
    }
    if (urut(k.slice(0, 4)) || urut(k.slice(n - 4))) return true;   // urutan di depan atau belakang
    for (j = 1; j <= 4; j++) {                                  // pola ulang: ABABABAB, ABCDABCD
      if (n % j) continue;
      var u = k.slice(0, j), ok = true;
      for (i = j; i < n; i += j) if (k.substr(i, j) !== u) { ok = false; break; }
      if (ok) return true;
    }
    return false;
  }
  function buatKode() {
    var k, t = 0;
    do {
      var a = new Uint8Array(8);
      crypto.getRandomValues(a);
      k = Array.prototype.map.call(a, function (v) { return ALFABET.charAt(v % 32); }).join('');
    } while (kodeLemah(k) && ++t < 200);
    return k;
  }
  function kodeBebas(sisa) {
    var k = buatKode();
    return fdb.collection('groups').doc(k).get().then(function (s) {
      if (!s.exists) return k;
      if (sisa <= 1) throw new Error('kode');
      return kodeBebas(sisa - 1);
    });
  }

  function salin(teks, tombol) {
    var ok = false;
    try { navigator.clipboard.writeText(teks); ok = true; } catch (e) {}
    if (!ok) {
      var ta = document.createElement('textarea');
      ta.value = teks; document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); } catch (e2) {}
      document.body.removeChild(ta);
    }
    if (tombol) tombol.textContent = 'Tersalin';
  }

  /* ----- BAGIAN 4.2 · Peran dan masuk/buat room ----- */
  function namaPeran() { return isDev ? (devKuasa ? 'Dev' : 'Dev · lihat') : isHost ? 'Host' : canEdit ? 'Bendahara' : akuId() ? 'Anggota (hanya lihat)' : 'Tamu (hanya lihat)'; }

  function terapkanPeran() {
    var u = auth && auth.currentUser;
    var p = u ? ROLES[u.uid] : '';
    isDev = !!u && u.uid === DEV_UID;
    var asli = p === 'host' || p === 'bendahara';
    devKuasa = isDev && (asli || devEdit);       // di room orang lain, Dev hanya melihat sampai mengaktifkan edit
    canEdit = asli || devKuasa;
    isHost = p === 'host' || devKuasa;
    if (isDev && KODE) {
      var ka = 'kk-aud-' + KODE;
      if (Date.now() - parseInt(lsGet(ka) || '0', 10) > 30 * 60000) { lsSet(ka, String(Date.now())); audit(KODE, RNAMA, 'Masuk room', asli ? 'Dev membuka room (pengurus)' : 'Dev membuka room (mode lihat)'); }
    }
    renderHero();
    if (!canEdit && tab === 'catat') tab = 'home';
    if (!canEdit && (sub === 'anggota' || sub === 'iuran' || sub === 'data' || sub === 'tautan')) sub = '';
    if (canEdit && db && !unsubAkuns) langgananAkun();
    if (canEdit && db && !isDev) periksaAtribusi();
    if (!isHost && !canEdit && sub === 'kelola') sub = '';
    if (!isHost && (sub === 'pengurus' || sub === 'bayar' || sub === 'fitur')) sub = '';
    pengingat = '';
    show();
  }

  function masukRoom() {
    var k = ambilKode($('#rk').value), msg = $('#rmsg');
    if (!kodeSah(k)) { msg.className = 'err'; msg.textContent = 'Kode terdiri dari 6 sampai 8 huruf atau angka.'; return; }
    if (!(auth && auth.currentUser)) { msg.className = 'err'; msg.textContent = 'Masuk dengan akun Google dulu untuk bergabung ke room.'; bukaLogin(); return; }
    msg.className = 'sm'; msg.textContent = 'Mencari room…';
    fdb.collection('groups').doc(k).get().then(function (s) {
      if (!s.exists) { msg.className = 'err'; msg.textContent = 'Kode tidak ditemukan. Periksa lagi kodenya.'; return; }
      pilihRoom(k, s.data().nama);
    }).catch(function () { msg.className = 'err'; msg.textContent = 'Belum bisa menghubungi server. Cek internet.'; });
  }

  function buatRoom(tombol) {
    var u = auth && auth.currentUser, msg = $('#rmsg');
    if (!u) { msg.className = 'err'; msg.textContent = 'Masuk atau daftar akun dulu.'; return; }
    var nama = $('#rn').value.trim().replace(/\s+/g, ' ').slice(0, 40);
    var nomAwal = num($('#rb').value);
    // Semua isian wajib: yang belum sah diberi bingkai merah sekaligus, pesannya menyebut apa saja yang kurang
    var kurang = [['rn', nama.length < 3, 'nama room (minimal 3 huruf)'], ['rp', !$('#rp').value, 'periode kas'], ['rta', !$('#rta').value, 'jenis anggota'],
      ['rb', !(nomAwal >= 1 && nomAwal < 1000000000000), 'nominal kas (lebih dari 0)']].filter(function (x) {
      $('#' + x[0]).classList.toggle('salah', x[1]); return x[1];
    });
    $('#bmsg').textContent = kurang.length ? 'Lengkapi dulu: ' + kurang.map(function (x) { return x[2]; }).join(', ') + '.' : '';
    if (kurang.length) { msg.textContent = ''; $('#' + kurang[0][0]).parentNode.scrollIntoView({ block: 'center', behavior: 'smooth' }); return; }
    msg.className = 'sm'; msg.textContent = 'Membuat room…';
    tombol.disabled = true;
    var kelompok = $('#rta').value === 'kelompok';
    var kodeBaru, periode = $('#rp').value;
    // Percobaan yang terputus (isian sama, < 24 jam) DILANJUTKAN dengan kode yang sama, agar mengulang tidak membuat room kedua.
    var ingat = 'kk-buat:' + u.uid, tanda = JSON.stringify([nama, periode, kelompok]), lama = null;
    try { lama = JSON.parse(lsGet(ingat) || 'null'); } catch (e) {}
    var lanjut = !!lama && lama.tanda === tanda && Date.now() - lama.ts < 86400000;
    /** true bila langkah itu sudah tercatat di server; percobaan baru tidak perlu memeriksa. */
    var sudah = function (ref) { return lanjut ? ref.get({ source: 'server' }).then(function (s) { return s.exists; }) : Promise.resolve(false); };
    var lambat = setTimeout(function () { msg.textContent = 'Masih menunggu server. Bila aplikasi ditutup, isi data yang sama lagi: room tidak akan dobel.'; }, 8000);
    (lanjut ? Promise.resolve(lama.kode) : kodeBebas(5)).then(function (kode) {
      kodeBaru = kode;
      lsSet(ingat, JSON.stringify({ kode: kode, tanda: tanda, ts: lanjut ? lama.ts : Date.now() }));
      return sudah(fdb.collection('groups').doc(kode));
    }).then(function (ada) {
      if (ada) return;
      var root = fdb.collection('groups').doc(kodeBaru), b = fdb.batch();
      var roles = { label: {} };
      roles[u.uid] = 'host';
      roles.label[u.uid] = u.email || 'Host';
      b.set(root, { nama: nama, dibuat: Date.now() });                      // dokumen room: hanya nama dan dibuat (terbaca semua pengguna login)
      b.set(root.collection('akses').doc('pembuat'), { uid: u.uid });        // UID pembuat: hanya terbaca pengurus
      b.set(root.collection('akses').doc('roles'), roles);
      return b.commit();
    }).then(function () { return sudah(ruang(kodeBaru).doc('akun/' + u.uid)); }).then(function (ada) {
      if (ada) return;
      // Host pembuat menautkan dirinya ke anggota BARU yang dibuat di batch yang sama (keputusan C); dokumen roles sudah ada.
      var r = ruang(kodeBaru), b2 = fdb.batch(), ts = Date.now(), mref = r.collection('members').doc(), mid = mref.id;
      var namaHost = (u.displayName || (u.email || '').split('@')[0] || 'Host').trim().slice(0, 100) || 'Host';
      var mulai = periode === 'minggu' ? senin(today()) : today().slice(0, 7), dm = { nama: namaHost, nim: '', mulai: mulai, aktif: true, ts: ts };
      if (kelompok) dm = { nama: namaHost, nim: '', mulai: mulai, aktif: false, selesai: PENGELOLA_SELESAI, ts: ts };   // Host room kelompok = pengelola, bukan kelompok penagih
      b2.set(mref, dm);
      b2.set(r.doc('akun/' + u.uid), { uid: u.uid, status: 'terverifikasi', nim: '', namaAkun: namaHost, email: u.email, ts: ts, mid: mid, oleh: u.uid });
      b2.set(r.doc('tautMid/' + mid), { uid: u.uid, ts: ts, oleh: u.uid });
      return b2.commit();
    }).then(function () { return sudah(ruang(kodeBaru).doc('cfg/main')); }).then(function (ada) {
      if (ada) return;
      var r = ruang(kodeBaru), b3 = fdb.batch();
      b3.set(r.doc('cfg/main'), { base: nomAwal, naik: [], periode: periode, tipeAnggota: kelompok ? 'kelompok' : 'individu' });
      b3.set(r.collection('log').doc(), { ts: Date.now(), aksi: 'Room dibuat', ket: nama + ' (nominal ' + rp(nomAwal) + ')', uid: u.uid });
      return b3.commit();
    }).then(function () { clearTimeout(lambat); lsSet(ingat, ''); pilihRoom(kodeBaru, nama); })
      .catch(function () {
        clearTimeout(lambat);
        tombol.disabled = false;
        msg.className = 'err';
        msg.textContent = 'Gagal membuat room. Cek internet dan coba lagi.';
      });
  }

  /* ----- BAGIAN 4.3 · Data lama, unduh cadangan, ringkasan, cetak dan ekspor kas ----- */
  /** Cek apakah masih ada data Kas Kelas versi lama (di luar room) yang belum dipindahkan. */
  function cekDataLama() {
    if (!isHost || !KODE || lsGet('kk-salin-' + KODE)) return;
    if (M.length || P.length || X.length) return;
    fdb.collection('members').limit(1).get().then(function (s) {
      var b = $('#lama');
      if (b && !s.empty) b.hidden = false;
    }).catch(function () {});
  }

  function salinDataLama(tombol) {
    var msg = $('#slmsg'), nm = ['members', 'pay', 'exp', 'log'];
    msg.className = 'sm'; msg.textContent = 'Membaca data lama…';
    tombol.disabled = true;
    Promise.all(nm.map(function (c) { return fdb.collection(c).get(); }).concat([fdb.doc('cfg/main').get()]))
      .then(function (h) {
        var op = [];
        nm.forEach(function (c, i) {
          h[i].docs.forEach(function (d) { op.push([db.collection(c).doc(d.id), d.data()]); });
        });
        if (h[4].exists) op.push([db.doc('cfg/main'), h[4].data()]);
        var p = Promise.resolve(), n = 0;
        for (var i = 0; i < op.length; i += 400) {
          (function (potong) {
            p = p.then(function () {
              var b = fdb.batch();
              potong.forEach(function (o) { b.set(o[0], o[1]); });
              return b.commit().then(function () { n += potong.length; msg.textContent = 'Menyalin… ' + n + ' dari ' + op.length; });
            });
          })(op.slice(i, i + 400));
        }
        return p.then(function () { return op.length; });
      })
      .then(function (n) {
        lsSet('kk-salin-' + KODE, '1');
        msg.className = 'ok';
        msg.textContent = n + ' data berhasil disalin ke room ini. Data lama tidak dihapus.';
      })
      .catch(function () {
        tombol.disabled = false;
        msg.className = 'err';
        msg.textContent = 'Penyalinan gagal. Cek internet lalu ketuk lagi (aman diulang).';
      });
  }

  function unduh(nama, teks, tipe) {
    var url = URL.createObjectURL(new Blob([teks], { type: tipe }));
    var a = document.createElement('a');
    a.href = url; a.download = nama;
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
  }
  function namaBerkas(ext) { return 'kas-' + (KODE || 'room').toLowerCase() + '-' + today() + '.' + ext; }
  function unduhCadangan() {
    var isi = { versi: 2, room: RNAMA, kode: KODE, waktu: new Date().toISOString(), cfg: CFG, fitur: FITUR, bayar: BAYAR, members: M, pay: P, exp: X, log: LOG, iur: IUR, ipay: IP, iexp: IX };
    unduh(namaBerkas('json'), JSON.stringify(isi, null, 1), 'application/json');
    var dm = $('#dmsg'); if (dm) dm.textContent = 'Cadangan diunduh: ' + M.length + ' anggota, ' + P.length + ' catatan kas, ' + X.length + ' catatan lain, ' + IUR.length + ' iuran bersama.';
  }
  function teksRingkasKas() {
    var saldo = sum(P, jml) + sum(X.filter(function (x) { return x.kind === 'masuk'; }), jml) - sum(X.filter(function (x) { return x.kind !== 'masuk'; }), jml);
    var akt = D.filter(isAktif), belum = akt.filter(function (m) { return m.kurang > 0; });
    var t = [(RNAMA ? RNAMA + ' · ' : '') + 'Rekap kas', 'Per ' + tglID(today()),
      'Saldo di tangan bendahara: ' + rp(saldo),
      (akt.length - belum.length) + ' dari ' + akt.length + ' anggota lunas' + (belum.length ? ' · total tunggakan ' + rp(sum(belum, function (m) { return m.kurang; })) : '')];
    if (belum.length) t.push('', 'Belum lunas (' + belum.length + '):', belum.slice().sort(byNama).map(function (m) { return '- ' + m.nama + ' (kurang ' + rp(m.kurang) + ')'; }).join('\n'));
    else t.push('', 'Semua anggota sudah lunas.');
    return t.join('\n');
  }
  /** Cetak / simpan PDF: rekap kas dan status semua anggota, lewat dialog cetak bawaan browser. */
  function cetakRekap() {
    var saldo = sum(P, jml) + sum(X.filter(function (x) { return x.kind === 'masuk'; }), jml) - sum(X.filter(function (x) { return x.kind !== 'masuk'; }), jml);
    var akt = D.filter(isAktif), belum = akt.filter(function (m) { return m.kurang > 0; });
    var urut = D.slice().sort(byNama);   /* laporan dibagikan ke luar aplikasi: tanpa kode anggota */
    var baris = urut.map(function (m) {
      return '<tr><td>' + esc(m.nama) + '</td>' + (KELOMPOK() ? '<td>' + orangKini(m) + '</td>' : '') +
        '<td>' + (isPengelola(m) ? 'Host (Pengelola)' : (isAktif(m) ? (m.kurang > 0 ? 'Belum lunas' : 'Lunas') : 'Nonaktif')) + '</td>' +
        '<td class="r">' + rp(m.paid) + '</td><td class="r">' + rp(m.tagih) + '</td><td class="r">' + (m.kurang > 0 ? rp(m.kurang) : '-') + '</td><td class="r">' + (m.dimuka > 0 ? rp(m.dimuka) : '-') + '</td></tr>';
    }).join('');
    var h = '<h1>' + esc(RNAMA || 'Kas') + ' &middot; Rekap kas</h1><p class="ct-tgl">Per ' + esc(tglID(today())) + '</p>' +
      '<div class="ct-ring"><div><small>Saldo di tangan bendahara</small><b>' + rp(saldo) + '</b></div>' +
      '<div><small>Anggota lunas</small><b>' + (akt.length - belum.length) + ' dari ' + akt.length + '</b></div>' +
      '<div><small>Total tunggakan</small><b>' + rp(sum(belum, function (m) { return m.kurang; })) + '</b></div></div>' +
      '<table><thead><tr><th>Nama</th>' + (KELOMPOK() ? '<th>Orang ' + esc(bln(cur())) + '</th>' : '') + '<th>Status</th><th class="r">Dibayar</th><th class="r">Ditagih</th><th class="r">Kurang</th><th class="r">Bayar di muka</th></tr></thead><tbody>' +
      (baris || '<tr><td colspan="8">Belum ada anggota.</td></tr>') + '</tbody></table><p class="ct-ft">Dibuat dengan Kaskita</p>';
    var el = document.createElement('div'); el.id = 'cetak'; el.innerHTML = h; document.body.appendChild(el);
    document.body.classList.add('mencetak');
    var judul = document.title;
    document.title = namaBerkas('pdf').replace(/\.pdf$/, '');   /* nama berkas PDF bawaan */
    var bersih = function () {
      window.removeEventListener('afterprint', bersih);
      document.body.classList.remove('mencetak'); document.title = judul;
      if (el.parentNode) el.parentNode.removeChild(el);
    };
    window.addEventListener('afterprint', bersih);
    setTimeout(function () { try { window.print(); } catch (e) { bersih(); } }, 60);
  }
  /** "4/25" periode berjalan, atau '-' bila belum ditagih. */
  function orangKini(m) { var r = m.rows.filter(function (x) { return x.b === cur(); })[0]; return r ? orangBayar(m, r) : '-'; }
  function unduhRekap() {
    var q = function (v) { return '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"'; };
    var baris = [['Nama'].concat(['Status', 'Mulai ditagih', 'Total dibayar', 'Total ditagih', 'Kurang', 'Bayar di muka'], KELOMPOK() ? ['Orang terbayar ' + bln(cur())] : []).map(q).join(',')];
    D.slice().sort(byNama).forEach(function (m) {
      baris.push([m.nama].concat([isPengelola(m) ? 'Host (Pengelola)' : (isAktif(m) ? (m.kurang > 0 ? 'Belum lunas' : 'Lunas') : 'Nonaktif'), isPengelola(m) ? '' : m.mulai, m.paid, m.tagih, m.kurang, m.dimuka], KELOMPOK() ? ['="' + orangKini(m) + '"'] : []).map(q).join(','));
    });
    unduh(namaBerkas('csv'), baris.join('\r\n'), 'text/csv;charset=utf-8');
    note('Rekap kas ' + D.filter(anggotaSungguhan).length + ' anggota diunduh (bisa dibuka di Excel).');
  }

  /* ----- BAGIAN 4.4 · Pengurus dan Host ----- */
  function tulisPeran(nr, aksi, ket) {
    var me = auth.currentUser.uid;   // mengubah peran sendiri (serah terima): peran saat kejadian tidak bisa divalidasi sesudahnya, jadi tidak diatribusikan
    return simpan(function (b) { b.set(db.doc('akses/roles'), nr); }, aksi, ket, '', nr[me] !== ROLES[me] ? null : undefined);
  }
  function salinanPeran() {
    var nr = JSON.parse(JSON.stringify(ROLES));
    if (!nr.label) nr.label = {};
    return nr;
  }
  function tambahPengurus() {
    var uid = $('#pu').value.trim(), nama = $('#pn').value.trim().replace(/\s+/g, ' ').slice(0, 30), msg = $('#pmsg2');
    if (!/^[A-Za-z0-9]{20,40}$/.test(uid)) { msg.className = 'err'; msg.textContent = 'Kode akun tidak valid. Minta yang bersangkutan menyalinnya dari Pengaturan > Akun.'; return; }
    if (ROLES[uid]) { msg.className = 'err'; msg.textContent = 'Akun itu sudah menjadi pengurus.'; return; }
    var nr = salinanPeran();
    nr[uid] = 'bendahara';
    nr.label[uid] = nama || 'Bendahara';
    msg.className = 'sm'; msg.textContent = 'Menyimpan…';
    $('#pu').value = $('#pn').value = '';
    tulisPeran(nr, 'Tambah pengurus', nr.label[uid]).then(function (ok) {
      var el = $('#pmsg2');
      if (el) { el.className = ok ? 'ok' : 'err'; el.textContent = ok ? 'Ditambahkan sebagai bendahara.' : 'Gagal menyimpan.'; }
    });
  }
  function hapusPengurus(uid) {
    if (!arm('prm' + uid) || ROLES[uid] !== 'bendahara') return;
    var nr = salinanPeran(), nm = nr.label[uid] || 'Bendahara';
    delete nr[uid]; delete nr.label[uid];
    tulisPeran(nr, 'Hapus pengurus', nm);
  }
  function alihHost(uid) {
    var u = auth.currentUser;
    if (!arm('th' + uid) || ROLES[uid] !== 'bendahara' || !u) return;
    var nr = salinanPeran(), nm = nr.label[uid] || 'Bendahara';
    if (isDev && ROLES[u.uid] !== 'host') {
      // Dev menunjuk Host baru: Host lama turun jadi bendahara
      Object.keys(nr).forEach(function (k) { if (k !== 'label' && nr[k] === 'host') nr[k] = 'bendahara'; });
      nr[uid] = 'host';
      tulisPeran(nr, 'Tunjuk Host baru', 'Host baru: ' + nm);
      return;
    }
    nr[uid] = 'host';
    nr[u.uid] = 'bendahara';
    tulisPeran(nr, 'Alih jabatan Host', 'Host baru: ' + nm);
  }

  /* =========================================================
   * BAGIAN 5 · PERHITUNGAN IURAN
   * Tanggung jawab: tarif per periode (nominal), jumlah orang untuk room kelompok, dan hitung() yang menurunkan tagihan/terbayar/kurang tiap anggota.
   * Sub-bagian: 5.1 nominal, 5.2 room kelompok, 5.3 hitungan akhir (hitung, derive).
   * Catatan: hasil turunan masuk ke D (BAGIAN 2). Anggota nonaktif tetap dihitung sampai "selesai"; catatan Host (Pengelola) memakai selesai = '0000-00'.
   * ========================================================= */

  /* ----- BAGIAN 5.1 · Nominal iuran per periode ----- */
  /** Nominal iuran yang berlaku pada bulan b ('YYYY-MM'). */
  function nominal(b) { return IU.nominal(CFG, b); }   // rumus di iuran.js

  /* ----- BAGIAN 5.2 · Room kelompok: satu anggota = satu kelompok berisi beberapa orang ----- */
  var KELOMPOK = function () { return CFG.tipeAnggota === 'kelompok'; };
  /** Jumlah orang yang berlaku pada periode b. m.jumlah = [{ dari, n }]. Selalu minimal 1. */
  function jumlahPada(m, b) { return IU.jumlahPada(CFG, m, b); }   // rumus di iuran.js
  function tagihanPer(m, b) { return IU.tagihanPer(CFG, m, b); }
  /** Status orang pada satu baris periode, mis. "4/25". */
  function orangBayar(m, r) { var n = jumlahPada(m, r.b); return Math.min(n, Math.floor(r.c / nominal(r.b))) + '/' + n; }
  /** Periode berjalan + tunggakan terlama (maksimal 2), untuk daftar anggota. */
  function ringkasOrang(m) {
    var kini = cur(), ini = m.rows.filter(function (r) { return r.b === kini; })[0];
    var lama = m.rows.filter(function (r) { return r.b < kini && r.c < r.n; });
    var t = lama.slice(0, 2).map(function (r) { return bln(r.b) + ': ' + orangBayar(m, r); });
    if (lama.length > 2) t.push('+' + (lama.length - 2) + ' periode lagi');
    if (ini) t.push(bln(kini) + ': ' + orangBayar(m, ini));
    return t.length ? t.join(' · ') : jumlahPada(m, m.mulai || kini) + ' orang';
  }
  var bacaJumlah = KD.bacaJumlah;   // kode.js

  /* ----- BAGIAN 5.3 · Hitungan akhir per anggota (hitung) dan turunan ke D (derive) ----- */
  /**
   * Hitung satu anggota. Setiap pembayaran (urut tanggal) mengisi periode paling lama dulu (FIFO):
   * tunggakan -> periode berjalan -> periode depan (baris fut). Sisa yang kurang dari satu periode
   * menjadi cicilan periode berikutnya. Anggota nonaktif tidak punya periode depan: lebihnya milik kas.
   */
  function hitung(m) { return IU.hitung(CFG, m, P, X, cur()); }   // rumus di iuran.js

  function derive() {
    D = M.map(function (m) { return Object.assign({}, m, { mulai: IU.mulaiEfektif(CFG, m) }, hitung(m)); });
  }

  /* =========================================================
   * BAGIAN 6 · TAB DAN RENDER UTAMA
   * Tanggung jawab: kapsul penanda tab, kotak sapaan (header) beserta maskot dan popup room, navigasi tab, dan show()/fill() yang menggambar layar.
   * Sub-bagian: 6.1 kapsul penanda tab, 6.2 kotak sapaan, 6.3 navigasi dan penggambaran tab.
   * Catatan: listener load-time di bagian ini (resize, orientationchange, #nav, #modebar, #role) dipasang saat berkas dimuat.
   * ========================================================= */
  /* ----- BAGIAN 6.1 · Kapsul penanda tab universal (.lens): semua tema, semua grup tab -----
     Satu mekanisme untuk klik, geser jari, dan ubah ukuran layar. Elemen kapsul dipertahankan antar
     render (nav/modebar menulis ulang isinya), jadi gerakannya pakai CSS transition (--pill-transition)
     dari posisi terakhir. Gaya kapsul disalin dari tab aktif milik tema (border, bayangan, tekstur). */
  var PILL = {};
  var PILL_EL = { nav: '#nav', seg: '#modebar' };
  var SALIN = ['backgroundColor', 'backgroundImage', 'backgroundSize', 'backgroundPosition', 'backgroundRepeat',
    'borderTopWidth', 'borderRightWidth', 'borderBottomWidth', 'borderLeftWidth',
    'borderTopStyle', 'borderRightStyle', 'borderBottomStyle', 'borderLeftStyle',
    'borderTopColor', 'borderRightColor', 'borderBottomColor', 'borderLeftColor',
    'borderRadius', 'boxShadow', 'backdropFilter', 'webkitBackdropFilter', 'filter'];
  function pillUI() { return document.documentElement.getAttribute('data-ui') || ''; }
  function pillCair() { return pillUI() === 'liquid-glass'; }
  function pillKan(key, el, snap, coba) {
    if (!el || el.hidden) return;
    if (!el.offsetWidth) {          /* kontainer belum tampil (mis. layar belum siap): coba lagi sebentar */
      if ((coba || 0) < 12) setTimeout(function () { pillKan(key, $(PILL_EL[key]), true, (coba || 0) + 1); }, 80);
      return;
    }
    var b = el.querySelector('button[aria-pressed="true"]');
    if (!b) return;
    var ui = pillUI(), P = PILL[key] || (PILL[key] = {});
    var baru = !P.l || P.ui !== ui;
    if (baru) {
      if (P.l && P.l.parentNode) P.l.parentNode.removeChild(P.l);   /* buang kapsul gaya UI sebelumnya */
      if (P.o && P.o.parentNode) P.o.parentNode.removeChild(P.o);
      P.l = document.createElement('i'); P.l.className = 'lens'; P.ui = ui;
      Array.prototype.forEach.call(el.querySelectorAll('button'), function (x) { x.style.color = ''; x.style.transition = ''; });
    }
    var l = P.l;
    Array.prototype.slice.call(el.children).forEach(function (c) {   /* sapu kapsul yatim yang tersisa */
      if ((c.classList.contains('lens') && c !== l) || (c.classList.contains('lens-o') && c !== P.o)) el.removeChild(c);
    });
    if (l.parentNode !== el) el.appendChild(l);
    if (key === 'nav' && ui !== 'material-you' && P.o && P.o.parentNode) P.o.parentNode.removeChild(P.o);   /* lapisan luar hanya untuk Material You */
    warnaNav(el, b); ikutiNav(el, key);
    if (key === 'nav' && ui === 'material-you') { geserNav(el, l, b, baru || snap); return; }
    /* salin gaya tab aktif dari tema (tema kaca punya gaya kapsul sendiri di CSS) */
    var bs = el.querySelectorAll('button'), k;
    for (k = 0; k < bs.length; k++) bs[k].style.transition = 'none';
    if (ui !== 'liquid-glass' && ui !== 'glassmorphism') {
      el.classList.remove('pill');
      var cs = getComputedStyle(b);
      for (k = 0; k < SALIN.length; k++) l.style[SALIN[k]] = cs[SALIN[k]];
    } else {
      l.style.borderRadius = ui === 'glassmorphism' ? getComputedStyle(b).borderRadius : '';
    }
    el.classList.add('pill');
    getComputedStyle(b).color;
    for (k = 0; k < bs.length; k++) bs[k].style.transition = '';
    var x = b.offsetLeft + 'px', w = b.offsetWidth + 'px';
    l.style.top = b.offsetTop + 'px'; l.style.height = b.offsetHeight + 'px';
    var tok = P.tok = (P.tok || 0) + 1;
    if (baru || snap) {            /* posisi langsung, tanpa animasi (render pertama, ganti tema, ukuran layar berubah) */
      l.style.transition = 'none'; l.style.left = '0px'; l.style.width = w; l.style.translate = x; l.style.transform = '';
      void l.offsetWidth; l.style.transition = '';
      return;
    }
    if (l.style.translate === x && l.style.width === w && !l.style.transform) return;
    void l.offsetWidth;            /* kunci posisi awal (posisi jari bila baru dilepas) sebelum bergerak */
    requestAnimationFrame(function () {
      if (P.tok !== tok) return;
      l.style.transition = '';     /* aktifkan lagi CSS transition, lalu pindah ke tab tujuan */
      l.style.translate = x; l.style.width = w;   /* posisi lewat translate (GPU); left tetap 0 */
      if (pillCair()) {
        l.style.transform = 'scale(1.06, 1.14)';
        setTimeout(function () { if (P.tok === tok) l.style.transform = ''; }, 200);
      } else l.style.transform = '';
    });
  }
  /** Warna lapisan bawah (tab tidak aktif) dan atas (tertutup indikator) diambil dari gaya UI yang sedang dipakai. */
  var gelapDipantau = false;
  function warnaNav(el, b) {
    if (!gelapDipantau && window.matchMedia) {   /* mode gelap HP berubah saat aplikasi terbuka: warna diambil ulang */
      gelapDipantau = true;
      var mq = matchMedia('(prefers-color-scheme: dark)');
      if (mq.addEventListener) mq.addEventListener('change', pillSegarkan);
    }
    var lain = el.querySelector('button[aria-pressed="false"]');
    if (!lain) return;
    el.classList.remove('pill');
    b.style.transition = lain.style.transition = 'none';
    el.style.setProperty('--nav-aktif', getComputedStyle(b).color);
    el.style.setProperty('--nav-mati', getComputedStyle(lain).color);
    el.classList.add('pill');
    b.style.transition = lain.style.transition = '';
  }
  /** Potong lapisan atas tiap tab sesuai bentuk dan posisi indikator saat ini (termasuk saat bergerak atau ditarik jari). */
  function potongNav(el, key) {
    var l = PILL[key] && PILL[key].l;
    if (!l || l.parentNode !== el) return;
    var r = l.getBoundingClientRect(), cs = getComputedStyle(l);
    var sudut = ['borderTopLeftRadius', 'borderTopRightRadius', 'borderBottomRightRadius', 'borderBottomLeftRadius'].map(function (k) { return cs[k].split(' '); });
    var bulat = ' round ' + sudut.map(function (s) { return s[0]; }).join(' ') + ' / ' + sudut.map(function (s) { return s[1] || s[0]; }).join(' ');
    Array.prototype.forEach.call(el.querySelectorAll('.ni-on'), function (n) {
      var q = n.getBoundingClientRect();
      n.style.clipPath = n.style.webkitClipPath = 'inset(' + (r.top - q.top) + 'px ' + (q.right - r.right) + 'px ' + (q.bottom - r.bottom) + 'px ' + (r.left - q.left) + 'px' + bulat + ')';
    });
  }
  var potongT = {};
  function ikutiNav(el, key) {
    cancelAnimationFrame(potongT[key]);
    var t0 = performance.now();
    (function f() {
      potongNav(el, key);
      if (performance.now() - t0 < 900) potongT[key] = requestAnimationFrame(f);
    })();
  }
  /** Navigasi Material You: kapsul simetris (.lens) digeser lewat translate; lapisan luar (.lens-o) menyusul sedikit di belakang.
      Keduanya meregang ringan searah gerakan (sisi belakang jadi poros), lalu kembali rapi di tab tujuan. */
  function geserNav(el, l, b, langsung) {
    el.classList.add('pill');
    var P = PILL.nav, o = P.o || (P.o = document.createElement('i'));
    o.className = 'lens-o';
    if (o.parentNode !== el || o.nextSibling !== l) el.insertBefore(o, l);   /* selalu tepat di belakang kapsul utama */
    var ke = b.offsetLeft;
    var dari = parseFloat(l.style.translate) || 0;   /* posisi terakhir kapsul (juga posisi jari bila baru dilepas dari geseran) */
    var dOri = parseFloat(o.style.translate);
    var w = b.offsetWidth, t = b.offsetTop, h = b.offsetHeight;
    l.style.top = t + 'px'; l.style.height = h + 'px'; l.style.width = w + 'px';
    o.style.top = (t - 3) + 'px'; o.style.height = (h + 6) + 'px'; o.style.width = (w + 6) + 'px';
    l.style.left = '0px';
    if (langsung) {              /* render pertama / ganti gaya / ukuran berubah: langsung di tempat, tanpa animasi */
      l.style.transition = 'none'; o.style.transition = 'none';
      l.style.translate = ke + 'px'; o.style.translate = ke + 'px';
      void l.offsetWidth; l.style.transition = ''; o.style.transition = '';
    }
    l.style.translate = ke + 'px'; o.style.translate = ke + 'px';
    var jarak = Math.abs(ke - dari);
    if (!langsung && jarak > 1 && l.animate && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      var maju = ke > dari, asal = maju ? 'left center' : 'right center';   /* poros di sisi belakang, sisi depan yang memanjang */
      var sx = 1 + Math.min(.2, .05 + .07 * (jarak / w)), sy = 1 - (sx - 1) * .4;
      l.style.transformOrigin = asal; o.style.transformOrigin = asal;
      l.animate([{ scale: '1 1' }, { scale: sx.toFixed(3) + ' ' + sy.toFixed(3), offset: .4 }, { scale: '1 1' }], { duration: 380, easing: 'ease-out' });
      o.animate([{ scale: '1 1', opacity: .3 }, { scale: (sx + .05).toFixed(3) + ' ' + (sy - .01).toFixed(3), opacity: 1, offset: .45 }, { scale: '1 1', opacity: .3 }],
        { duration: 520, delay: 40, easing: 'ease-out' });
    }
  }
  function lensKan(key, el) { pillKan(key, el, false); }
  /** Posisi horizontal kapsul saat ini (px, dari translate; nilai tampak, termasuk bila sedang bergerak). */
  function lensX(l) { var t = parseFloat(getComputedStyle(l).translate); return isNaN(t) ? 0 : t; }
  /** Pasang geser-jari pada satu kontainer tab. Dipakai semua grup tab. */
  function lensGeser(sel, key) {
    var el = $(sel), st = null;
    if (!el) return;
    el.addEventListener('pointerdown', function (e) {
      var P = PILL[key];
      if (!P || !P.l || P.l.parentNode !== el) return;
      st = { x0: e.clientX, t0: e.timeStamp, xl: e.clientX, v: 0, l: P.l, left0: lensX(P.l), drag: false };
    });
    el.addEventListener('pointermove', function (e) {
      if (!st) return;
      var dx = e.clientX - st.x0, dt = Math.max(1, e.timeStamp - st.t0);
      if (!st.drag && Math.abs(dx) > 8) {
        st.drag = true;
        try { el.setPointerCapture(e.pointerId); } catch (x) {}
        st.l.style.transition = 'none';
        st.l.style.translate = st.left0 + 'px';   /* bekukan di posisi tampak, lalu ikut jari tanpa tertinggal */
      }
      if (st.drag) {
        var bs = el.querySelectorAll('button'), first = bs[0], last = bs[bs.length - 1];
        var max = last.offsetLeft + last.offsetWidth - st.l.offsetWidth;
        var px = Math.max(first.offsetLeft, Math.min(max, st.left0 + dx)) + 'px';
        st.l.style.translate = px;
        var lo = PILL[key] && PILL[key].o;
        if (lo && lo.parentNode === el) { lo.style.transition = 'translate .16s ease-out'; lo.style.translate = px; lo.style.opacity = '1'; }
        potongNav(el, key);
        st.v = (e.clientX - st.xl) / Math.max(1, e.timeStamp - (st.tl || st.t0)); st.xl = e.clientX; st.tl = e.timeStamp;
        if (pillCair()) st.l.style.transform = 'scale(' + (1.06 + Math.min(.14, Math.abs(st.v) * .08)).toFixed(3) + ', 1.14)';
      }
    });
    function selesai() {
      if (!st) return;
      var s0 = st; st = null;
      if (!s0.drag) return;
      var l = s0.l, c = lensX(l) + l.offsetWidth / 2, best = null, d = 1e9;
      el.querySelectorAll('button').forEach(function (b) {
        var m = Math.abs(b.offsetLeft + b.offsetWidth / 2 - c);
        if (m < d) { d = m; best = b; }
      });
      if (!best) return;
      /* jangan hapus style posisi jari: kapsul bergerak dari sana ke tab tujuan */
      l.style.transition = '';
      var lo2 = PILL[key] && PILL[key].o;
      if (lo2) { lo2.style.transition = ''; lo2.style.opacity = ''; }
      if (best.getAttribute('aria-pressed') !== 'true') best.click();   /* render ulang memanggil pillKan */
      else pillKan(key, el, false);
    }
    el.addEventListener('pointerup', selesai);
    el.addEventListener('pointercancel', selesai);
  }
  /** Sesuaikan ulang tanpa animasi saat ukuran layar/font/tema berubah. */
  var pillAntri = 0;
  function pillSegarkan() {
    if (pillAntri) return;
    pillAntri = requestAnimationFrame(function () {
      pillAntri = 0;
      Object.keys(PILL_EL).forEach(function (k) { pillKan(k, $(PILL_EL[k]), true); });
    });
  }
  window.addEventListener('resize', pillSegarkan);
  window.addEventListener('orientationchange', pillSegarkan);
  if (document.fonts) {
    if (document.fonts.addEventListener) document.fonts.addEventListener('loadingdone', pillSegarkan);
    if (document.fonts.ready) document.fonts.ready.then(pillSegarkan);
  }

  /* ----- BAGIAN 6.2 · Kotak sapaan (header) ----- */
  function labelPeran() { return isDev ? 'Dev' : isHost ? 'Host' : canEdit ? 'Bendahara' : akuId() ? 'Anggota' : 'Tamu'; }
  /** Identitas anggota = hasil penautan yang disetujui pengurus (dokumen akun/{uid} di server), BUKAN pilihan di LocalStorage. */
  function akuId() { return AKUN && AKUN.status === 'terverifikasi' ? (AKUN.mid || '') : ''; }
  function nickAku() { return KODE ? (lsGet('kk-nick-' + KODE) || '') : ''; }
  function depan(n) { return String(n || '').trim().split(/\s+/)[0] || ''; }
  /** Nama yang ditampilkan untuk anggota tertaut: nickname jika ada, jika tidak nama asli. */
  function namaTampil(a) { return a ? (nickAku() || a.nama) : ''; }
  function akuAnggota() { var id = akuId(), a = id ? D.filter(function (m) { return m.id === id; })[0] : null; return a && !isPengelola(a) ? a : null; }
  /** Akun terverifikasi yang tertaut ke catatan pengelola (Host room kelompok). */
  function akuPengelola() { var id = akuId(), a = id ? D.filter(function (m) { return m.id === id; })[0] : null; return !!a && isPengelola(a); }
  /** Urutan nama: anggota yang dipilih ("Ini aku") > nama akun > "Anggota Kelas". */
  function namaPengguna() {
    var a = akuAnggota(); if (a) return namaTampil(a);
    var u = auth && auth.currentUser;
    var n = u ? (u.displayName || (u.email || '').split('@')[0] || '').trim() : '';
    return n ? n.charAt(0).toUpperCase() + n.slice(1) : '';
  }
  function sapaan() {
    var j = new Date().getHours();
    return 'Selamat ' + (j < 11 ? 'Pagi' : j < 15 ? 'Siang' : j < 18 ? 'Sore' : 'Malam') + ',';
  }
  /** Berkas gambar maskot kucing per kondisi (harus sama dengan daftar SHELL di sw.js). */
  var MASKOT = {
    pengurus: '(batch 2) gambar 1.png',
    tamu: '(batch 1) gambar 6.png',
    lunas: '(batch 2) gambar 7.png',
    dimuka: '(batch 2) gambar 2.png',
    kurang: '(batch 1) gambar 5.png',
    belum: '(batch 1) gambar 7.png',
    tunggak: '(batch 1) gambar 3.png',
    offline: '(batch 1) gambar 9.png',
    laporan: '(batch 2) gambar 5.png',
    tentang: '(batch 2) gambar 6.png',
    kosong: '(batch 2) gambar 8.png',
    hapus: '(batch 1) gambar 2.png'
  };
  /** Kondisi aplikasi saat ini (kunci MASKOT); yang paling atas menang: hapus > offline/kas minus > Tentang > kosong > laporan/iuran 100% di Beranda > pengurus (belum tertaut atau di Pengaturan) > status anggota */
  function kondisiMaskot() {
    if (armed) return 'hapus';
    var st = $('#stale');
    if ((st && !st.hidden) || (siap() && mode() !== 'iuran' &&
        sum(P, jml) + sum(X.filter(function (x) { return x.kind === 'masuk'; }), jml) - sum(X.filter(function (x) { return x.kind !== 'masuk'; }), jml) < 0)) return 'offline';
    if (tab === 'set' && sub === 'tentang') return 'tentang';
    if ($('#view .ks')) return 'kosong';
    if (tab === 'laporan') return 'laporan';
    if (tab === 'home' && mode() === 'iuran' && siapIB()) {   /* Beranda iuran: ada iuran berjalan yang pesertanya lunas semua */
      try {
        if (IUR.some(function (ib) { if (ib.tutup || !(ib.per > 0)) return false; var rg = ringI(ib); return rg.n > 0 && rg.lunas === rg.n; })) return 'laporan';
      } catch (e) {}
    }
    var a = akuAnggota(), pengurus = isDev || isHost || canEdit;
    if (pengurus && (!a || tab === 'set')) return 'pengurus';   /* a = null juga untuk Host (Pengelola) */   /* pengurus yang sudah tertaut sebagai anggota melihat gambar statusnya sendiri di luar Pengaturan */
    if (!a) return 'tamu';
    if (!isAktif(a) || a.kurang === 0) return a.dimuka > 0 ? 'dimuka' : 'lunas';
    if (a.st === 'kurang') return 'kurang';
    return a.rows.filter(function (r) { return !r.fut && r.c < r.n; }).length > 1 ? 'tunggak' : 'belum';
  }
  var LABEL_MASKOT = {
    pengurus: 'Pengurus', tamu: 'Tamu belum pilih nama', lunas: 'Anggota lunas', dimuka: 'Lunas + bayar di muka',
    kurang: 'Kurang / cicil sebagian', belum: 'Belum bayar 1 periode', tunggak: 'Menunggak lebih dari 1 periode',
    offline: 'Offline atau kas minus', laporan: 'Laporan atau target 100%', tentang: 'Pengaturan > Tentang',
    kosong: 'Daftar atau pencarian kosong', hapus: 'Konfirmasi hapus'
  };
  /** Pilihan pengguna (disimpan di perangkat ini): kk-mkunci = gambar dikunci ('' = otomatis); kk-mpeta = {kondisi: gambar} */
  function kunciMaskot() { var k = lsGet('kk-mkunci'); return k && MASKOT.hasOwnProperty(k) ? k : ''; }
  function petaMaskot() {
    var o = {}; try { o = JSON.parse(lsGet('kk-mpeta') || '{}') || {}; } catch (e) {}
    var h = {}; Object.keys(o).forEach(function (c) { if (MASKOT.hasOwnProperty(c) && MASKOT.hasOwnProperty(o[c])) h[c] = o[c]; });
    return h;
  }
  /** Gambar yang tampil: dikunci > dipetakan per kondisi > bawaan sesuai kondisi */
  function ekspresi() {
    var k = kunciMaskot(); if (k) return k;
    var c = kondisiMaskot(); return petaMaskot()[c] || c;
  }
  function gambarMaskotEl(k, px) {
    var i = document.createElement('img'); i.src = encodeURI(MASKOT[k]); i.alt = ''; i.width = px; i.height = px; i.draggable = false;
    i.style.cssText = 'width:' + px + 'px;height:' + px + 'px;object-fit:contain;flex:none';
    return i;
  }
  /** Baris pilihan di lembar bawah: gambar kecil + judul + keterangan; tanda "terpilih" lewat aria-selected */
  function barisPilihMaskot(l, k, judul, ket, terpilih, aksi) {
    var b = document.createElement('button'); b.type = 'button'; b.className = 'sho'; b.setAttribute('role', 'option');
    b.setAttribute('aria-selected', String(terpilih));
    var kiri = document.createElement('span'); kiri.style.cssText = 'display:flex;align-items:center;gap:12px;min-width:0';
    if (k) kiri.appendChild(gambarMaskotEl(k, 40));
    var tk = document.createElement('span'), t = document.createElement('span'); t.textContent = judul; tk.appendChild(t);
    if (ket) { var sm = document.createElement('small'); sm.textContent = ket; tk.appendChild(sm); }
    kiri.appendChild(tk); b.appendChild(kiri);
    b.addEventListener('click', aksi); l.appendChild(b);
  }
  /** Tahap 1: ketuk maskot di header = Otomatis atau kunci ke satu gambar */
  function bukaPilihMaskot() {
    lbBuka('Maskot', false, function (l) {
      l.innerHTML = '';
      var kunci = kunciMaskot();
      barisPilihMaskot(l, '', 'Otomatis (sesuai kondisi)', 'Sekarang: ' + LABEL_MASKOT[kondisiMaskot()], !kunci, function () { lsSet('kk-mkunci', ''); lbTutup(); renderHero(); });
      Object.keys(MASKOT).forEach(function (k) {
        barisPilihMaskot(l, k, 'Kunci ke gambar ini', LABEL_MASKOT[k], kunci === k, function () { lsSet('kk-mkunci', k); lbTutup(); renderHero(); });
      });
      var a = document.createElement('button'); a.type = 'button'; a.className = 'lnk'; a.textContent = 'Atur gambar per kondisi';
      a.style.margin = '8px 12px 0';
      a.addEventListener('click', function () { lbTutup(); if (!(tab === 'set' && sub === 'tampilan')) openSet('tampilan'); });
      l.appendChild(a);
    });
  }
  /** Tahap 2: pilih gambar untuk satu kondisi (dari Pengaturan > Tampilan): grid 3 kolom berisi gambar saja */
  function bukaPetaMaskot(c) {
    lbBuka(LABEL_MASKOT[c], false, function (l) {
      l.innerHTML = '';
      var p = petaMaskot(), simpan = function (v) {
        var o = petaMaskot(); if (v) o[c] = v; else delete o[c];
        lsSet('kk-mpeta', JSON.stringify(o)); lbTutup(); renderHero(); if (tab === 'set' && sub === 'tampilan') fSet();
      };
      var g = document.createElement('div'); g.setAttribute('role', 'listbox');
      g.style.cssText = 'display:grid;grid-template-columns:repeat(3,1fr);gap:10px;padding:4px 0 0';
      var ubin = function (k, terpilih, aksi) {   /* k kosong = ubin "Bawaan" (satu-satunya yang bertulisan) */
        var b = document.createElement('button'); b.type = 'button'; b.setAttribute('role', 'option');
        b.setAttribute('aria-selected', String(terpilih)); b.setAttribute('aria-label', k ? LABEL_MASKOT[k] : 'Bawaan');
        b.style.cssText = 'position:relative;aspect-ratio:1;display:flex;align-items:center;justify-content:center;padding:8px;cursor:pointer;' +
          'background:var(--field);color:var(--ink);font-weight:600;border-radius:12px;border:' + (terpilih ? '3px solid var(--accent)' : '1px solid var(--line)');
        if (k) {
          var im = document.createElement('img'); im.src = encodeURI(MASKOT[k]); im.alt = ''; im.draggable = false;
          im.style.cssText = 'width:100%;height:100%;object-fit:contain;pointer-events:none'; b.appendChild(im);
        } else b.textContent = 'Bawaan';
        if (terpilih) {
          var ck = document.createElement('span'); ck.textContent = '\u2713'; ck.setAttribute('aria-hidden', 'true');
          ck.style.cssText = 'position:absolute;top:4px;right:4px;width:20px;height:20px;border-radius:50%;display:grid;place-items:center;font-size:12px;line-height:1;background:var(--accent);color:var(--accent-ink)';
          b.appendChild(ck);
        }
        b.addEventListener('click', aksi); g.appendChild(b);
      };
      ubin('', !p[c], function () { simpan(''); });
      Object.keys(MASKOT).forEach(function (k) { if (k !== c) ubin(k, p[c] === k, function () { simpan(k); }); });
      l.appendChild(g);
    });
  }
  /** Kartu "Maskot" di Pengaturan > Tampilan */
  function kartuMaskotSet() {
    var p = petaMaskot(), kunci = kunciMaskot();
    return '<div class="card"><p class="sm">Maskot (berlaku di perangkat ini)</p>' +
      (kunci ? '<div class="alert">Maskot sedang dikunci ke gambar &ldquo;' + esc(LABEL_MASKOT[kunci]) + '&rdquo;, jadi pilihan di bawah belum dipakai. <button class="lnk" type="button" data-mk-oto>Kembali ke otomatis</button></div>' : '') +
      '<div class="smenu">' + Object.keys(MASKOT).map(function (c) {
        var k = p[c] || c;
        return '<button type="button" data-mk="' + c + '"><img src="' + esc(encodeURI(MASKOT[k])) + '" alt="" width="36" height="36" style="width:36px;height:36px;object-fit:contain;flex:none;stroke:none">' +
          '<span><b>' + esc(LABEL_MASKOT[c]) + '</b><small>' + (p[c] ? esc(LABEL_MASKOT[p[c]]) : 'Bawaan') + '</small></span></button>';
      }).join('') + '</div>' +
      '<button class="btn ghost" type="button" data-mk-reset>Kembalikan semua ke bawaan</button></div>';
  }
  function pasangMaskotSet() {
    var v = $('#view');
    Array.prototype.forEach.call(v.querySelectorAll('[data-mk]'), function (b) { b.onclick = function () { bukaPetaMaskot(b.getAttribute('data-mk')); }; });
    var r = v.querySelector('[data-mk-reset]'); if (r) r.onclick = function () { lsSet('kk-mpeta', '{}'); lsSet('kk-mkunci', ''); renderHero(); fSet(); };
    var o = v.querySelector('[data-mk-oto]'); if (o) o.onclick = function () { lsSet('kk-mkunci', ''); renderHero(); fSet(); };
  }
  function maskotSvg(ex) {
    return '<img src="' + encodeURI(MASKOT[ex] || MASKOT.tamu) + '" alt="" width="44" height="44" decoding="async" draggable="false">';
  }
  function renderHero() {
    var h = $('#hero'); if (!h) return;
    var r = $('#role'); r.textContent = labelPeran(); r.className = 'badge' + (isDev ? ' dev' : '');
    var ex = ekspresi(), m = $('#mascot'), nm = namaPengguna();
    if (m.getAttribute('data-ex') !== ex) { m.setAttribute('data-ex', ex); m.innerHTML = maskotSvg(ex); }
    $('#sapa').textContent = sapaan(); $('#hnama').textContent = nm || 'Anggota Kelas';
    $('#hsub').hidden = !!nm || !KODE;
    $('#hedit').hidden = !KODE;   /* pensil nickname untuk semua orang di room (tamu, pengurus, Dev) */
  }
  /* Maskot mengikuti isi layar: render ulang saat #view berubah (tab, daftar kosong, tombol Yakin?) atau banner #stale muncul/hilang */
  (function () {
    var raf = 0, jadwal = function () { if (!raf) raf = requestAnimationFrame(function () { raf = 0; renderHero(); }); };
    if (!window.MutationObserver) return;
    var v = $('#view'), st = $('#stale');
    if (v) new MutationObserver(jadwal).observe(v, { childList: true, subtree: true });
    if (st) new MutationObserver(jadwal).observe(st, { attributes: true, attributeFilter: ['hidden'] });
  })();
  /* Tarik ke bawah kotak sapaan = buka Pengaturan. Mengetuk kotak tidak melakukan apa-apa; tombol (pensil, maskot, room, peran) punya fungsi sendiri.
     Sentuhan boleh dimulai di mana saja, termasuk di atas tombol: gerakan yang menentukan niat (geser = tarik, diam = ketuk tombol). */
  (function () {
    var hr = $('#hero'), y0 = null, x0 = 0, dy = 0, seret = false, tSeret = 0, raf = 0, ambang = 8;
    var kurang = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)');
    function bukaPengaturan() { if (tab !== 'set') openSet(''); }
    function lepasTekan() { hr.classList.remove('menekan'); }
    function pasangTarik() { raf = 0; hr.style.setProperty('--tarik', Math.max(0, Math.min(dy * .5, 36)) + 'px'); }
    ['pointerup', 'pointercancel', 'pointerleave'].forEach(function (n) { hr.addEventListener(n, lepasTekan); });
    (function () {   /* ketuk maskot = pilih gambar (bukan buka Pengaturan) */
      var mk = $('#mascot'); if (!mk) return;
      mk.removeAttribute('aria-hidden'); mk.setAttribute('role', 'button'); mk.setAttribute('tabindex', '0'); mk.setAttribute('aria-label', 'Ganti maskot');
      mk.style.cursor = 'pointer';
      mk.addEventListener('click', function (e) { e.stopPropagation(); bukaPilihMaskot(); });
      mk.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); bukaPilihMaskot(); } });
    })();
    $('#hedit').onclick = function () { if (akuAnggota()) bukaMenuGanti(); };   /* pensil: nickname, hanya bila akun sudah tertaut ke anggota */
    ['#rpill', '#role', '#hedit'].forEach(function (q) {
      var el = $(q), lepas = function () { el.classList.remove('tekan'); };
      el.addEventListener('pointerdown', function (e) { e.stopPropagation(); el.classList.add('tekan'); });   /* tidak tembus ke kotak; efek tekan tombol sendiri */
      ['pointerup', 'pointercancel', 'pointerleave'].forEach(function (n) { el.addEventListener(n, lepas); });
    });
    hr.addEventListener('touchstart', function (e) {
      if (e.touches.length !== 1 || tab === 'set') { y0 = null; return; }
      y0 = e.touches[0].clientY; x0 = e.touches[0].clientX; dy = 0; seret = false;
      ambang = e.target.closest('.hero-r, #hedit, #mascot') ? 12 : 8;   /* di atas tombol, ambang sedikit lebih besar supaya ketukan yang agak goyang tetap jadi ketukan */
    }, { passive: true });
    hr.addEventListener('touchmove', function (e) {
      if (y0 === null) return;
      dy = e.touches[0].clientY - y0;
      if (!seret && Math.abs(dy) > ambang && Math.abs(dy) > Math.abs(e.touches[0].clientX - x0)) { seret = true; lepasTekan(); if (!(kurang && kurang.matches)) hr.classList.add('menarik'); }
      if (seret && !(kurang && kurang.matches) && !raf) raf = requestAnimationFrame(pasangTarik);
    }, { passive: true });
    function selesai() {
      if (y0 === null) return;
      var buka = seret && dy > 40;
      if (seret) tSeret = Date.now();
      y0 = null; seret = false; lepasTekan();
      if (raf) { cancelAnimationFrame(raf); raf = 0; }
      hr.classList.remove('menarik'); hr.style.removeProperty('--tarik');   /* kembali dengan kurva pegas (transition di CSS) */
      if (buka) bukaPengaturan();
    }
    hr.addEventListener('touchend', selesai); hr.addEventListener('touchcancel', selesai);
    /* Setelah tarikan, klik yang menyusul (pensil, maskot, room, peran) dibuang sebelum sampai ke tombolnya */
    hr.addEventListener('click', function (e) { if (Date.now() - tSeret < 500) { e.stopPropagation(); e.preventDefault(); } }, true);
  })();
  /* Ketuk pil room = daftar kecil room yang pernah dimasuki di HP ini (nama + kode); ketuk room lain = pindah, baris bawah = Pengaturan > Room */
  var PR = null;
  function tutupPopRoom() {
    if (!PR) return;
    PR.remove(); PR = null; $('#rpill').setAttribute('aria-expanded', 'false');
    document.removeEventListener('pointerdown', luarPopRoom, true); document.removeEventListener('keydown', tombolPopRoom);
    window.removeEventListener('scroll', tutupPopRoom); window.removeEventListener('resize', tutupPopRoom);
  }
  function luarPopRoom(e) { if (PR && !PR.contains(e.target) && !e.target.closest('#rpill')) tutupPopRoom(); }
  function tombolPopRoom(e) { if (e.key === 'Escape') tutupPopRoom(); }
  function bukaPopRoom() {
    if (PR) { tutupPopRoom(); return; }
    var pil = $('#rpill'), ank = pil.parentNode.getBoundingClientRect();
    PR = document.createElement('div'); PR.className = 'kmenu'; PR.setAttribute('role', 'menu');
    PR.style.cssText = 'position:fixed;z-index:55;top:' + Math.round(ank.bottom + 6) + 'px;right:' + Math.max(14, Math.round(window.innerWidth - ank.right)) + 'px;' +
      'min-width:200px;max-width:calc(100vw - 28px);max-height:55vh;overflow-y:auto';
    var rm = daftarRoom();
    rm.forEach(function (r) {
      var b = document.createElement('button'); b.type = 'button'; b.setAttribute('role', 'menuitem');
      b.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:12px;padding:6px 14px';
      var kiri = document.createElement('span'); kiri.style.cssText = 'min-width:0;display:flex;flex-direction:column;line-height:1.3';
      var n = document.createElement('span'); n.textContent = r.nama; n.style.cssText = 'overflow:hidden;text-overflow:ellipsis;white-space:nowrap';
      var k = document.createElement('small'); k.textContent = r.kode; k.style.cssText = 'color:var(--muted);font-family:var(--fm);font-weight:400;font-size:.75em';
      kiri.appendChild(n); kiri.appendChild(k); b.appendChild(kiri);
      if (r.kode === KODE) { b.setAttribute('aria-current', 'true'); var c = document.createElement('span'); c.textContent = '✓'; c.setAttribute('aria-hidden', 'true'); c.style.cssText = 'flex:none;color:var(--accent)'; b.appendChild(c); }
      b.onclick = function () { tutupPopRoom(); if (r.kode !== KODE) pilihRoom(r.kode, r.nama); };
      PR.appendChild(b);
    });
    if (!rm.length) { var p = document.createElement('p'); p.className = 'sm'; p.style.padding = '10px 14px'; p.textContent = 'Belum ada room.'; PR.appendChild(p); }
    var kl = document.createElement('button'); kl.type = 'button'; kl.setAttribute('role', 'menuitem'); kl.textContent = 'Kelola room';
    kl.style.cssText = 'border-top:1px solid var(--line);border-radius:0;color:var(--accent)';
    kl.onclick = function () { tutupPopRoom(); if (!(tab === 'set' && sub === 'room')) openSet('room'); };
    PR.appendChild(kl);
    var tb = document.createElement('button'); tb.type = 'button'; tb.setAttribute('role', 'menuitem'); tb.textContent = 'Tambah room';
    tb.style.cssText = 'border-top:1px solid var(--line);border-radius:0;color:var(--accent)';
    tb.onclick = function () { tutupPopRoom(); if (!(tab === 'set' && sub === 'tambah')) openSet('tambah'); };
    PR.appendChild(tb);
    document.body.appendChild(PR); pil.setAttribute('aria-expanded', 'true');
    document.addEventListener('pointerdown', luarPopRoom, true); document.addEventListener('keydown', tombolPopRoom);
    window.addEventListener('scroll', tutupPopRoom, { passive: true }); window.addEventListener('resize', tutupPopRoom);
  }
  $('#rpill').setAttribute('aria-haspopup', 'menu'); $('#rpill').setAttribute('aria-expanded', 'false');
  $('#rpill').onclick = bukaPopRoom;
  $('#role').onclick = function () {
    if (!isDev && !isHost && !canEdit) { if (auth && auth.currentUser) openSet('akun'); else bukaLogin(); }
    else if (!(tab === 'set' && !sub)) openSet('');
  };
  document.addEventListener('visibilitychange', function () { if (!document.hidden) renderHero(); });

  /* ----- BAGIAN 6.3 · Navigasi dan penggambaran tab (renderNav, show, fill) ----- */
  function renderNav() {
    var t = [['home', 'Beranda'], ['anggota', 'Anggota'], ['catat', 'Catat'], ['laporan', 'Laporan']];
    if (!canEdit) t.splice(2, 1);
    var el = $('#nav');
    el.hidden = tab === 'set';
    el.style.gridTemplateColumns = 'repeat(' + t.length + ', minmax(0, 1fr))';
    var susunan = t.map(function (x) { return x[0]; }).join();
    if (el.getAttribute('data-susunan') !== susunan) {
      el.setAttribute('data-susunan', susunan);
      el.innerHTML = t.map(function (x) {
        return '<button data-t="' + x[0] + '" aria-pressed="' + (tab === x[0]) + '"><i class="nik" aria-hidden="true"></i><span>' + x[1] + '</span>' +
          '<i class="ni-on" aria-hidden="true"><i class="nik"></i><i class="nl" data-l="' + x[1] + '"></i></i></button>';
      }).join('');
    } else {   /* tombol dipertahankan supaya warna ikon dan label bisa bertransisi */
      Array.prototype.forEach.call(el.querySelectorAll('button'), function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-t') === tab)); });
 }
    renderMode();
    lensKan('nav', el);
  }

  function siap() { return !db || loaded >= TOTAL_SUMBER; }

  /** Bangun kerangka tab aktif, lalu isi datanya. */
  function show() {
    if (tab !== 'laporan') rekapPosisi = null;
    renderHero();
    renderNav();
    var v = $('#view');

    if (tab === 'set') { fSet(); return; }
    if (gerbang()) return;   // login wajib dan akun harus tertaut ke anggota sebelum data room dimuat
    if (!siap()) { v.innerHTML = '<p class="sm">Memuat…</p>'; return; }
    if (mode() === 'iuran') { showI(); return; }

    if (tab === 'home') {
      v.innerHTML = '<div id="sum" class="wrap"></div>';
    }
    if (tab === 'anggota') {
      v.innerHTML =
        '<div class="wrap">' +
          '<div class="card">' +
            '<div class="row">' +
              '<input id="q" placeholder="' + phCari() + '" value="' + esc(q) + '">' +
              '<select id="so" aria-label="Urutkan"><option value="nama">Urut nama</option>' + opsiUrutKode() + '<option value="kurang">Tunggakan terbesar</option></select>' +
              '<select id="sf" aria-label="Filter status"><option value="">Semua status</option><option value="belum">Belum lunas</option><option value="lunas">Sudah lunas</option><option value="off">Nonaktif</option></select>' +
            '</div>' +
            '<p class="sm" id="cnt"></p>' +
            '<div id="list"></div>' +
          '</div>' +
          (canEdit ? '<button class="btn ghost" data-a="kel">Tambah atau impor anggota</button>' : '') +
        '</div>';
      $('#so').value = urutDipakai();
      $('#sf').value = filt;
      $('#q').oninput = function () { q = this.value; fAnggota(); };
      $('#so').onchange = function () { sortBy = this.value; try { localStorage.setItem('kk-urut', sortBy); } catch (e) {} fAnggota(); };
      $('#sf').onchange = function () { filt = this.value; fAnggota(); };
    }
    if (tab === 'catat') {
      v.innerHTML =
        '<div class="wrap">' +
          '<form id="fp" class="card">' +
            '<h2>Catat kas masuk</h2>' +
            '<select id="pm" required aria-label="Pilih anggota"></select>' +
            '<div class="row"><input id="pt" type="date" required><input id="pj" inputmode="numeric" placeholder="Jumlah (Rp)" required></div>' +
            '<button class="btn">Simpan kas</button><p id="pmsg" class="sm"></p>' +
          '</form>' +
          '<form id="fl" class="card">' +
            '<h2>Catat pemasukan lain</h2>' +
            '<p class="sm">Uang dari luar kas anggota, misalnya hadiah lomba atau donasi. Masuk ke kas umum, tidak mengubah status bayar anggota.</p>' +
            '<input id="lk" placeholder="Asal uang, mis. donasi" required>' +
            '<div class="row"><input id="lt" type="date" required><input id="lj" inputmode="numeric" placeholder="Jumlah (Rp)" required></div>' +
            '<button class="btn">Simpan pemasukan</button><p id="lmsg" class="sm"></p>' +
          '</form>' +
          '<form id="fx" class="card">' +
            '<h2>Catat pengeluaran</h2>' +
            '<input id="xk" placeholder="Keperluan, misalnya fotokopi materi" required>' +
            '<div class="row"><input id="xt" type="date" required><input id="xj" inputmode="numeric" placeholder="Jumlah (Rp)" required></div>' +
            '<button class="btn">Simpan pengeluaran</button><p id="xmsg" class="sm"></p>' +
          '</form>' +
          '<div class="opbox" data-k="kas"></div>' +
          '<div class="card"><h2>Catatan terakhir</h2><div id="hist"></div></div>' +
        '</div>';
      opSegar();
      $('#pt').value = $('#xt').value = $('#lt').value = today();
      maskRupiah($('#lj'));
      $('#fl').onsubmit = tambahLain;
      maskRupiah($('#pj'));
      maskRupiah($('#xj'));
      $('#fp').onsubmit = tambahIuran;
      $('#fx').onsubmit = tambahPengeluaran;
    }
    if (tab === 'laporan') {
      if (!$('#rep')) v.innerHTML = '<div id="rep" class="wrap"></div>';   // gambar ulang karena data: kotak gulir rekap dipertahankan
    }
    fill();
  }

  /** Isi ulang data tab aktif tanpa membangun ulang kerangkanya. */
  function fill() {
    if (!siap()) return;
    derive();
    renderHero();
    keepEd();
    if (tab === 'set') {
      if (sub === 'anggota' || sub === 'room' || sub === 'pengurus' || sub === 'tambah' || sub === 'semua' || sub === 'bayar' || sub === 'fitur') return;   // halaman berisi isian jangan dibangun ulang saat data berubah
      if (sub === 'iuran') { updIuran(); return; }
      fSet();
      return;
    }
    if (mode() === 'iuran') { fillI(); return; }
    ({ home: fHome, anggota: fAnggota, catat: fCatat, laporan: fLaporan })[tab]();
  }

  /** Simpan ketikan yang sedang berlangsung supaya tidak hilang saat data diperbarui. */
  function keepEd() {
    if (ed && $('#htg')) {
      ed.tgl = $('#htg').value;
      ed.jml = $('#hjm').value;
      if ($('#hkt')) ed.ket = $('#hkt').value;
    }
    if (sel && $('#en')) memEd = { id: sel, nama: $('#en').value, nim: $('#ei') ? $('#ei').value : (M.find(function (x) { return x.id === sel; }) || {}).nim, jml: $('#ej') ? $('#ej').value : null, dari: $('#eb') ? $('#eb').value : '' };
  }

  /* Animasi masuk saat tab/mode dibuka (bukan tiap data berubah): kartu naik, baris berurutan, batang tumbuh */
  var URUT_TAB = ['home', 'anggota', 'catat', 'laporan'], tmTimer = 0;
  function tabMasuk(arah, kartu) {
    var v = $('#view'); if (!v) return;
    v.classList.remove('pg-f', 'pg-b', 'msk', 'msk-f', 'msk-b', 'msk-k'); void v.offsetWidth;   /* mulai ulang bila diklik cepat */
    v.classList.add('msk', kartu ? 'msk-k' : (arah === 'b' ? 'msk-b' : 'msk-f'));
    clearTimeout(tmTimer);
    tmTimer = setTimeout(function () { v.classList.remove('msk', 'msk-f', 'msk-b', 'msk-k'); }, 900);
  }
  $('#nav').addEventListener('click', function (e) {
    var b = e.target.closest('button');
    if (b) {
      var lama = tab;
      tab = b.dataset.t; ed = null; dup = ''; pengingat = ''; memEd = null; edBuka = ''; iSel = ''; show();
      if (tab !== lama) tabMasuk(URUT_TAB.indexOf(tab) < URUT_TAB.indexOf(lama) ? 'b' : 'f', tab === 'home');
    }
  });
  $('#modebar').addEventListener('click', function (e) {
    var b = e.target.closest('button[data-md]');
    if (!b || b.dataset.md === mode()) return;
    lsSet('kk-mode-' + KODE, b.dataset.md);
    tab = 'home'; iSel = ''; sel = null; ed = null; dup = ''; pengingat = ''; memEd = null; edBuka = '';
    show(); tabMasuk('f', true);
    window.scrollTo(0, 0);
  });

  /* =========================================================
   * BAGIAN 7 · TAB BERANDA
   * Tanggung jawab: Beranda (fHome), status kas saya, dan alur klaim bayar (anggota mengirim klaim, pengurus menyetujui/menolak).
   * Sub-bagian: 7.1 status kas saya dan Beranda, 7.2 klaim bayar.
   * Catatan: aturan keamanan klaim ada di firestore.rules; alasanTolakCatat() hanya cermin untuk pesan di layar.
   * ========================================================= */
  /* ----- BAGIAN 7.1 · STATUS KAS SAYA (Mode Tamu / hanya lihat) ----- */
  function statusSaya(a) {
    var sat = SATUAN(), kini = cur(), ls = '', b0 = '';
    a.rows.forEach(function (r) { if (r.c > 0 && r.c >= r.n) ls = r.b; });
    if (a.kurang > 0) { var k = a.rows.filter(function (r) { return !r.fut && r.c < r.n; })[0]; b0 = k ? k.b : kini; }
    var ket = a.kurang > 0
      ? 'Belum bayar sejak ' + sat + ' ' + (b0 === kini ? 'ini' : bln(b0))
      : 'Lunas sampai ' + sat + ' ' + (a.sd ? bln(a.sd) : 'ini');
    return { kurang: a.kurang, ket: ket, total: a.paid, sd: a.paid > 0 && ls ? akhirLabel(ls) : 'Belum ada' };
  }
  function kartuSaya() {
    var a = akuAnggota();
    var h = '<div class="card kks"><div class="kkh"><span class="lab">Status kas saya</span>' +
      '</div>';
    if (!a) {
      if (akuPengelola()) return h + '<span class="big mono">Pengelola</span><p class="sm">Kamu Host (Pengelola) room ini, bukan anggota yang membayar iuran.</p></div>';
      return h + '<span class="big mono">Belum tertaut</span><p class="sm">Akunmu belum tertaut ke data anggota di room ini.</p>' +
        '<div class="grid"><div><span class="lab">Total terbayar</span><div class="mono">-</div></div><div><span class="lab">Lunas s.d.</span><div class="mono">-</div></div></div></div>';
    }
    var st = statusSaya(a);
    return h + '<span class="big mono ' + (st.kurang > 0 ? 'out' : 'in') + '">' + (st.kurang > 0 ? 'Kurang ' + rp(st.kurang) : 'Lunas') + '</span>' +
      '<p class="sm">' + esc(st.ket) + '</p>' +
      '<div class="grid"><div><span class="lab">Total terbayar</span><div class="mono">' + rp(st.total) + '</div></div>' +
      '<div><span class="lab">Lunas s.d.</span><div class="mono">' + esc(st.sd) + '</div></div></div></div>';
  }
  /** Simpan tautan anggota ("Ini aku") + nickname bawaan (nama depan) per room; '' = lepas tautan. */
  function pilihAku(id) {
    if (!KODE) return;
    lsSet('kk-aku-' + KODE, id || '');
    var m = id ? D.filter(function (x) { return x.id === id; })[0] : null;
    lsSet('kk-nick-' + KODE, m ? depan(m.nama) : '');
    fill();
  }
  var LB = null;
  function lbTutup() { if (LB) { LB.hidden = true; document.documentElement.style.overflow = ''; } }
  function lbBuka(judul, cari, isi) {
    if (!LB) {
      LB = document.createElement('div'); LB.id = 'kks'; LB.hidden = true;
      LB.innerHTML = '<div class="shp" role="dialog" aria-modal="true"><div class="shh"><b></b><button type="button" class="lnk" data-x>Tutup</button></div>' +
        '<input class="shq" type="search" placeholder="Cari nama\u2026" autocomplete="off" aria-label="Cari nama"><div class="shl"></div></div>';
      LB.addEventListener('click', function (e) { if (e.target === LB || e.target.hasAttribute('data-x')) lbTutup(); });
      document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !LB.hidden) lbTutup(); });
      document.body.appendChild(LB);
    }
    var q = LB.querySelector('.shq'), l = LB.querySelector('.shl');
    LB.querySelector('b').textContent = judul; q.value = ''; q.hidden = !cari;
    q.oninput = function () { isi(l, q.value); };
    isi(l, '');
    LB.hidden = false; document.documentElement.style.overflow = 'hidden';
  }
  function bukaPilihAnggota() {
    lbBuka('Pilih namamu', true, function (l, q) {
      q = (q || '').toLowerCase(); l.innerHTML = '';
      var ada = D.filter(isAktif).sort(byNama).filter(function (m) { return cocokCari(m, q); });
      ada.forEach(function (m) {
        var b = document.createElement('button'); b.type = 'button'; b.className = 'sho'; b.setAttribute('role', 'option');
        b.setAttribute('aria-selected', String(m.id === akuId()));
        var sp = document.createElement('span'), nm = document.createElement('span'); nm.textContent = m.nama; sp.appendChild(nm);
        if (kodeTampil() && m.nim) { var sm = document.createElement('small'); sm.textContent = m.nim; sp.appendChild(sm); }
        b.appendChild(sp);
        b.addEventListener('click', function () { lbTutup(); pilihAku(m.id); });
        l.appendChild(b);
      });
      if (!ada.length) { var p = document.createElement('p'); p.className = 'sm'; p.style.padding = '12px'; p.textContent = q ? 'Tidak ada yang cocok.' : 'Belum ada anggota di room ini.'; l.appendChild(p); }
    });
  }
  function bukaMenuGanti() {
    var a = akuAnggota(); if (!a) return;
    lbBuka('Ganti', false, function (l) {
      l.innerHTML = '';
      [['Nickname', 'Nama panggilan di kartu dan sapaan: ' + namaTampil(a), bukaNickname],
       ['Anggota tertaut', 'Saat ini: ' + a.nama + ' (hanya pengurus yang bisa mengubah tautan)', function () {}]].forEach(function (o) {
        var b = document.createElement('button'); b.type = 'button'; b.className = 'sho';
        var sp = document.createElement('span'), t = document.createElement('span'), sm = document.createElement('small');
        t.textContent = o[0]; sm.textContent = o[1]; sp.appendChild(t); sp.appendChild(sm); b.appendChild(sp);
        b.addEventListener('click', o[2]); l.appendChild(b);
      });
    });
  }
  function bukaNickname() {
    var a = akuAnggota(); if (!a) return;
    lbBuka('Nickname', false, function (l) {
      l.innerHTML = '<div class="kkf"><input id="kknick" type="text" maxlength="20" autocomplete="off" aria-label="Nickname"><div class="row">' +
        '<button type="button" class="btn" id="kksimpan">Simpan</button><button type="button" class="btn ghost" id="kkreset">Reset ke nama asli</button></div></div>';
      var inp = l.querySelector('#kknick'); inp.value = namaTampil(a);
      l.querySelector('#kksimpan').onclick = function () {
        var v = inp.value.trim().slice(0, 20); lsSet('kk-nick-' + KODE, v === a.nama ? '' : v); lbTutup(); fill();
      };
      l.querySelector('#kkreset').onclick = function () { lsSet('kk-nick-' + KODE, ''); lbTutup(); fill(); };
      setTimeout(function () { inp.focus(); inp.select(); }, 60);
    });
  }

  function fHome() {
    var aktif = D.filter(isAktif);
    var lain = sum(X.filter(function (x) { return x.kind === 'masuk'; }), jml);   // uang dari luar iuran (hadiah, donasi)
    var masuk = sum(P, jml) + lain;
    var keluar = sum(X.filter(function (x) { return x.kind !== 'masuk'; }), jml);
    var saldo = masuk - keluar;   // semua uang yang dibayar langsung masuk kas
    var dimuka = sum(aktif, function (m) { return m.dimuka; });
    var belum = aktif.filter(function (m) { return m.kurang > 0; });
    var tunggakan = sum(aktif, function (m) { return m.kurang; });

    // iuran periode berjalan: siapa yang tagihan bulan ini sudah terpenuhi
    var sk = cur();
    var rowSk = function (m) { return m.rows.filter(function (r) { return r.b === sk; })[0]; };
    var ditagih = aktif.filter(function (m) { return rowSk(m); });
    var tTarget = sum(ditagih, function (m) { return rowSk(m).n; });
    var tTerisi = sum(ditagih, function (m) { return rowSk(m).c; });
    var tLunas = ditagih.filter(function (m) { var r = rowSk(m); return r.c >= r.n; }).length;

    var pengeluaran = X.filter(function (x) { return x.kind !== 'kembali' && x.kind !== 'masuk'; })
      .sort(terbaru).slice(0, 5)
      .map(function (x) {
        return '<div class="pv"><span>' + esc(x.tgl) + '</span><span>' + esc(x.ket) + '</span>' +
               '<span class="mono out">' + rp(x.jumlah) + '</span></div>';
      }).join('');

    var bantu = !isDev ? '' : (!canEdit
      ? '<div class="alert">Mode bantuan: hanya lihat. <button class="btn sm2" type="button" data-a="dve">Aktifkan edit</button></div>'
      : (devEdit ? '<div class="alert red">Mode edit Dev aktif. Semua perubahan tercatat [Dev]. <button class="btn ghost sm2" type="button" data-a="dve">Kembali ke lihat saja</button></div>' : ''));
    var tamu = !canEdit;
    var kartuSaldo = tamu
      ? '<div class="card kkk"><span class="lab">Saldo kas kelas</span><div class="kkn mono ' + (saldo < 0 ? 'out' : '') + '">' + rp(saldo) + '</div>' +
        '<p class="sm">Masuk ' + rp(masuk) + ' &middot; Keluar ' + rp(keluar) + (dimuka > 0 ? ' &middot; termasuk bayar di muka ' + rp(dimuka) : '') + '</p></div>'
      : '<div class="card">' +
        '<span class="lab">Saldo kas</span>' +
        '<span class="big mono ' + (saldo < 0 ? 'out' : '') + '">' + rp(saldo) + '</span>' +
        '<p class="sm">Uang di tangan bendahara' + (dimuka > 0 ? ', termasuk bayar di muka ' + rp(dimuka) : '') + '</p>' +
        '<div class="grid">' +
          '<div><span class="lab in">Masuk</span><div class="mono">' + rp(masuk) + '</div>' +
            (lain > 0 ? '<span class="sm">termasuk ' + rp(lain) + ' pemasukan lain</span>' : '') + '</div>' +
          '<div><span class="lab out">Keluar</span><div class="mono">' + rp(keluar) + '</div></div>' +
        '</div>' +
      '</div>';
    $('#sum').innerHTML = bantu + (tamu ? kartuSaya() : '') + kartuAwal() + kartuSaldo +
      (tamu ? '' : belum.length
        ? '<div class="alert red tung">' + belum.length + ' anggota belum lunas &middot; total tunggakan ' + rp(tunggakan) + '. Lihat tab Anggota.</div>'
        : '<div class="alert green">Semua anggota aktif sudah lunas sampai ' + bln(cur()) + '.</div>') +
      (tamu ? '' : '<div class="card"><h2>Kas ' + bln(sk) + '</h2>' +
        (ditagih.length
          ? '<p class="sm"><b>' + tLunas + ' dari ' + ditagih.length + ' anggota</b> sudah lunas ' + SATUAN() + ' ini &middot; ' + rp(tTerisi) + ' dari ' + rp(tTarget) + '</p>' +
            '<div class="track">' + isiBar(tTerisi, tTarget) + '</div>'
          : '<p class="sm">Belum ada anggota yang ditagih ' + SATUAN() + ' ini.</p>') +
      '</div>') +
      kartuKlaim() +
      kartuBayar() +
      (canEdit && belum.length
        ? '<div class="card c-ingat"><h2>Pengingat tunggakan</h2>' +
            (pengingat
              ? '<textarea id="rt" readonly>' + esc(pengingat) + '</textarea>' +
                '<div class="row"><button class="btn ghost" type="button" data-a="rcp">Salin</button>' +
                '<a class="btn" style="display:inline-flex;align-items:center;justify-content:center;text-decoration:none" target="_blank" rel="noopener" href="https://wa.me/?text=' + encodeURIComponent(pengingat) + '">Kirim lewat WhatsApp</a></div>'
              : '<button class="btn ghost" type="button" data-a="rem">Buat pesan pengingat</button>') +
          '</div>'
        : '') +
      '<div class="card"><h2>Pengeluaran terakhir</h2>' +
        (pengeluaran || '<p class="sm">Belum ada pengeluaran.</p>') +
      '</div>';
    pasangBukti();
  }

  /** Room yang belum punya anggota selain pengurus itu sendiri: tunjukkan apa yang dilakukan lebih dulu. */
  function kartuAwal() {
    if (!canEdit || isDev || !D.length) return '';
    var lain = D.filter(function (m) { return m.id !== akuId() && !isPengelola(m); });
    if (lain.length) return '';
    return '<div class="card c-awal"><h2>Langkah awal</h2>' +
      '<p class="sm">1. Tambahkan anggota beserta ' + esc(labelKode()) + ' mereka.<br>' +
      '2. Bagikan kode room <b class="mono">' + esc(KODE) + '</b> ke anggota supaya mereka menautkan akun.<br>' +
      '3. Setujui ajuan mereka di Pengaturan &gt; Kelola room &gt; Penautan akun.</p>' +
      '<button class="btn" type="button" data-a="kel">Tambah anggota</button></div>';
  }

  /** Kartu "Metode pembayaran": nomor baru tampil setelah tiga lapis pengingat. */
  /* ----- BAGIAN 7.2 · KLAIM BAYAR: anggota mengirim "Saya sudah bayar" + bukti; pengurus menyetujui atau menolak ----- */
  /** Host yang menjadi satu-satunya pengurus (boleh memutuskan klaim dan mencatat pembayarannya sendiri, keputusan D). */
  function soloHostKini() {
    var u = auth && auth.currentUser;
    return !!u && ROLES[u.uid] === 'host' && Object.keys(ROLES).filter(function (k) { return k !== 'label'; }).length === 1;
  }
  /** Cermin aturan bolehCatat di firestore.rules (keputusan D), supaya pengurus mendapat penjelasan, bukan "Gagal menyimpan".
   *  Kosong = boleh. Aturan sebenarnya tetap di server; ini hanya pesan. */
  function alasanTolakCatat(mid) {
    if (isDev) return '';
    if (!(AKUN && AKUN.status === 'terverifikasi')) return 'Akunmu belum tertaut ke data anggota di room ini, jadi aturan keamanan menolak pencatatan kas.';
    if (mid && mid === akuId() && !soloHostKini()) return 'Kas atas namamu sendiri tidak bisa dicatat, diubah, atau dihapus olehmu. Minta pengurus lain.';
    return '';
  }
  /** Host tunggal tidak bisa menyetujui ajuan penautannya sendiri: beri tahu jalan keluarnya (aturan persetujuan tidak berubah). */
  function panduanTunggal() {
    return '<p class="sm">Kamu satu-satunya pengurus, jadi tidak ada yang bisa menyetujui ajuanmu sendiri. Angkat seorang Bendahara, lalu minta dia menyetujuinya di Kelola room &gt; Penautan akun. Anggota tujuanmu harus sudah punya ' + esc(labelKode()) + '.</p>' +
      '<button class="btn ghost" type="button" data-go="pengurus">Angkat Bendahara</button>';
  }
  function klaimSaya() { var id = akuId(); return id ? K.filter(function (x) { return x.id === id; })[0] : null; }
  function refKlaim(id) { return fdb.collection('groups').doc(KODE).collection('klaim').doc(id); }

  /** Foto bukti: sampai 500 KB (JPEG/PNG/WebP) dikirim apa adanya. Yang lebih besar diperkecil di HP menjadi JPEG
   *  berukuran <= 450 KB (resolusi dipertahankan dulu, kualitas diturunkan bertahap; ukuran piksel baru dikurangi bila perlu).
   *  Mengembalikan '' bila tetap terlalu besar atau tidak bisa diproses. Dibatasi 800.000 karakter oleh Firestore Rules. */
  function kompresFoto(file, cb) {
    var BATAS = 500 * 1024, TARGET = Math.round(450 * 1024 * 4 / 3);   // TARGET = panjang teks base64 untuk sekitar 450 KB
    var rd = new FileReader();
    rd.onerror = function () { cb(''); };
    rd.onload = function () {
      if (file.size <= BATAS && /^image\/(jpeg|png|webp)$/.test(file.type)) { cb(rd.result); return; }
      var im = new Image();
      im.onerror = function () { cb(''); };
      im.onload = function () {
        var sisi = [1600, 1300, 1000, 800], mutu = [0.85, 0.75, 0.65, 0.55], i, j, out;
        for (i = 0; i < sisi.length; i++) {
          var sk = Math.min(1, sisi[i] / Math.max(im.width, im.height));
          var c = document.createElement('canvas');
          c.width = Math.max(1, Math.round(im.width * sk)); c.height = Math.max(1, Math.round(im.height * sk));
          var g = c.getContext('2d');
          g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);   // PNG transparan jadi latar putih
          g.drawImage(im, 0, 0, c.width, c.height);
          for (j = 0; j < mutu.length; j++) {
            out = c.toDataURL('image/jpeg', mutu[j]);
            if (out.length <= TARGET) { cb(out); return; }
          }
        }
        cb('');
      };
      im.src = rd.result;
    };
    rd.readAsDataURL(file);
  }

  function kirimKlaim() {
    var m = akuAnggota(), msg = $('#kmsg'), j = num($('#kj') ? $('#kj').value : kForm.j), t = ($('#kt') && $('#kt').value) || kForm.t || today();
    if (!m || klaimSaya()) return;
    if (!j) { msg.textContent = 'Isi jumlah yang kamu bayar.'; return; }
    if (!kForm.foto) { msg.textContent = 'Lampirkan foto bukti transfer dulu.'; return; }
    msg.className = 'sm'; msg.textContent = 'Mengirim\u2026';
    // aid = ID arsip keputusan (format a-{mid}-{acak}); sekaligus ID catatan riwayat. Rules mewajibkannya dan uid dari sesi login.
    var b = fdb.batch(), r = refKlaim(m.id), ts = Date.now(), aid = 'a-' + m.id + '-' + db.collection('log').doc().id;
    b.set(r, { mid: m.id, uid: auth.currentUser.uid, jumlah: j, tgl: t, ts: ts, status: 'pending', aid: aid });
    b.set(r.collection('bukti').doc('foto'), { data: kForm.foto, ts: ts });
    tulis(b.commit()).then(function (ok) {
      if (ok) { kForm = { j: '', t: '', foto: '', info: '' }; bayarLangkah = 0; fill(); return; }
      msg.className = 'err'; msg.textContent = 'Gagal mengirim. Cek internet, atau mungkin klaim sebelumnya belum diproses bendahara.';
    });
  }

  function refArsip(id) { return fdb.collection('groups').doc(KODE).collection('klaimArsip').doc(id); }
  /** Berkas utuh sampai penanda akhirnya? Perlu dicek sendiri: browser tetap "berhasil" memuat JPEG/PNG yang terpotong.
   *  JPEG: segmen dilompati sampai SOS (agar FFD9 milik thumbnail EXIF tidak terhitung), lalu harus ada FFD9. Data tambahan
   *  sesudah penanda akhir dibiarkan, karena sebagian kamera menambahkannya. */
  function gambarUtuh(d) {
    if (d.indexOf('\x89PNG\r\n\x1A\n') === 0) return d.indexOf('IEND\xAE\x42\x60\x82', 8) > 0;
    if (d.indexOf('RIFF') === 0 && d.indexOf('WEBP') === 8)
      return d.length - 8 >= d.charCodeAt(4) + d.charCodeAt(5) * 256 + d.charCodeAt(6) * 65536 + d.charCodeAt(7) * 16777216;
    if (d.indexOf('\xFF\xD8\xFF') !== 0) return false;
    var i = 2, t;
    while (i + 3 < d.length && d.charCodeAt(i) === 0xFF) {
      t = d.charCodeAt(i + 1);
      if (t === 0xFF) { i++; continue; }
      if (t === 0xDA) return d.indexOf('\xFF\xD9', i + 2) > 0;
      i += 2 + d.charCodeAt(i + 2) * 256 + d.charCodeAt(i + 3);
    }
    return false;
  }
  /** Bukti berasal dari pengguna lain: hanya data URL JPEG/PNG/WebP base64 yang utuh yang boleh ditampilkan. Awalan MIME bisa
   *  dikarang, jadi isinya yang diperiksa. Jangan pernah menyambung nilainya ke teks HTML. */
  function buktiSah(s) {
    var m = typeof s === 'string' && /^data:image\/(?:jpeg|png|webp);base64,([A-Za-z0-9+\/]+={0,2})$/.exec(s), d;
    if (!m) return false;
    try { d = atob(m[1]); } catch (e) { return false; }
    return gambarUtuh(d);
  }
  var BUKTI_RUSAK = 'Bukti tidak bisa ditampilkan (bukan gambar JPEG, PNG, atau WebP).';
  /** Isi sumber setiap gambar bukti di kartu klaim lewat properti DOM, sesudah HTML-nya terpasang. Tombol Setujui milik
   *  klaim itu baru aktif setelah gambarnya termuat; bila gagal, tombolnya dibuang dan Tolak tetap ada. */
  function pasangBukti() {
    var tombol = document.querySelectorAll('#sum [data-a="kset"]');
    [].forEach.call(document.querySelectorAll('#sum img[data-bukti]'), function (im) {
      var id = im.getAttribute('data-bukti');
      var setuju = [].filter.call(tombol, function (t) { return t.getAttribute('data-id') === id; })[0];
      im.onload = function () { if (setuju) setuju.disabled = false; };
      im.onerror = function () {
        var p = document.createElement('div'); p.className = 'alert red'; p.textContent = BUKTI_RUSAK;
        if (setuju) setuju.remove();
        im.replaceWith(p);
      };
      im.src = kBukti[id];
    });
  }
  /** Ambil foto bukti klaim (dari cache atau server). Kosong bila fotonya memang tidak ada; gagal jaringan membatalkan proses. */
  function ambilBukti(id, cb) {
    if (kBukti[id]) { cb(kBukti[id]); return; }
    refKlaim(id).collection('bukti').doc('foto').get().then(function (s) {
      cb(s.exists ? s.data().data : '');
    }).catch(function () { note('Belum bisa memuat foto bukti. Cek internet lalu coba lagi.', 'red'); });
  }
  /** Putuskan klaim: foto dan datanya dipindah ke arsip (dibersihkan otomatis setelah 30 hari), klaim aktif dihapus. */
  function putuskanKlaim(id, status, aksi, ket, tambah) {
    var x = K.filter(function (k) { return k.id === id; })[0];
    if (!x) return;
    if (!x.aid || !x.uid) { note('Klaim ini dibuat sebelum pembaruan (tanpa kode arsip). Minta Dev menghapusnya, lalu anggota kirim ulang.', 'red'); return; }
    var pel = fotoPelaku();   // saat tombol ditekan, bukan sesudah foto bukti selesai diambil
    ambilBukti(id, function (foto) {
      var lid = x.aid, ra = refArsip(lid), t = Date.now();   // ID arsip = aid klaim (diwajibkan Rules); ID riwayat sama supaya tombol bukti tetap cocok
      simpan(function (b) {
        if (tambah) tambah(b, x);
        b.set(ra, { mid: x.mid, jumlah: x.jumlah, tgl: x.tgl, ts: x.ts, status: status, putus: t, foto: !!foto, uid: x.uid, oleh: auth.currentUser.uid });
        if (foto) b.set(ra.collection('bukti').doc('foto'), { data: foto, ts: t });
        b.delete(refKlaim(id).collection('bukti').doc('foto'));
        b.delete(refKlaim(id));
      }, aksi, ket, lid, pel);
      delete kBukti[id]; if (klBuka === id) klBuka = '';
    });
  }
  function setujuiKlaim(id) {
    var x = K.filter(function (k) { return k.id === id; })[0], m = M.filter(function (a) { return a.id === id; })[0];
    if (!x) return;
    putuskanKlaim(id, 'disetujui', 'Catat pembayaran', (m ? m.nama : x.mid) + ' ' + rp(x.jumlah) + ' tgl ' + x.tgl + ' (klaim disetujui' + (id === akuId() ? ', klaim sendiri' : '') + ')', function (b) {
      b.set(db.collection('pay').doc(), { mid: x.mid, tgl: x.tgl, jumlah: x.jumlah, ts: Date.now() });
    });
  }
  function tolakKlaim(id) {
    var x = K.filter(function (k) { return k.id === id; })[0], m = M.filter(function (a) { return a.id === id; })[0];
    if (!x) return;
    putuskanKlaim(id, 'ditolak', 'Tolak klaim pembayaran', (m ? m.nama : x.mid) + ' ' + rp(x.jumlah) + ' tgl ' + x.tgl + (id === akuId() ? ' (klaim sendiri)' : ''));
  }
  /** Tombol di Riwayat: foto bukti klaim yang sudah diputuskan, tampil sebagai pop-up. */
  function popupBukti(id) {
    refArsip(id).collection('bukti').doc('foto').get().then(function (s) {
      if (!s.exists) { if (AR[id]) AR[id].foto = false; note('Bukti sudah kedaluwarsa.'); fill(); return; }
      if (!buktiSah(s.data().data)) { note(BUKTI_RUSAK, 'red'); return; }
      var o = document.createElement('div');
      o.id = 'pbk'; o.setAttribute('role', 'dialog'); o.setAttribute('aria-label', 'Bukti transfer');
      o.style.cssText = 'position:fixed;top:0;left:0;right:0;bottom:0;z-index:9999;background:rgba(0,0,0,.85);display:flex;flex-direction:column;align-items:center;justify-content:center;padding:16px;gap:10px';
      o.innerHTML = '<img alt="Bukti transfer" style="max-width:100%;max-height:80%;border-radius:8px"><span style="color:#fff;font-size:13px">Ketuk di mana saja untuk menutup</span>';
      o.firstChild.onerror = function () { o.parentNode && o.parentNode.removeChild(o); note(BUKTI_RUSAK, 'red'); };
      o.firstChild.src = s.data().data;
      o.addEventListener('click', function () { o.parentNode && o.parentNode.removeChild(o); });
      document.body.appendChild(o);
    }).catch(function () { note('Belum bisa memuat foto bukti. Cek internet.', 'red'); });
  }
  /** Satu baris Riwayat perubahan; pengurus melihat tombol bukti bila catatan itu berasal dari klaim bayar. */
  function barisRiwayat(l) {
    var a = canEdit ? AR[l.id] : null, ex = '';
    if (a) ex = a.foto
      ? ' <button class="btn ghost sm2" type="button" data-a="abk" data-id="' + esc(l.id) + '">Lihat bukti</button>'
      : ' <small class="sm">Bukti sudah kedaluwarsa</small>';
    var o = pelaku(l);
    return '<div class="pv hs"><span class="sm wk">' + waktuLog(l.ts) + '</span><span><b>' + esc(l.aksi) + '</b>: ' + esc(o.ket) + ex + '<br><small class="sm pelaku" style="overflow-wrap:anywhere">oleh ' + esc(o.teks) + '</small></span></div>';
  }
  function lihatBukti(id) {
    if (klBuka === id) { klBuka = ''; fill(); return; }
    if (kBukti[id]) { klBuka = id; fill(); return; }
    refKlaim(id).collection('bukti').doc('foto').get().then(function (s) {
      if (s.exists) { kBukti[id] = s.data().data; klBuka = id; } else note('Foto bukti tidak ditemukan.', 'red');
      fill();
    }).catch(function () { note('Belum bisa memuat foto bukti. Cek internet.', 'red'); });
  }
  /** Kartu untuk pengurus: klaim yang menunggu konfirmasi. Saldo dan status anggota baru berubah setelah disetujui. */
  function kartuKlaim() {
    if (!canEdit || !K.length) return '';
    var me = auth.currentUser ? auth.currentUser.uid : '', solo = soloHostKini();
    var tertaut = isDev || !!(AKUN && AKUN.status === 'terverifikasi');   // Rules: hanya pengurus tertaut yang bisa memutus klaim
    var adaLain = AKUNS.some(function (a) { return a.id !== me && a.status === 'terverifikasi' && ROLES[a.id]; });
    var rows = K.slice().sort(function (a, b) { return a.ts - b.ts; }).map(function (x) {
      var m = M.filter(function (a) { return a.id === x.id; })[0];
      var terbuka = klBuka === x.id && kBukti[x.id], sah = terbuka && buktiSah(kBukti[x.id]);
      return '<div class="kv"><span><b>' + esc(m ? m.nama : 'Anggota dihapus') + '</b><br><small class="sm">' + rp(x.jumlah) + ' &middot; tgl ' + esc(x.tgl) + '</small></span>' +
        '<span class="acts"><button class="btn ghost sm2" type="button" data-a="klb" data-id="' + esc(x.id) + '">' + (klBuka === x.id ? 'Tutup' : 'Bukti') + '</button></span></div>' +
        (terbuka   /* Setujui dan Tolak baru muncul setelah bukti terbuka, di bawah gambarnya */
          ? (sah ? '<img alt="Bukti transfer" data-bukti="' + esc(x.id) + '" style="max-width:100%;border-radius:8px;margin:6px 0">'
              : '<div class="alert red">' + BUKTI_RUSAK + '</div>') +
            (!tertaut ? '<p class="sm">Akunmu belum tertaut ke data anggota, jadi kamu belum bisa menyetujui atau menolak klaim. Tautkan dulu di Pengaturan &gt; Akun.</p>' :
            (x.uid === me && !solo && !isDev) ? '<p class="sm">Ini klaimmu sendiri. Pengurus lain yang harus menyetujui atau menolaknya.' +
              (adaLain ? '' : ' Saat ini belum ada yang akunnya tertaut: minta mereka mengajukan penautan, lalu setujui di Kelola room &gt; Penautan akun.') + '</p>' :
            '<div class="row">' + (sah ? '<button class="btn" type="button" data-a="kset" data-id="' + esc(x.id) + '" disabled>Setujui</button>' : '') +
            '<button class="btn ghost del" type="button" data-a="ktol" data-id="' + esc(x.id) + '">' + (armed === 'kt' + x.id ? 'Yakin?' : 'Tolak') + '</button></div>')
          : '');
    }).join('');
    return '<div class="card"><h2>Menunggu konfirmasi (' + K.length + ')</h2>' + rows +
      '<p class="sm">Periksa buktinya dan cocokkan dengan uang yang masuk. Saldo dan status anggota baru berubah setelah kamu menyetujui.</p></div>';
  }

  function kartuBayar() {
    if (!BAYAR || !BAYAR.nomor) {
      return isHost ? '<div class="card c-bayar"><h2>Metode pembayaran</h2><p class="sm">Belum diatur.</p><button class="btn ghost" type="button" data-a="kby">Atur metode pembayaran</button></div>' : '';
    }
    var l = bayarLangkah, h = '<div class="card c-bayar"><h2>Metode pembayaran</h2>';
    var info = '<p class="sm">Penyedia: <b>' + esc(BAYAR.dompet) + '</b>' + (BAYAR.an ? ' \u00b7 a.n. ' + esc(BAYAR.an) : '') +
      '<br>Terakhir diubah ' + esc(lalu(BAYAR.ts)) + '</p>';
    var kl = klaimSaya();
    if (kl && kl.tunda) h += '<div class="alert">Klaimmu belum terkonfirmasi server: <b>' + rp(kl.jumlah) + '</b> (tgl ' + esc(kl.tgl) + '). Sambungkan internet; akan terkirim sendiri, jangan kirim ulang.</div>';
    else if (kl) h += '<div class="alert">Menunggu konfirmasi bendahara: <b>' + rp(kl.jumlah) + '</b> (tgl ' + esc(kl.tgl) + '). Kasmu tercatat setelah disetujui.</div>';
    var bisaKlaim = !kl && !akuPengelola() && !!akuAnggota();   /* tombol "Saya sudah bayar" tampil hanya untuk mereka */
    var LANGKAH = [
      ['Pastikan tujuannya benar', 'Cocokkan nama bank atau dompet digital dan nama pemilik dengan yang diumumkan bendahara. Kalau ada yang berbeda, jangan transfer dulu dan tanyakan langsung ke bendahara.'],
      ['Simpan bukti pembayaran', 'Setelah transfer, screenshot bukti pembayarannya dan simpan sampai kasmu tercatat di aplikasi.'],
      ['Konfirmasi ke bendahara', (bisaKlaim ? 'Setelah transfer, lampirkan bukti lalu tekan "Saya sudah bayar" di bawah nomor.' : (kl ? 'Konfirmasimu sudah dibuat, jadi tidak perlu dikirim ulang.' : 'Setelah transfer, tunjukkan bukti itu ke bendahara.')) +
        ' Kas baru tercatat setelah bendahara menyetujui, jadi jangan menganggap sudah lunas sebelum itu.']
    ];
    if (l === 0) {
      h += info + '<button class="btn" type="button" data-a="byb">Lihat nomor</button><p class="sm">Ada tiga pengingat singkat sebelum nomor ditampilkan.</p>';
    } else if (l <= 3) {
      var s = LANGKAH[l - 1];
      h += info + '<div class="alert"><b>' + l + ' dari 3 &middot; ' + s[0] + '</b><br>' + s[1] + '</div>' +
        (l === 3 ? '<label class="sm" style="display:flex;gap:8px;align-items:center"><input id="bysetuju" type="checkbox" style="width:auto;min-height:0"> Saya mengerti dan akan konfirmasi ke bendahara</label>' : '') +
        '<div class="row"><button class="btn ghost" type="button" data-a="byx">Batal</button>' +
        '<button class="btn" type="button" data-a="byn">' + (l === 3 ? 'Tampilkan nomor' : 'Lanjut') + '</button></div><p id="bymsg" class="err"></p>';
    } else {
      h += info + '<div class="kv"><span>Nomor ' + esc(BAYAR.dompet) + '</span><b class="mono" style="font-size: calc(1.15rem * var(--fz, 1));word-break:break-all">' + esc(BAYAR.nomor) + '</b></div>' +
        '<div class="row"><button class="btn" type="button" data-a="bys">Salin nomor</button><button class="btn ghost" type="button" data-a="byx">Sembunyikan</button></div>' +
        '<p class="sm">Setelah transfer: simpan screenshot bukti' + (bisaKlaim ? ', lalu kirim lewat "Saya sudah bayar" di bawah ini.' : (kl ? ' sampai kasmu tercatat.' : ' dan tunjukkan ke bendahara.')) + '</p>';
      if (!kl) {   /* anggota, bendahara, Host, dan Dev yang juga anggota: semua bisa mengirim klaim bayar */
        if (akuPengelola()) h += '<p class="sm">Host (Pengelola) tidak membayar iuran, jadi tidak ada klaim bayar.</p>';
        else if (!akuAnggota()) h += '<p class="sm">Klaim bayar hanya bisa dikirim setelah akunmu tertaut ke data anggota (disetujui pengurus).</p>';
        else {
          var kj = kForm.j !== '' ? kForm.j : String(tagihanPer(akuAnggota(), cur()));
          h += '<h3 style="margin:10px 0 0">Saya sudah bayar</h3>' +
            '<p class="sm">Lampirkan foto bukti transfer. Bendahara akan memeriksa, dan kasmu baru tercatat setelah disetujui.</p>' +
            '<div class="row"><input id="kj" inputmode="numeric" placeholder="Jumlah yang dibayar" value="' + esc(kj) + '"><input id="kt" type="date" value="' + esc(kForm.t || today()) + '"></div>' +
            '<input id="kf" type="file" accept="image/*">' +
            '<p id="kfinfo" class="sm">' + esc(kForm.info || 'Belum ada foto bukti.') + '</p>' +
            '<button class="btn" type="button" id="kkirim" data-a="kkirim"' + (kForm.foto && num(kj) ? '' : ' disabled') + '>Saya sudah bayar</button><p id="kmsg" class="err"></p>';
        }
      }
    }
    return h + '</div>';
  }

  /* =========================================================
   * BAGIAN 8 · TAB ANGGOTA, DETAIL ANGGOTA, DAN PENANGAN KLIK UTAMA
   * Tanggung jawab: daftar anggota (fAnggota), kartu detail anggota (detail), dan PENANGAN KLIK TERDELEGASI untuk seluruh area #view.
   * Sub-bagian: 8.1 daftar anggota, 8.2 detail anggota, 8.3 penangan klik terdelegasi (satu listener, sekitar 190 baris, banyak cabang berdasarkan data-a).
   * Catatan: aksi hampir semua fitur lewat penangan 8.3; menambah tombol baru biasanya berarti menambah cabang di sana.
   * ========================================================= */
  /* ----- BAGIAN 8.1 · Daftar anggota ----- */
  function chipStatus(m) {
    if (isPengelola(m)) return '<span class="chip off">Host (Pengelola)</span>';
    if (m.aktif === false) return '<span class="chip off">Nonaktif</span>';
    return m.st === 'lunas' && m.sd
      ? '<span class="chip lunas">Lunas (s.d. ' + esc(akhirLabel(m.sd)) + ')</span>'
      : '<span class="chip ' + m.st + '">' + kap(m.st) + '</span>';
  }

  function fAnggota() {
    var f = q.toLowerCase();
    var L = D.filter(function (m) {
      if (filt === 'belum' && !(isAktif(m) && m.kurang > 0)) return false;
      if (filt === 'lunas' && !(isAktif(m) && m.kurang === 0)) return false;
      if (filt === 'off' && (isAktif(m) || isPengelola(m))) return false;
      return cocokCari(m, f);
    });
    L.sort(urut);
    var nSungguh = D.filter(anggotaSungguhan).length, nTampil = L.filter(anggotaSungguhan).length;
    $('#cnt').textContent = nTampil === nSungguh ? nSungguh + ' anggota' : nTampil + ' dari ' + nSungguh + ' anggota';

    var html = L.map(function (m) {
      var row =
        '<div class="m" data-s="' + m.id + '">' +
          '<div><b>' + esc(m.nama) + '</b>' + subKode(m) + (KELOMPOK() && !isPengelola(m) ? '<small>' + (kodeTampil() ? ' &middot; ' : '') + esc(ringkasOrang(m)) + '</small>' : '') + '</div>' +
          '<div style="text-align:right">' + chipStatus(m) +
            (m.kurang > 0 && isAktif(m) ? '<div class="sm mono">kurang ' + rp(m.kurang) + '</div>' : '') +
          '</div>' +
        '</div>';
      return sel === m.id ? row + detail(m) : row;
    }).join('');

    $('#list').innerHTML = html ||
      '<p class="sm ks">' + (M.length ? 'Tidak ada yang cocok.' : 'Belum ada anggota.' + (canEdit ? ' Ketuk Tambah atau impor anggota di bawah.' : '')) + '</p>';
  }

  /* ----- BAGIAN 8.2 · Detail anggota ----- */
  function detail(m) {
    var bayar = P.filter(function (p) { return p.mid === m.id; }).sort(terbaru);

    var tabel = isPengelola(m) ? '' : '<div style="overflow-x:auto"><table><tr><th>' + (MINGGU() ? 'Minggu' : 'Bulan') + '</th><th>Tagihan</th><th>Terbayar</th><th>Tgl bayar</th></tr>' +
      m.rows.map(function (r) {   // lama di atas, terbaru di bawah (urutan dari iuran.js, searah Laporan)
        var muka = r.tg.some(function (t) { return kunci(t) < r.b; });
        return '<tr><td>' + bln(r.b) + '</td><td class="mono">' + rp(r.n) + '</td>' +
               '<td class="mono ' + (r.c >= r.n ? 'in' : 'out') + '">' + rp(r.c) +
                 (r.c < r.n ? '<span class="dm" style="color:var(--out)">Kurang ' + rp(r.n - r.c) + '</span>' : '') +
                 (KELOMPOK() ? '<span class="dm">' + orangBayar(m, r) + ' orang</span>' : '') + '</td>' +
               '<td class="sm">' + (r.tg.length ? r.tg.map(tglByr).join(', ') : '-') +
                 (muka ? '<span class="dm">(Bayar di muka)</span>' : '') + '</td></tr>';
      }).join('') + '</table></div>';

    var info = isPengelola(m) ? '' : '<p class="sm">Mulai ditagih: ' + (m.mulai ? bln(m.mulai) : '-') +
      (m.selesai ? ' &middot; berhenti: ' + bln(m.selesai) : '') + '</p>';

    var riwayat = bayar.map(function (p) {
      if (ed && ed.a === 'ep' && ed.id === p.id) return editForm({ id: p.id, t: 'in', ket: m.nama });
      return '<div class="pv hv"><span>' + esc(p.tgl) + '</span><span class="mono in">' + rp(p.jumlah) + '</span>' +
        (canEdit
          ? '<span class="acts"><button class="btn ghost sm2" data-a="ep" data-id="' + p.id + '">Ubah</button>' +
              '<button class="btn ghost sm2 del" data-a="dp" data-id="' + p.id + '">' +
              (armed === 'dp' + p.id ? 'Yakin?' : 'Hapus') + '</button></span>'
          : '') +
        '</div>';
    }).join('');
    var aku = '';   // tombol "Ini aku" dihapus: identitas anggota kini ditentukan penautan akun yang disetujui pengurus
    var h = '<div class="det">' + tabel + info + aku + riwayat;
    if (canEdit) {
      h += blokEdit(m, bayar.length > 0 || IP.some(function (z) { return z.mid === m.id; }),
        m.aktif === false && m.kredit > 0 ? '<p class="sm">Lebihan ' + rp(m.kredit) + ' masuk ke kas karena anggota ini nonaktif.</p>' : '');
    }
    return h + '</div>';
  }

  /* ----- BAGIAN 8.3 · Penangan terdelegasi area #view: keydown dan klik (pusat aksi data-a) ----- */
  $('#view').addEventListener('keydown', function (e) {
    var al = e.target.closest && e.target.closest('.alert[data-ibal]');
    if (al && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); al.click(); }
  });
  /** Semua aksi tombol & ketukan baris di dalam #view. */
  $('#view').addEventListener('click', function (e) {
    if (ibMenu && !e.target.closest('.kwrap')) tutupMenuIB();
    var al = e.target.closest('.alert[data-ibal]');
    if (al) {
      if (al.dataset.ibal === 'buka') { iSel = al.dataset.id; fill(); window.scrollTo(0, 0); }
      else {
        var tp = $('#ibpes'), kg = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        if (tp) tp.scrollIntoView({ behavior: kg ? 'auto' : 'smooth', block: 'start' });
      }
      return;
    }
    var g = e.target.closest('[data-go]');
    if (g) { pgGeser('f', function () { sub = g.dataset.go; PV = []; fSet(); }); return; }

    var b = e.target.closest('button[data-a], button[data-t], button[data-u], button[data-lf], button[data-kat], button[data-ui], button[data-hm]');

    if (!b) {
      var r = e.target.closest('[data-s]');
      if (r) { sel = (sel === r.dataset.s) ? null : r.dataset.s; memEd = null; ed = null; edBuka = ''; gambarAnggota(); }
      return;
    }

    var a = b.dataset.a, id = b.dataset.id;

    // aksi yang boleh dipakai siapa saja
    if (a === 'sback') { kembaliSet(); return; }
    if (a === 'opcek') { var oc = OPS[id]; if (oc) opPeriksa(oc); return; }
    if (a === 'opkirim') { opKirimUlang(id); return; }
    if (a === 'opbuang') { opBuang(id); return; }
    if (a === 'in') { bukaLogin(); return; }
    if (a === 'lg') { loginGoogle(b, function (m) { var g = $('#gmsg'); if (g) g.textContent = m; }); return; }
    if (a === 'ajuan') { kirimAjuan(b); return; }
    if (a === 'ajb') { batalAjuan(); return; }
    var th = b.dataset.t, uk = b.dataset.u;
    if (b.dataset.kat !== undefined) { uiKat = (uiKat === b.dataset.kat) ? '' : b.dataset.kat; fSet(); return; }
    if (b.dataset.ui) { bekukanTema(); lsSet('kk-ui', b.dataset.ui); fSet(); return; }
    if (b.dataset.hm) { lsSet('kk-hemat', b.dataset.hm); fSet(); return; }
    if (th) { lsSet('kk-tema', th); fSet(); return; }
    if (uk) { lsSet('kk-ukuran', uk); fSet(); return; }
    if (b.dataset.lf !== undefined) { lf = b.dataset.lf; gambarLaporan(); return; }

    if (a === 'out') { if (arm('out')) auth.signOut(); return; }
    if (a === 'ckd') { salin(KODE, b); return; }
    if (a === 'ctl') { salin(location.origin + location.pathname + '?r=' + KODE, b); return; }
    if (a === 'byb') { bayarLangkah = 1; fill(); return; }
    if (a === 'byx') { bayarLangkah = 0; fill(); return; }
    if (a === 'byn') {
      if (bayarLangkah === 3 && !($('#bysetuju') && $('#bysetuju').checked)) { $('#bymsg').textContent = 'Centang dulu bahwa kamu mengerti.'; return; }
      bayarLangkah++; fill(); return;
    }
    if (a === 'bys') { if (BAYAR) salin(BAYAR.nomor, b); return; }
    if (a === 'kkirim') { kirimKlaim(); return; }
    if (a === 'klb' && canEdit) { lihatBukti(id); return; }
    if (a === 'kset' && canEdit) { setujuiKlaim(id); return; }
    if (a === 'abk' && canEdit) { popupBukti(id); return; }
    if (a === 'ktol' && canEdit) { if (!arm('kt' + id)) return; tolakKlaim(id); return; }
    if (a === 'cuid') { salin(auth.currentUser.uid, b); return; }
    if (a === 'dve' && isDev) {
      devEdit = !devEdit;
      audit(KODE, RNAMA, devEdit ? 'Aktifkan edit' : 'Matikan edit', 'Mode edit Dev');
      terapkanPeran(); return;
    }
    if (a === 'dvm' && isDev) { bukaPanel(id); return; }
    if (a === 'dvg' && isDev) { dvGrup[id] = b.getAttribute('aria-expanded') !== 'true'; tampilSemuaRoom(); return; }
    if (a === 'dvb' && isDev) { unduhRoom(id); return; }
    if (a === 'dvr' && isDev) { pulihRoom(); return; }
    if (a === 'dh' && isDev) { dhKode = id; tampilSemuaRoom(); return; }
    if (a === 'dhx' && isDev) { dhKode = ''; tampilSemuaRoom(); return; }
    if (a === 'dh2' && isDev) {
      if (normKode($('#dk').value) !== id) { $('#dhm').className = 'err'; $('#dhm').textContent = 'Kode tidak cocok.'; return; }
      hapusRoom(id); return;
    }
    if (a === 'gr') { var rr = daftarRoom().filter(function (x) { return x.kode === id; })[0]; pilihRoom(id, (rr && rr.nama) || b.getAttribute('data-nm')); return; }
    if (a === 'tk') { tempelKode(); return; }
    if (a === 'jr') { masukRoom(); return; }
    if (a === 'br') { buatRoom(b); return; }
    if (a === 'kroom') {
      if (!arm('kroom')) return;
      lupakanRoom(KODE); lsSet('kk-room-aktif', ''); muatUlang();
      return;
    }

    if (a === 'ibm') {
      ibMenu = !ibMenu;
      var km = $('.kmenu'); if (km) km.hidden = !ibMenu;
      b.setAttribute('aria-expanded', String(ibMenu));
      return;
    }
    if (a === 'ibo') { ibMenu = false; iSel = id; fill(); tabMasuk('f', true); window.scrollTo(0, 0); return; }
    if (a === 'ibn' && canEdit) { ibBuat = true; fill(); return; }
    if (a === 'ibb') { ibBuat = false; ibF = { n: '', p: '', t: '' }; fill(); return; }
    if (a === 'ibk') { ibMenu = false; iSel = ''; fill(); window.scrollTo(0, 0); return; }
    if (a === 'ibu') { unduhRekapIB(id); return; }
    if (a === 'ibua') { unduhRekapSemuaIB(); return; }
    if (a === 'kkganti') { bukaMenuGanti(); return; }
    if (a === 'xc') { unduhRekap(); return; }
    if (a === 'xp') { cetakRekap(); return; }
    if (a === 'xs') { salin(teksRingkasKas(), b); return; }
    if (a === 'ibr') { var ir = IUR.filter(function (x) { return x.id === id; })[0]; if (ir) salin(teksRingkasIB(ir), b); return; }

    if (!db || !canEdit) return;
    if (a === 'pen') { edBuka = (edBuka === id) ? '' : id; memEd = null; gambarAnggota(); return; }
    if (a === 'fsim' && isHost) { simpanFitur(); return; }
    if (a === 'ibc') { qPre = iSel; tab = 'catat'; show(); tabMasuk('f', false); window.scrollTo(0, 0); return; }
    if (a === 'ibt') { ibMenu = false; tutupIB(id); return; }
    if (a === 'ibh' && isHost) { hapusIB(id); return; }
    if (a === 'ibp') { hapusBayarIB(id); return; }
    if (a === 'ibx') { hapusKeluarIB(id); return; }
    if (a === 'xj') { unduhCadangan(); return; }
    if (a === 'sl' && isHost) { salinDataLama(b); return; }
    if (a === 'pad' && isHost) { tambahPengurus(); return; }
    if (a === 'prm' && isHost) { hapusPengurus(id); return; }
    if (a === 'thost' && isHost) { alihHost(id); return; }
    if (a === 'tsetuju' && canEdit) { if (arm('ts' + id + b.dataset.m)) setujuiAjuan(id, b.dataset.m); return; }
    if (a === 'ttolak' && canEdit) { if (arm('tt' + id)) tolakAjuan(id); return; }
    if (a === 'tcabut' && canEdit) { if (arm('tc' + id)) cabutTautan(id); return; }
    if (a === 'thapus' && canEdit) { if (arm('th2' + id)) hapusAkunLain(id); return; }
    var m = D.find(function (x) { return x.id === id; });

    if (a === 'kel') { openSet('anggota'); return; }
    if (a === 'kby') { openSet('bayar'); return; }
    if (a === 'more') { histN += 20; fill(); return; }
    if (a === 'rem') { pengingat = teksPengingat(); fHome(); return; }
    if (a === 'rcp') {
      var area = $('#rt');
      if (area) area.select();
      try { navigator.clipboard.writeText(pengingat); } catch (er) { document.execCommand('copy'); }
      b.textContent = 'Tersalin';
      return;
    }
    if (a === 'sj') { simpanJumlah(id); return; }
    if (a === 'aok') { tambahAnggota(); return; }
    if (a === 'ksim') { simpanLabelKode(); return; }
    if (a === 'ipr') { pratinjauImpor(); return; }
    if (a === 'iok') { jalankanImpor(); return; }
    if (a === 'iacak') { acakKodeImpor(); return; }
    if (a === 'aacak') { acakKodeTambah(); return; }
    if (a === 'kkosong' && canEdit) { isiKodeKosong(); return; }
    if (a === 'ksalin') { salinDaftarKode(b); return; }
    if (a === 'iun') { batalkanImpor(); return; }
    if (a === 'cok') { ubahIuran(); return; }
    if (a === 'bsim' && isHost) { simpanBayar(); return; }
    if (a === 'bhap' && isHost) { hapusBayar(); return; }
    if (a === 'sb') { ubahBase(); return; }
    if (a === 'kb') { var kk = $('#cbKartu'); if (kk) { kk.hidden = !kk.hidden; if (!kk.hidden) { $('#cb').focus(); kk.scrollIntoView({ block: 'center', behavior: 'smooth' }); } } return; }
    if (a === 'ssa') { simpanSaldoAwal(); return; }
    if (a === 'dn') { hapusNaik(id); return; }

    if (a === 'sv') {
      var nama = $('#en').value.trim().replace(/\s+/g, ' ');
      var ada = !!$('#ei');                          // kolom kode disembunyikan: nilai lama dibiarkan
      var nim = ada ? $('#ei').value.trim() : '';
      if (!nama) { $('#emsg').textContent = 'Nama tidak boleh kosong.'; return; }
      if (nimDipakai(nim, id)) { $('#emsg').textContent = labelKode() + ' itu sudah dipakai anggota lain.'; return; }
      if (ada && nim !== (m.nim || '') && !lolosKode(nim, id, $('#emsg'))) return;   // kode lama yang tidak diubah tidak diperingatkan
      memEd = null; edBuka = '';
      var ket = function (n, k) { return n + (ada ? ' (' + labelKode() + ' ' + (k || '-') + ')' : ''); };
      simpan(function (bt) { bt.update(db.doc('members/' + id), ada ? { nama: nama, nim: nim } : { nama: nama }); },
        'Ubah anggota', ket(m.nama, m.nim) + ' menjadi ' + ket(nama, nim));
    }

    if (a === 'tg') {
      if (isPengelola(m)) return;
      edBuka = '';
      var aktifkan = (m.aktif === false);
      simpan(function (bt) { bt.update(db.doc('members/' + id), aktifkan ? { aktif: true, selesai: null } : { aktif: false, selesai: cur() }); },
        'Status anggota', m.nama + (aktifkan ? ' diaktifkan' : ' dinonaktifkan'));
    }

    if (a === 'dp') {
      var p = P.find(function (x) { return x.id === id; });
      if (!p) return;
      var tolakDp = alasanTolakCatat(p.mid); if (tolakDp) { note(tolakDp, 'red'); return; }
      if (!arm('dp' + id)) return;
      var pm = M.find(function (x) { return x.id === p.mid; }) || {};
      simpan(function (bt) { bt.delete(db.doc('pay/' + id)); }, 'Hapus kas', (pm.nama || '?') + ' ' + rp(p.jumlah) + ' tgl ' + p.tgl);
    }

    if (a === 'dx') {
      if (!arm('dx' + id)) return;
      var x = X.find(function (z) { return z.id === id; });
      if (!x) return;
      simpan(function (bt) { bt.delete(db.doc('exp/' + id)); }, x.kind === 'masuk' ? 'Hapus pemasukan lain' : 'Hapus catatan keluar', x.ket + ' ' + rp(x.jumlah));
    }

    if (a === 'ep' || a === 'ex') {
      var rec = (a === 'ep' ? P : X).find(function (r) { return r.id === id; });
      if (!rec) return;
      armed = '';
      ed = { a: a, id: id, tgl: rec.tgl || today(), jml: Number(rec.jumlah).toLocaleString('id-ID'), ket: rec.ket || '' };
      fill();
    }

    if (a === 'hb') { ed = null; fill(); }
    if (a === 'hs') simpanUbah(id);

    if (a === 'dm') {
      if (!arm('dm' + id)) return;
      sel = null;
      simpan(function (bt) { bt.delete(db.doc('members/' + id)); }, 'Hapus anggota', m.nama);
    }
  });

  /* =========================================================
   * BAGIAN 9 · ANGGOTA: TAMBAH, IMPOR, IURAN, PENGINGAT
   * Tanggung jawab: tambah anggota, label dan jenis Kode Anggota, pembayaran/iuran per anggota, saldo awal, pengingat, kode acak, impor massal.
   * Sub-bagian: 9.1 tambah anggota dan label kode, 9.2 pembayaran dan iuran, 9.3 pengingat, 9.4 kode acak dan salin daftar kode, 9.5 impor massal.
   * ========================================================= */
  /* ----- BAGIAN 9.1 · Tambah anggota dan label Kode Anggota ----- */
  function tambahAnggota() {
    var nama = $('#an').value.trim().replace(/\s+/g, ' ');
    var nim = $('#ai') ? $('#ai').value.trim() : '';
    var mulai = kunci($('#am').value);
    var msg = $('#amsg');
    if (!nama || !mulai) { msg.className = 'err'; msg.textContent = 'Isi nama dan ' + (MINGGU() ? 'tanggal' : 'bulan') + ' mulai.'; return; }
    if (nimDipakai(nim)) { msg.className = 'err'; msg.textContent = labelKode() + ' itu sudah dipakai.'; return; }
    if (!lolosKode(nim, 'baru', msg)) return;
    var orang = KELOMPOK() ? bacaJumlah($('#aj').value) : 0;
    if (KELOMPOK() && !orang) { msg.className = 'err'; msg.textContent = 'Isi jumlah orang, minimal 1.'; return; }
    msg.className = 'sm';
    msg.textContent = 'Menyimpan…';
    if ($('#aj')) $('#aj').value = '';
    $('#an').value = '';
    if ($('#ai')) $('#ai').value = '';
    simpan(function (b) { var d = { nama: nama, nim: nim, mulai: mulai, aktif: true, ts: Date.now() };
      if (orang) d.jumlah = [{ dari: mulai, n: orang }];
      b.set(db.collection('members').doc(), d); },
      'Tambah anggota', nama).then(function (ok) {
      msg.className = ok ? 'ok' : 'err';
      msg.textContent = ok ? nama + ' ditambahkan.' : 'Gagal menyimpan. Isi lagi dan coba ulang.';
    });
  }

  /** Gambar ulang Kelola anggota setelah label berubah, tanpa menghilangkan isian yang sedang diketik. */
  function gambarKelola(pesan, kelas) {
    if (tab !== 'set' || sub !== 'anggota') return;
    var isian = {};
    ['an', 'ai', 'aj', 'am', 'ib', 'im', 'kl', 'kd', 'kj'].forEach(function (i) { var el = $('#' + i); if (el) isian[i] = el.value; });
    PV = [];
    fSet();
    Object.keys(isian).forEach(function (i) { var el = $('#' + i); if (el) el.value = isian[i]; });
    var msg = $('#kmsg'); if (msg) { msg.className = kelas; msg.textContent = pesan; }
  }
  function simpanLabelKode() {
    var teks = $('#kl').value.trim().replace(/\s+/g, ' ').slice(0, 20).trim(), tampil = $('#kt').checked;
    var dg = $('#kd').value.trim(), jenis = $('#kj').value;
    if (dg && (!/^\d+$/.test(dg) || +dg < 1 || +dg > 30)) { gambarKelola('Jumlah digit harus angka 1 sampai 30, atau kosongkan.', 'err'); return; }
    var lama = CFG, baru = Object.assign({}, CFG, { kodeLabel: teks, kodeTampil: tampil, kodeJenis: jenis });
    if (dg) baru.kodeDigit = +dg; else delete baru.kodeDigit;
    var janji = simpan(function (b) { b.set(db.doc('cfg/main'), baru); },
      'Ubah label anggota', (teks || 'Kode Anggota') + (tampil ? ' (ditampilkan)' : ' (disembunyikan)') +
      ', ' + ({ 'angka': 'angka saja', 'huruf-angka': 'huruf dan angka', 'huruf': 'huruf saja' })[jenis] + (dg ? ', ' + dg + ' digit' : ''));
    CFG = baru;
    gambarKelola('Menyimpan…', 'sm');
    janji.then(function (ok) {
      if (!ok && CFG === baru) CFG = lama;
      gambarKelola(ok ? 'Label identitas tersimpan.' : 'Gagal menyimpan. Pastikan aturan Firestore terbaru sudah dipublikasikan.', ok ? 'ok' : 'err');
    });
  }

  /* ----- BAGIAN 9.2 · Pembayaran, iuran per anggota, saldo awal, nominal dasar ----- */
  function samar(n) { n = String(n || ''); return '…' + n.slice(-3); }   // nomor tidak boleh bocor ke Riwayat
  function simpanBayar() {
    var d = ($('#bd').value || '').trim(), n = ($('#bn').value || '').replace(/\D/g, ''), an = ($('#ba').value || '').trim(), msg = $('#bmsg');
    if (!d || n.length < 5) { msg.textContent = 'Isi nama bank atau dompet digital dan nomor pembayaran (minimal 5 angka).'; return; }
    if (BAYAR && BAYAR.dompet === d && BAYAR.nomor === n && (BAYAR.an || '') === an) { msg.textContent = 'Tidak ada yang berubah.'; return; }
    msg.textContent = '';
    var lama = BAYAR && BAYAR.nomor ? BAYAR.dompet + ' ' + samar(BAYAR.nomor) + ' menjadi ' : '';
    bayarLangkah = 0;
    simpan(function (b) { b.set(db.doc('cfg/bayar'), { dompet: d, nomor: n, an: an, ts: Date.now() }); },
      lama ? 'Ubah metode pembayaran' : 'Atur metode pembayaran', lama + d + ' ' + samar(n));
  }
  function hapusBayar() {
    if (!BAYAR || !arm('bhap')) return;
    var d = BAYAR.dompet;
    bayarLangkah = 0;
    simpan(function (b) { b.delete(db.doc('cfg/bayar')); }, 'Hapus metode pembayaran', d);
  }

  /** Anggota yang tadinya lunas (termasuk bayar di muka) pada suatu periode, tetapi jadi kurang bila daftar kenaikan diganti menjadi naikBaru. */
  function dampakNominal(naikBaru) {
    var asli = CFG, sebelum = {}, hasil = [];
    M.forEach(function (m) { if (isAktif(m)) sebelum[m.id] = hitung(m).rows; });
    CFG = Object.assign({}, CFG, { naik: naikBaru });
    try {
      M.forEach(function (m) {
        var lama = sebelum[m.id]; if (!lama) return;
        var baru = hitung(m).rows, kurangTot = 0;
        lama.forEach(function (r0) {
          if (!(r0.c > 0 && r0.c >= r0.n)) return;
          var r1 = baru.filter(function (r) { return r.b === r0.b; })[0];
          if (r1 && r1.c < r1.n) kurangTot += r1.n - r1.c;
        });
        if (kurangTot > 0) hasil.push({ nama: m.nama, kurang: kurangTot });
      });
    } finally { CFG = asli; }
    return hasil;
  }
  var nkTunda = '';   // perubahan nominal yang peringatannya sudah ditampilkan; ketukan kedua pada perubahan yang sama melanjutkan
  function ubahIuran() {
    var v = num($('#cn').value), m = kunci($('#cm').value);
    if (!v || !m) return;
    var naik = (CFG.naik || []).filter(function (x) { return x.dari !== m; });
    naik.push({ dari: m, nominal: v });
    var kk = v + '|' + m, pesan = $('#cmsg');
    if (nkTunda !== kk) {
      var dp = dampakNominal(naik);
      if (dp.length) {
        nkTunda = kk;
        if (pesan) {
          pesan.textContent = dp.length + ' anggota yang tadinya lunas atau sudah bayar di muka akan menjadi kurang, total ' + rp(sum(dp, function (x) { return x.kurang; })) +
            ' (' + dp.slice(0, 3).map(function (x) { return x.nama; }).join(', ') + (dp.length > 3 ? ', dan ' + (dp.length - 3) + ' lainnya' : '') +
            '). Ketuk Terapkan sekali lagi untuk melanjutkan.';
          pesan.hidden = false;
        }
        return;
      }
    }
    nkTunda = ''; if (pesan) { pesan.textContent = ''; pesan.hidden = true; }
    $('#cn').value = '';
    simpan(function (b) { b.set(db.doc('cfg/main'), Object.assign({}, CFG, { naik: naik })); },
      'Ubah nominal kas', rp(v) + ' mulai ' + bln(m));
  }

  /** Saldo awal = uang yang sudah ada sebelum room dibuat; disimpan sebagai pemasukan lain bernama "Saldo awal". */
  function simpanSaldoAwal() {
    var v = num($('#sa').value), t = $('#st').value, msg = $('#smsg');
    if (!v || !t) { msg.className = 'err'; msg.textContent = 'Isi jumlah dan tanggalnya.'; return; }
    var ada = X.filter(function (x) { return x.kind === 'masuk' && String(x.ket).toLowerCase() === 'saldo awal'; })[0];
    if (ada) {
      msg.className = 'err';
      msg.textContent = 'Saldo awal sudah dicatat (' + rp(ada.jumlah) + '). Ubah atau hapus lewat daftar pemasukan lain, jangan dicatat dua kali.';
      return;
    }
    msg.className = 'sm'; msg.textContent = 'Menyimpan…';
    $('#sa').value = '';
    simpan(function (b) { b.set(db.collection('exp').doc(), { tgl: t, ket: 'Saldo awal', jumlah: v, kind: 'masuk', ts: Date.now() }); },
      'Catat saldo awal', rp(v) + ' tgl ' + t).then(function (ok) {
      msg.className = ok ? 'ok' : 'err';
      msg.textContent = ok ? 'Saldo awal tersimpan di kas umum.' : 'Gagal menyimpan. Isi lagi dan coba ulang.';
    });
  }

  function ubahBase() {
    var v = num($('#cb').value);
    if (!v) return;
    $('#cb').value = '';
    if ($('#cbKartu')) $('#cbKartu').hidden = true;
    simpan(function (b) { b.set(db.doc('cfg/main'), Object.assign({}, CFG, { base: v })); },
      'Ubah nominal awal', rp(CFG.base || 10000) + ' menjadi ' + rp(v));
  }

  function hapusNaik(dari) {
    if (!arm('dn' + dari)) return;
    var naik = (CFG.naik || []).filter(function (x) { return x.dari !== dari; });
    simpan(function (b) { b.set(db.doc('cfg/main'), Object.assign({}, CFG, { naik: naik })); },
      'Hapus kenaikan kas', 'mulai ' + bln(dari));
  }

  /* ----- BAGIAN 9.3 · Pengingat ----- */
  function teksPengingat() {
    var belum = D.filter(function (m) { return isAktif(m) && m.kurang > 0; }).sort(urut);
    return belum.length
      ? 'Pengingat kas (' + bln(cur()) + '). Yang belum lunas:\n' +
        belum.map(function (m, i) {
          return (i + 1) + '. ' + m.nama + ' - kurang ' + rp(m.kurang);
        }).join('\n') + (BAYAR && BAYAR.nomor
          ? '\n\nPembayaran dapat dilakukan dengan dua cara:\n\n• Tunai: Serahkan pembayaran langsung kepada Bendahara.\n\n• Transfer: Buka aplikasi, lihat detail pembayaran pada bagian "Metode pembayaran", lalu lakukan pembayaran. Setelah itu, tekan "Saya sudah bayar" dan sertakan bukti pembayaran.'
          : '\n\nSilakan serahkan pembayaran langsung kepada Bendahara.') + '\n\nTerima kasih.'
      : 'Semua anggota sudah lunas.';
  }

  /* ----- BAGIAN 9.4 · Kode acak (impor, tambah, isi kosong) dan salin daftar kode ----- */
  /** Tombol "Acak kode" di pratinjau impor: hanya baris yang kodenya kosong; kode yang diketik tidak diubah. */
  function acakKodeImpor() {
    var im = $('#imsg'), kosong = PV.filter(function (r) { return r.nama && !r.nim && r.s !== 'bad'; });
    if (!kosong.length) return;
    var hasil = buatKodeBanyak(kodeTerpakai(PV.map(function (r) { return r.nim; })), kosong.length);
    if (hasil.err) { im.className = 'err'; im.textContent = hasil.err; return; }
    kosong.forEach(function (r, i) { ACAK_IMPOR[r.kunci] = hasil.kode[i]; });
    pratinjauImpor();
    im = $('#imsg'); im.className = 'sm'; im.textContent = kosong.length + ' kode dibuat. Periksa dulu, lalu ketuk Impor.';
  }
  /** Tombol "Acak" di form Tambah anggota: mengisi kolom kode. */
  function acakKodeTambah() {
    var el = $('#ai'), msg = $('#amsg');
    if (!el) return;
    var hasil = buatKodeBanyak(kodeTerpakai(), 1);
    if (hasil.err) { msg.className = 'err'; msg.textContent = hasil.err; return; }
    el.value = hasil.kode[0]; msg.textContent = '';
  }
  /** "Isi kode kosong": semua anggota yang kodenya masih kosong mendapat kode acak, dalam SATU batch (maks 400). */
  function isiKodeKosong() {
    var km = $('#kmsg2'), kosong = M.filter(function (m) { return !m.nim && anggotaSungguhan(m); });
    if (!kosong.length) { km.className = 'ok'; km.textContent = 'Semua anggota sudah punya ' + labelKode() + '.'; return; }
    if (kosong.length > 400) { km.className = 'err'; km.textContent = 'Maksimal 400 anggota sekali isi. Isi sebagian dulu.'; return; }
    var hasil = buatKodeBanyak(kodeTerpakai(), kosong.length);
    if (hasil.err) { km.className = 'err'; km.textContent = hasil.err; return; }
    if (armed !== 'kk') { km.className = 'sm'; km.textContent = 'Ketuk sekali lagi untuk mengisi ' + kosong.length + ' ' + labelKode() + ' yang kosong.'; }
    if (!arm('kk')) return;
    km.className = 'sm'; km.textContent = 'Menyimpan…';
    simpan(function (b) { kosong.forEach(function (m, i) { b.update(db.doc('members/' + m.id), { nim: hasil.kode[i] }); }); },
      'Isi kode anggota', kosong.length + ' anggota diberi kode acak').then(function (ok) {
      var e = $('#kmsg2'); if (!e) return;
      e.className = ok ? 'ok' : 'err';
      e.textContent = ok ? kosong.length + ' ' + labelKode() + ' terisi. Ketuk "Salin daftar kode" untuk membagikannya.' : 'Gagal menyimpan, tidak ada kode yang berubah.';
    });
  }
  /** "Salin daftar kode": satu baris per anggota ("Nama: kode"), urut nama. */
  function salinDaftarKode(tombol) {
    var km = $('#kmsg2'), ada = M.filter(function (m) { return m.nim && anggotaSungguhan(m); }).sort(byNama);
    if (!ada.length) { km.className = 'err'; km.textContent = 'Belum ada anggota yang punya ' + labelKode() + '.'; return; }
    salin('Daftar ' + labelKode() + (RNAMA ? ' ' + RNAMA : '') + '\n' + ada.map(function (m) { return m.nama + ': ' + m.nim; }).join('\n'), tombol);
    km.className = 'ok'; km.textContent = ada.length + ' baris disalin.';
    setTimeout(function () { if (tombol) tombol.textContent = 'Salin daftar kode'; }, 2500);
  }

  /* ----- BAGIAN 9.5 · Impor massal ----- */
  function parseImpor(teks) { return KD.parseImpor(CFG, teks); }   // pengurai di kode.js

  function pratinjauImpor() {
    var seen = {}, urutNama = {};
    var pk = kodeTampil();
    PV = parseImpor($('#ib').value).map(function (r) {
      var s = 'ok', w = '';
      if (!pk) r.nim = '';                      // kolom kode disembunyikan: hanya nama yang diimpor
      var kn = r.nama.toLowerCase(); urutNama[kn] = (urutNama[kn] || 0) + 1; r.kunci = kn + '|' + urutNama[kn];
      if (pk && !r.nim && ACAK_IMPOR[r.kunci]) { r.nim = ACAK_IMPOR[r.kunci]; r.acak = true; }   // tetap melewati pemeriksaan format dan kembar di bawah
      if (r.nim && (nimDipakai(r.nim) || seen[r.nim])) { s = 'bad'; w = labelKode() + ' kembar'; }
      else if ((pk && !r.nim) || !r.nama) { s = 'warn'; w = !r.nama ? 'Nama kosong' : labelKode() + ' kosong'; }
      else if (pk && cekKode(r.nim)) { s = 'warn'; w = cekKode(r.nim); }
      else if (r.acak && !M.some(function (m) { return anggotaSungguhan(m) && m.nama.toLowerCase() === r.nama.toLowerCase(); })) { s = 'ok'; w = 'Kode acak'; }
      else if (M.some(function (m) { return anggotaSungguhan(m) && m.nama.toLowerCase() === r.nama.toLowerCase(); })) { s = 'warn'; w = 'Mungkin dobel'; }
      if (KELOMPOK() && !r.orang) { s = 'bad'; w = 'Jumlah orang harus diisi, minimal 1'; }
      if (r.nim) seen[r.nim] = 1;
      r.s = s; r.w = w;
      return r;
    }).sort(byNama);

    var hitungStatus = function (s) { return PV.filter(function (r) { return r.s === s; }).length; };
    var kelas = { ok: 'lunas', warn: 'kurang', bad: 'belum' };
    var label = { ok: 'siap', warn: 'cek', bad: 'salah' };

    $('#ipv').innerHTML =
      '<p class="sm"><b>' + hitungStatus('ok') + ' siap, ' + hitungStatus('warn') + ' perlu dicek, ' +
      hitungStatus('bad') + ' bermasalah.</b> Baris bermasalah dilewati.</p>' +
      (pk && PV.some(function (r) { return r.nama && !r.nim; })
        ? '<div class="row"><button class="btn ghost sm2" type="button" data-a="iacak">Acak kode</button>' +
          '<span class="sm">' + panjangKodeAcak() + (kodeJenis() === 'angka' ? ' digit angka' : kodeJenis() === 'huruf' ? ' huruf' : ' huruf dan angka') + ', sesuai pengaturan di bawah.</span></div>' : '') +
      PV.map(function (r) {
        return '<div class="pv"><span class="chip ' + kelas[r.s] + '">' + label[r.s] + '</span>' +
               '<span>' + esc(r.nama || '(tanpa nama)') + (r.orang ? ' · ' + r.orang + ' orang' : '') + '</span><span class="mono">' + esc(r.nim) + '</span>' +
               '<span class="sm">' + esc(r.w) + '</span></div>';
      }).join('');

    $('#iok').hidden = !PV.some(function (r) { return r.s !== 'bad' && r.nama; });
  }

  function jalankanImpor() {
    var batch = Date.now(), mulai = kunci($('#im').value);
    var ok = PV.filter(function (r) { return r.s !== 'bad' && r.nama; });
    var im = $('#imsg');
    if (!mulai || !ok.length) return;
    if (ok.length > 400) { im.textContent = 'Maksimal 400 anggota sekali impor. Bagi daftarnya.'; return; }
    $('#iok').hidden = true;
    im.textContent = 'Menyimpan…';
    simpan(function (b) {
      ok.forEach(function (r) {
        var d = { nama: r.nama, nim: r.nim, mulai: mulai, aktif: true, batch: batch, ts: batch };
        if (KELOMPOK()) d.jumlah = [{ dari: mulai, n: r.orang }];
        b.set(db.collection('members').doc(), d);
      });
    }, 'Impor anggota', ok.length + ' anggota, mulai ditagih ' + bln(mulai)).then(function (berhasil) {
      var el = $('#imsg');
      if (!el) return;
      if (!berhasil) { el.textContent = 'Impor gagal, tidak ada anggota yang tersimpan. Daftar di atas masih ada.'; $('#iok').hidden = false; return; }
      el.textContent = ok.length + ' anggota diimpor. Daftar urut nama.' + (ok.some(function (r) { return r.acak; }) ? ' Salin daftar kodenya di kartu "Kode anggota" di bawah, lalu bagikan ke anggota.' : '');
      ACAK_IMPOR = {};
      $('#ib').value = '';
      $('#ipv').innerHTML = '';
      PV = [];
    });
  }

  function batalkanImpor() {
    var batch = Math.max.apply(null, M.map(function (m) { return m.batch || 0; }));
    var im = $('#imsg');
    if (!batch) { im.textContent = 'Tidak ada impor yang bisa dibatalkan.'; return; }
    if (armed !== 'undo') im.textContent = 'Tekan sekali lagi untuk membatalkan impor terakhir.';
    if (!arm('undo')) return;

    var hapus = M.filter(function (m) { return m.batch === batch && !P.some(function (p) { return p.mid === m.id; }); });
    if (!hapus.length) { im.textContent = 'Semua anggota hasil impor terakhir sudah punya pembayaran, jadi dipertahankan.'; return; }
    simpan(function (b) { hapus.forEach(function (m) { b.delete(db.doc('members/' + m.id)); }); },
      'Batalkan impor', hapus.length + ' anggota dihapus').then(function (ok) {
      var el = $('#imsg');
      if (el) el.textContent = ok ? hapus.length + ' anggota hasil impor terakhir dihapus (yang sudah punya pembayaran dipertahankan).' : 'Gagal membatalkan.';
    });
  }

  /* =========================================================
   * BAGIAN 10 · TAB CATAT
   * Tanggung jawab: form catat pemasukan/pengeluaran, riwayat catatan, dan ubah/hapus catatan.
   * Sejak Tahap E1c fCatat dan editForm adalah adaptor: HTML opsi anggota, riwayat, dan form ubah dibuat catat.js dari snapshot baca-saja;
   * pembacaan/penulisan DOM, ed, simpanUbah, tambah*, dan semua operasi Firestore tetap di sini.
   * ========================================================= */
  function fCatat() {
    // simpan ketikan yang sedang berlangsung supaya tidak hilang saat data diperbarui
    if (ed && $('#htg')) {
      ed.tgl = $('#htg').value;
      ed.jml = $('#hjm').value;
      if ($('#hkt')) ed.ket = $('#hkt').value;
    }
    if (ed && !(ed.a === 'ep' ? P : X).some(function (r) { return r.id === ed.id; })) ed = null;

    var s = $('#pm'), pilihan = s.value;
    s.innerHTML = LC.opsiAnggota({ D: D, isAktif: isAktif, urut: urut, esc: esc, atrKode: atrKode, teksKode: teksKode, rp: rp });
    s.value = pilihan;

    $('#hist').innerHTML = LC.riwayat({ P: P, X: X, M: M, ed: ed, armed: armed, histN: histN, terbaru: terbaru, esc: esc, rp: rp });
    if ($('#hjm')) maskRupiah($('#hjm'));
  }

  /** Form ubah satu catatan; dipakai di tab Catat dan di rincian anggota. */
  function editForm(h) { return LC.editForm({ ed: ed, esc: esc }, h); }

  /** Simpan perubahan satu catatan (tanggal, jumlah, keperluan). Anggota tidak bisa diganti. */
  function simpanUbah(id) {
    if (!ed || ed.id !== id) return;
    var isPay = ed.a === 'ep';
    var rec = (isPay ? P : X).find(function (r) { return r.id === id; });
    if (!rec) { ed = null; fill(); return; }

    var t = $('#htg').value, j = num($('#hjm').value);
    var k = isPay ? '' : $('#hkt').value.trim().replace(/\s+/g, ' ');
    if (!t || !j || (!isPay && !k)) {
      $('#hmsg').textContent = isPay ? 'Isi tanggal dan jumlah.' : 'Isi keperluan, tanggal, dan jumlah.';
      return;
    }

    if (isPay) { var tolakUb = alasanTolakCatat(rec.mid); if (tolakUb) { var hm = $('#hmsg'); if (hm) hm.textContent = tolakUb; return; } }
    var ubah = [];
    if (t !== rec.tgl) ubah.push('tgl ' + rec.tgl + ' menjadi ' + t);
    if (j !== rec.jumlah) ubah.push(rp(rec.jumlah) + ' menjadi ' + rp(j));
    if (!isPay && k !== rec.ket) ubah.push('keperluan "' + rec.ket + '" menjadi "' + k + '"');

    ed = null;
    if (ubah.length) {
      if (isPay) {
        var pm = M.find(function (m) { return m.id === rec.mid; }) || {};
        simpan(function (bt) { bt.update(db.doc('pay/' + id), { tgl: t, jumlah: j }); }, 'Ubah kas', (pm.nama || '?') + ': ' + ubah.join('; '));
      } else {
        simpan(function (bt) { bt.update(db.doc('exp/' + id), { tgl: t, ket: k, jumlah: j }); }, rec.kind === 'masuk' ? 'Ubah pemasukan lain' : 'Ubah catatan keluar', rec.ket + ': ' + ubah.join('; '));
      }
    }
    fill();
  }

  function tambahIuran(e) {
    e.preventDefault();
    var id = $('#pm').value, j = num($('#pj').value), t = $('#pt').value;
    var m = D.find(function (x) { return x.id === id; });
    var msg = $('#pmsg');

    if (!m || !j || !t) { msg.className = 'err'; msg.textContent = 'Lengkapi anggota, tanggal, dan jumlah.'; return; }
    var tolak = alasanTolakCatat(id); if (tolak) { msg.className = 'err'; msg.textContent = tolak; return; }

    var kunci = 'i|' + id + '|' + t + '|' + j;
    if (dup !== kunci && P.some(function (p) { return p.mid === id && p.tgl === t && p.jumlah === j; })) {
      dup = kunci;
      msg.className = 'err';
      msg.textContent = 'Sudah ada catatan kas ' + m.nama + ' ' + rp(j) + ' tgl ' + t + '. Ketuk Simpan lagi bila memang benar dua kali.';
      return;
    }
    dup = '';

    var lebih = Math.max(0, m.paid + j - m.tagih);
    var pesan = 'Tersimpan: ' + m.nama + ' ' + rp(j) + '.' +
      (lebih > 0 ? ' Ada lebihan ' + rp(lebih) + ': otomatis menutup ' + SATUAN() + ' berikutnya.' : '');
    var op = opMulai('pay', { mid: id, tgl: t, jumlah: j, ts: Date.now() }, 'Catat kas', m.nama + ' ' + rp(j) + ' tgl ' + t);
    if (op.err) { msg.className = 'err'; msg.textContent = op.err; return; }   // konteks gagal disimpan: tidak ada yang ditulis, isian dibiarkan
    msg.className = 'sm';
    msg.textContent = 'Menyimpan…';
    $('#pj').value = '';
    $('#pm').value = '';
    opKirim(op.e).then(function (ok) {
      msg.className = ok ? 'ok' : 'err';
      msg.textContent = ok ? pesan : GAGAL_OP;
    });
  }

  function tambahLain(e) {
    e.preventDefault();
    var k = $('#lk').value.trim().replace(/\s+/g, ' '), j = num($('#lj').value), t = $('#lt').value;
    var msg = $('#lmsg');
    if (!k || !j || !t) { msg.className = 'err'; msg.textContent = 'Lengkapi asal uang, tanggal, dan jumlah.'; return; }

    var kunci = 'l|' + k.toLowerCase() + '|' + t + '|' + j;
    if (dup !== kunci && X.some(function (x) { return x.kind === 'masuk' && String(x.ket).toLowerCase() === k.toLowerCase() && x.tgl === t && x.jumlah === j; })) {
      dup = kunci;
      msg.className = 'err';
      msg.textContent = 'Sudah ada pemasukan yang sama (' + k + ' ' + rp(j) + ' tgl ' + t + '). Ketuk Simpan lagi bila memang benar dua kali.';
      return;
    }
    dup = '';
    var op = opMulai('exp', { tgl: t, ket: k, jumlah: j, kind: 'masuk', ts: Date.now() }, 'Catat pemasukan lain', k + ' ' + rp(j) + ' tgl ' + t);
    if (op.err) { msg.className = 'err'; msg.textContent = op.err; return; }
    msg.className = 'sm';
    msg.textContent = 'Menyimpan…';
    $('#lk').value = $('#lj').value = '';
    opKirim(op.e).then(function (ok) {
      msg.className = ok ? 'ok' : 'err';
      msg.textContent = ok ? 'Tersimpan di kas umum.' : GAGAL_OP;
    });
  }

  function tambahPengeluaran(e) {
    e.preventDefault();
    var k = $('#xk').value.trim(), j = num($('#xj').value), t = $('#xt').value;
    var msg = $('#xmsg');

    if (!k || !j || !t) { msg.className = 'err'; msg.textContent = 'Lengkapi keterangan, tanggal, dan jumlah.'; return; }

    var kunci = 'x|' + k.toLowerCase() + '|' + t + '|' + j;
    if (dup !== kunci && X.some(function (x) { return x.kind !== 'kembali' && x.kind !== 'masuk' && String(x.ket).toLowerCase() === k.toLowerCase() && x.tgl === t && x.jumlah === j; })) {
      dup = kunci;
      msg.className = 'err';
      msg.textContent = 'Sudah ada pengeluaran yang sama (' + k + ' ' + rp(j) + ' tgl ' + t + '). Ketuk Simpan lagi bila memang benar dua kali.';
      return;
    }
    dup = '';

    var op = opMulai('exp', { tgl: t, ket: k, jumlah: j, kind: 'keluar', ts: Date.now() }, 'Catat pengeluaran', k + ' ' + rp(j) + ' tgl ' + t);
    if (op.err) { msg.className = 'err'; msg.textContent = op.err; return; }
    msg.className = 'sm';
    msg.textContent = 'Menyimpan…';
    $('#xk').value = $('#xj').value = '';
    opKirim(op.e).then(function (ok) {
      msg.className = ok ? 'ok' : 'err';
      msg.textContent = ok ? 'Tersimpan.' : GAGAL_OP;
    });
  }

  /* =========================================================
   * BAGIAN 11 · TAB LAPORAN
   * Tanggung jawab: laporan kas (fLaporan): arus kas, riwayat, filter, ekspor/cetak lewat fungsi di BAGIAN 4.
   * Sejak Tahap E1b fLaporan hanya adaptor: HTML-nya dibuat oleh laporan.js (KaskitaLaporan.html, fungsi murni) dari snapshot baca-saja; state dan penulisan tetap di sini.
   * ========================================================= */
  /**
   * Tinggi kotak rekap = jumlah tinggi asli periode yang sedang tampil (periode "akan datang" lebih pendek, tanpa ruang kosong).
   * Awalnya hanya periode berjalan dan yang akan datang (paling banyak REKAP_MAKS); digulir ke periode lama kotaknya
   * bertambah sampai REKAP_MAKS periode, sesudah itu digulir di dalam kotak. Posisi dihitung dalam satuan periode (2.5 = tengah periode ke-3).
   * lama = posisi sebelum digambar ulang (data masuk saat halaman terbuka), supaya tidak melompat.
   */
  var REKAP_MAKS = 3, rekapPosisi = null;   // posisi bertahan selama tab Laporan terbuka; dikosongkan show()
  var rekapHuruf = false;
  /** Huruf web bisa selesai dimuat setelah baris diukur. Tinggi baris dikunci, jadi ResizeObserver tidak melihatnya: ukur ulang di posisi yang sama. */
  function ukurUlangRekap() {
    var el = $('#rep .rk-gulir'), r = el && el._rk;
    if (r && el.clientWidth) aturRekap(el, { n: r.n, geser: r.periode(el.scrollTop) - r.idx });
  }
  function aturRekap(el, lama) {
    if (!el) return;
    if (!rekapHuruf && document.fonts && document.fonts.addEventListener) { rekapHuruf = true; document.fonts.addEventListener('loadingdone', ukurUlangRekap); }
    el.onscroll = null; el.style.height = ''; el._rk = null;
    if (el._ro) el._ro.disconnect();
    var tabel = el.querySelector('table.rekap'), kini = tabel && tabel.querySelector('tr.kini');
    if (!kini) return;
    var semua = Array.prototype.slice.call(tabel.querySelectorAll('tr:not(.kepala)')), idx = semua.indexOf(kini), jumlah = semua.length;
    // tinggi tiap periode dibulatkan ke piksel utuh: sisa pecahan di ujung gulir akan menelan geseran yang seharusnya menggulir halaman
    semua.forEach(function (r) { r.style.height = ''; });
    var tinggi = semua.map(function (r) { return Math.ceil(r.getBoundingClientRect().height - 0.01); }), atas = [0];
    semua.forEach(function (r, i) { if (tinggi[i]) r.style.height = tinggi[i] + 'px'; });
    tinggi.forEach(function (t) { atas.push(atas[atas.length - 1] + t); });
    if (!atas[jumlah]) return;
    var kepala = tabel.querySelector('tr.kepala').offsetHeight;   // 0 di HP (judul kolom ada di tiap baris)
    var letak = function (p) { var i = Math.min(jumlah - 1, Math.floor(p)); return atas[i] + (p - i) * tinggi[i]; };   // periode -> piksel
    var periode = function (y) { var i = 0; while (i < jumlah - 1 && atas[i + 1] <= y) i++; return i + (y - atas[i]) / tinggi[i]; };   // piksel -> periode
    var awal = Math.min(REKAP_MAKS, jumlah - idx), maks = Math.min(REKAP_MAKS, jumlah);
    var pas = function (p, n) { var s = Math.max(0, Math.min(p, jumlah - n)); el.style.height = (kepala + letak(s + n) - letak(s)) + 'px'; };
    var n = lama ? Math.min(maks, Math.max(awal, lama.n)) : awal;
    var p = lama ? Math.max(0, Math.min(jumlah - 1, idx + lama.geser)) : idx;
    pas(p, n);
    el.scrollTop = letak(p);
    // geser dihitung dari periode berjalan, jadi tetap pas walau ada periode lama baru masuk
    el._rk = rekapPosisi = { n: n, geser: periode(el.scrollTop) - idx, lebar: el.clientWidth, tabel: tabel.offsetHeight, idx: idx, periode: periode };
    el.onscroll = function () {
      var q = periode(Math.max(0, el.scrollTop));
      if (Math.abs(q - idx - el._rk.geser) * tinggi[Math.min(jumlah - 1, Math.floor(q))] < 1) return;
      el._rk.n = Math.max(el._rk.n, Math.min(maks, awal + idx - q));
      el._rk.geser = q - idx;
      pas(q, el._rk.n);
    };
    if (window.ResizeObserver) {   // lebar, ukuran teks, atau huruf berubah: hitung ulang
      el._ro = new ResizeObserver(function () {
        if (el.isConnected && el._rk && el.clientWidth && (el.clientWidth !== el._rk.lebar || tabel.offsetHeight !== el._rk.tabel)) aturRekap(el, el._rk);
      });
      el._ro.observe(el); el._ro.observe(tabel);
    }
  }

  /**
   * Pasang HTML laporan tanpa melepas kotak gulir rekap dari halaman: kalau kotaknya diganti,
   * gulir yang sedang berjalan terputus. Isi tabel yang tidak berubah tidak disentuh sama sekali.
   */
  function pasangLaporan(rep, html) {
    var wadah = document.createElement('div'); wadah.innerHTML = html;
    var baru = wadah.querySelector('.rk-gulir'), el = rep.querySelector('.rk-gulir'), isi = baru.innerHTML;
    if (!el) {
      rep.innerHTML = html;
      el = rep.querySelector('.rk-gulir'); el._isi = isi;
      aturRekap(el, rekapPosisi);
      return;
    }
    var kartu = el.parentNode, kartuBaru = baru.parentNode;
    while (el.previousSibling) kartu.removeChild(el.previousSibling);
    while (el.nextSibling) kartu.removeChild(el.nextSibling);
    while (kartuBaru.firstChild !== baru) kartu.insertBefore(kartuBaru.firstChild, el);
    while (baru.nextSibling) kartu.appendChild(baru.nextSibling);
    while (kartu.nextSibling) rep.removeChild(kartu.nextSibling);
    while (kartuBaru.nextSibling) rep.appendChild(kartuBaru.nextSibling);
    if (el._isi === isi) return;
    var r = el._rk;   // posisi dibaca langsung: kejadian scroll terakhir bisa belum sampai
    var posisi = r ? { n: r.n, geser: r.periode(el.scrollTop) - r.idx } : rekapPosisi;
    el.innerHTML = el._isi = isi;
    aturRekap(el, posisi);
  }

  function fLaporan() {
    muatPelaku();
    pasangLaporan($('#rep'), LP.html({
      P: P, X: X, D: D, LOG: LOG, lf: lf, skrg: cur(), minggu: MINGGU(), satuan: SATUAN(),
      kunci: kunci, bln: bln, rp: rp, sum: sum, jml: jml, kategori: kategori, barisRiwayat: barisRiwayat
    }));
  }

  /* =========================================================
   * BAGIAN 12 · FITUR ROOM DAN IURAN BERSAMA
   * Tanggung jawab: sakelar fitur room, mode Kas/Iuran, dan seluruh tampilan serta aksi Iuran bersama (beranda, rincian, anggota, catat, laporan).
   * Juga memuat form ubah anggota dan jumlah orang kelompok (blokEdit, formJumlah, simpanJumlah) yang tampil di detail anggota (BAGIAN 8).
   * Sub-bagian: 12.1 sakelar fitur dan kerangka, 12.2 form ubah anggota, 12.3 daftar iuran, 12.4 tenggat, 12.5 Beranda, 12.6 Anggota, 12.7 Catat, 12.8 Laporan.
   * ========================================================= */
  var NAMA_IB = 'Iuran bersama';
  var PENSIL = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 013 3L7 19l-4 1 1-4z"/></svg>';

  /* ----- BAGIAN 12.1 · Sakelar fitur, mode Kas/Iuran, dan kerangka tampilan Iuran bersama ----- */
  /** Fitur yang aktif di room ini (cfg/fitur). Tanpa data: hanya Kas, seperti room lama. */
  function fitur() {
    var f = FITUR || {}, k = f.kas !== false, i = f.iuran === true;
    if (!k && !i) k = true;
    return { kas: k, iuran: i };
  }
  /** Tampilan yang sedang dipakai: otomatis bila satu fitur; bila dua-duanya aktif, pilihan perangkat ini. */
  function mode() {
    var f = fitur();
    if (f.kas && f.iuran) return lsGet('kk-mode-' + KODE) === 'iuran' ? 'iuran' : 'kas';
    return f.iuran ? 'iuran' : 'kas';
  }
  function renderMode() {
    var el = $('#modebar'), f = fitur();
    if (!f.kas || !f.iuran || tab === 'set' || !KODE) { el.hidden = true; el.innerHTML = ''; return; }
    var m = mode();
    el.hidden = false;
    el.innerHTML = [['kas', 'Kas'], ['iuran', NAMA_IB]].map(function (x) {
      return '<button type="button" data-md="' + x[0] + '" aria-pressed="' + (m === x[0]) + '"><span>' + x[1] + '</span>' +
        '<i class="ni-on" aria-hidden="true"><i class="nl" data-l="' + x[1] + '"></i></i></button>';
    }).join('');
    lensKan('seg', el);
  }
  function gambarAnggota() { if (mode() === 'iuran') fAnggotaI(); else fAnggota(); }
  function gambarLaporan() { if (mode() === 'iuran') fLaporanI(); else fLaporan(); }
  function siapIB() { return IBMUAT.iur && IBMUAT.ipay && IBMUAT.iexp; }
  function tglID(s) {
    var d = new Date(s + 'T00:00:00');
    return isNaN(d) ? s : d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
  }

  /* ----- BAGIAN 12.2 · Form ubah anggota dan jumlah orang kelompok (tampil di detail anggota, BAGIAN 8) ----- */
  /** Blok ubah anggota: tersembunyi di balik tombol pensil di pojok kanan bawah rincian. */
  function blokEdit(m, ada, extra) {
    var buka = edBuka === m.id, mn = memEd && memEd.id === m.id ? memEd : { nama: m.nama, nim: m.nim }, h = '';
    if (buka) {
      h += '<div class="row">' +
             '<input id="en" value="' + esc(mn.nama) + '">' +
             (kodeTampil() ? '<input id="ei" value="' + esc(mn.nim) + '" placeholder="' + esc(labelKode()) + '" aria-label="' + esc(labelKode()) + '" maxlength="30"' + (kodeAngka() ? ' inputmode="numeric"' : '') + '>' : '') +
             '<button class="btn sm2" data-a="sv" data-id="' + m.id + '">Simpan</button>' +
           '</div><p id="emsg" class="err"></p>' +
           '<div class="row">' +
             (isPengelola(m) ? '' : '<button class="btn ghost sm2" data-a="tg" data-id="' + m.id + '">' +
               (m.aktif === false ? 'Aktifkan lagi' : 'Nonaktifkan') + '</button>') +
             (ada || isPengelola(m)
               ? ''
               : '<button class="btn ghost sm2 del" data-a="dm" data-id="' + m.id + '">' +
                   (armed === 'dm' + m.id ? 'Yakin hapus?' : 'Hapus anggota') + '</button>') +
           '</div>' + (KELOMPOK() && !isPengelola(m) ? formJumlah(m, mn) : '') + (isPengelola(m) ? '<p class="sm">Host (Pengelola) mengelola room dan tidak ditagih iuran.</p>' : '') + (extra || '');
    }
    return h + '<div class="pen"><button type="button" class="btn ghost sm2" data-a="pen" data-id="' + m.id + '" aria-pressed="' + buka +
      '" aria-label="Ubah anggota" title="Ubah anggota">' + PENSIL + '</button></div>';
  }

  function formJumlah(m, mn) {
    var depan = nextKey(cur()); if (m.mulai && m.mulai > depan) depan = m.mulai;
    return '<div class="row"><label class="sm">Jumlah orang<input id="ej" inputmode="numeric" maxlength="5" value="' + esc(mn.jml != null ? mn.jml : String(jumlahPada(m, depan))) + '"></label>' +
      '<label class="sm">Berlaku mulai<input id="eb" type="' + (MINGGU() ? 'date' : 'month') + '" value="' + esc(mn.dari || depan) + '"></label>' +
      '<button class="btn sm2" type="button" data-a="sj" data-id="' + m.id + '">Simpan jumlah</button></div><p id="jmsg" class="err"></p>';
  }
  var sjTunda = '';   // koreksi periode berjalan/lampau: ketukan kedua pada isian yang sama melanjutkan
  function simpanJumlah(id) {
    var m = M.filter(function (x) { return x.id === id; })[0], msg = $('#jmsg');
    if (!m || isPengelola(m)) return;
    var n = bacaJumlah($('#ej').value), d = kunci($('#eb').value);
    if (!n || !d) { msg.textContent = 'Isi jumlah orang (minimal 1) dan periode berlakunya.'; return; }
    if (m.mulai && d < m.mulai) d = m.mulai;
    var lama = (m.jumlah || []).length ? m.jumlah : [{ dari: m.mulai, n: 1 }];
    var baru = lama.filter(function (x) { return x.dari !== d; }).concat([{ dari: d, n: n }])
      .sort(function (a, c) { return a.dari < c.dari ? -1 : 1; });
    var kk = id + '|' + d + '|' + n;
    if (d <= cur() && sjTunda !== kk) {
      var h0 = hitung(m), h1 = hitung(Object.assign({}, m, { jumlah: baru }));
      if (h0.tagih !== h1.tagih) {
        sjTunda = kk;
        msg.textContent = 'Ini mengubah tagihan periode yang sudah berjalan: total ' + rp(h0.tagih) + ' menjadi ' + rp(h1.tagih) + '. Status lunas, uang di muka, dan rekap periode sebelumnya ikut dihitung ulang. Uang tercatat dan saldo tidak berubah. Ketuk Simpan jumlah sekali lagi untuk melanjutkan.';
        return;
      }
    }
    sjTunda = ''; memEd = null; edBuka = '';
    simpan(function (b) { b.update(db.doc('members/' + id), { jumlah: baru }); },
      'Ubah jumlah anggota', m.nama + ' ' + n + ' orang mulai ' + bln(d));
  }

  /* ----- BAGIAN 12.3 · Daftar iuran, urutan, dan tampilan Iuran bersama ----- */
  /** Hitungan satu iuran: peserta = anggota aktif (plus yang sudah membayar), terkumpul, lunas. */
  function ringI(i) {
    var pay = IP.filter(function (x) { return x.iid === i.id; }), byM = {}, ids = {};
    pay.forEach(function (p) { byM[p.mid] = (byM[p.mid] || 0) + p.jumlah; ids[p.mid] = 1; });
    M.forEach(function (m) { if (isAktif(m)) ids[m.id] = 1; });
    var rows = Object.keys(ids).map(function (id) {
      var m = M.find(function (x) { return x.id === id; });
      if (!m) return null;
      var c = byM[id] || 0;
      return { m: m, c: c, st: i.per > 0 ? (c >= i.per ? 'lunas' : (c > 0 ? 'kurang' : 'belum')) : (c > 0 ? 'lunas' : 'belum') };
    }).filter(Boolean).sort(function (a, b) { return byNama(a.m, b.m); });
    var keluar = sum(IX.filter(function (x) { return x.iid === i.id; }), jml), kumpul = sum(pay, jml);
    return {
      rows: rows, pay: pay, n: rows.length,
      keluar: keluar, sisa: kumpul - keluar,
      terkumpul: kumpul,
      target: i.per > 0 ? i.per * rows.length : 0,
      lunas: rows.filter(function (r) { return r.st === 'lunas'; }).length
    };
  }
  function iurUrut() { return IUR.slice().sort(function (a, b) { return (b.ts || 0) - (a.ts || 0); }); }
  function bantuDev() {
    return !isDev ? '' : (!canEdit
      ? '<div class="alert">Mode bantuan: hanya lihat. <button class="btn sm2" type="button" data-a="dve">Aktifkan edit</button></div>'
      : (devEdit ? '<div class="alert red">Mode edit Dev aktif. Semua perubahan tercatat [Dev]. <button class="btn ghost sm2" type="button" data-a="dve">Kembali ke lihat saja</button></div>' : ''));
  }

  /** Kerangka tab untuk tampilan Iuran bersama. */
  function showI() {
    var v = $('#view');
    if (!siapIB()) { v.innerHTML = '<p class="sm">Memuat…</p>'; return; }
    if (tab === 'home') v.innerHTML = '<div id="sum" class="wrap"></div>';
    if (tab === 'anggota') {
      v.innerHTML =
        '<div class="wrap"><div class="card">' +
          '<div class="row"><input id="q" placeholder="' + phCari() + '" value="' + esc(q) + '">' +
          '<select id="so" aria-label="Urutkan"><option value="nama">Urut nama</option>' + opsiUrutKode() + '</select></div>' +
          '<p class="sm" id="cnt"></p><div id="list"></div></div>' +
          (canEdit ? '<button class="btn ghost" data-a="kel">Tambah atau impor anggota</button>' : '') + '</div>';
      $('#so').value = urutDipakai() === 'nim' ? 'nim' : 'nama';
      $('#q').oninput = function () { q = this.value; fAnggotaI(); };
      $('#so').onchange = function () { sortBy = this.value; try { localStorage.setItem('kk-urut', sortBy); } catch (e) {} fAnggotaI(); };
    }
    if (tab === 'catat') {
      v.innerHTML =
        '<div class="wrap">' +
          '<form id="fq" class="card"><h2>Catat pembayaran</h2>' +
            '<select id="qi" required aria-label="Pilih iuran"></select>' +
            '<select id="qm" required aria-label="Pilih anggota"></select>' +
            '<div class="row"><input id="qt" type="date" required><input id="qj" inputmode="numeric" placeholder="Jumlah (Rp)" required></div>' +
            '<button class="btn">Simpan pembayaran</button><p id="qmsg" class="sm"></p></form>' +
          '<form id="fz" class="card"><h2>Catat pengeluaran iuran</h2>' +
            '<select id="zi" required aria-label="Pilih iuran"></select>' +
            '<input id="zk" placeholder="Keperluan, misalnya cetak toga" maxlength="200" required>' +
            '<div class="row"><input id="zt" type="date" required><input id="zj" inputmode="numeric" placeholder="Jumlah (Rp)" required></div>' +
            '<button class="btn">Simpan pengeluaran</button><p id="zmsg" class="sm"></p></form>' +
          '<div class="opbox" data-k="ib"></div>' +
          '<div class="card"><h2>Pembayaran terakhir</h2><div id="hist"></div></div>' +
        '</div>';
      opSegar();
      $('#qt').value = $('#zt').value = today();
      maskRupiah($('#qj')); maskRupiah($('#zj'));
      $('#fq').onsubmit = catatIB;
      $('#fz').onsubmit = catatKeluarIB;
    }
    if (tab === 'laporan') v.innerHTML = '<div id="rep" class="wrap"></div>';
    fillI();
  }

  function fillI() {
    if (!siap() || !siapIB()) return;
    var perlu = { home: '#sum', anggota: '#list', catat: '#fz', laporan: '#rep' }[tab];
    if (!$(perlu)) { showI(); return; }
    derive();
    renderHero();
    keepEd();
    ({ home: fHomeI, anggota: fAnggotaI, catat: fCatatI, laporan: fLaporanI })[tab]();
  }

  /* ---- BAGIAN 12.4 · Peringatan tenggat (soft deadline: iuran TIDAK ditutup otomatis; bendahara tetap bisa mencatat sampai menekan Tutup iuran) ---- */
  function hariTenggat(i) {
    return Math.round((new Date(i.tenggat + 'T00:00:00') - new Date(today() + 'T00:00:00')) / 864e5);
  }
  function waktuTenggat(d) { return d > 0 ? d + ' hari lagi' : (d === 0 ? 'hari ini' : 'lewat tenggat ' + (-d) + ' hari'); }
  /** Iuran berjalan bernominal tetap yang tenggatnya H-7 sampai lewat dan masih ada peserta belum lunas; selain itu null. */
  function mendesakI(i) {
    if (i.tutup || !(i.per > 0) || !i.tenggat) return null;
    var d = hariTenggat(i);
    if (isNaN(d) || d > 7) return null;
    var r = ringI(i), belum = r.n - r.lunas;
    if (belum <= 0) return null;
    return { i: i, d: d, belum: belum, kurang: sum(r.rows, function (x) { return Math.max(0, i.per - x.c); }) };
  }
  function bannerTenggatDetail(i) {
    var x = mendesakI(i);
    if (!x) return '';
    return '<div class="alert red" role="button" tabindex="0" data-ibal="peserta">' + x.belum + ' peserta belum lunas &middot; kurang ' + rp(x.kurang) +
      ' &middot; ' + (x.d > 0 ? 'tenggat ' + x.d + ' hari lagi' : (x.d === 0 ? 'tenggat hari ini' : 'lewat tenggat ' + (-x.d) + ' hari')) + '.</div>';
  }

  /* ---- BAGIAN 12.5 · Beranda ---- */
  function kartuIB(i) {
    var r = ringI(i), pct = r.target ? Math.min(100, Math.round(r.terkumpul / r.target * 100)) : 0;
    var u = mendesakI(i);   /* mendesak: berjalan, ada peserta belum lunas, tenggat H-7 sampai lewat */
    return '<button type="button" class="card ibk' + (u ? ' urg' : '') + '" data-a="ibo" data-id="' + i.id + '">' +
      '<span class="ibt"><b>' + esc(i.nama) + '</b>' +
        (i.tutup ? '<span class="chip off">ditutup</span>' : '') + '</span>' +
      '<span class="sm">' + (i.per > 0
        ? rp(r.terkumpul) + ' dari ' + rp(r.target) + ' &middot; ' + r.lunas + ' dari ' + r.n + ' lunas (' + rp(i.per) + ' per anggota)'
        : rp(r.terkumpul) + ' terkumpul &middot; ' + r.lunas + ' dari ' + r.n + ' sudah bayar (nominal bebas)') + '</span>' +
      (i.per > 0 ? '<span class="track">' + isiBar(r.terkumpul, r.target) + '</span>' : '') +
      (r.keluar > 0 || i.tutup ? '<span class="sm">Keluar ' + rp(r.keluar) + ' &middot; sisa <b>' + rp(r.sisa) + '</b></span>' : '') +
      (i.tenggat ? '<span class="sm' + (u ? ' tg' : '') + '">Tenggat ' + esc(tglID(i.tenggat)) +
        (u ? ' &middot; ' + (u.d > 0 ? u.d + ' hari lagi' : (u.d === 0 ? 'hari ini' : 'Lewat tenggat ' + (-u.d) + ' hari')) : '') + '</span>' : '') +
    '</button>';
  }

  function fHomeI() {
    if (iSel && IUR.some(function (x) { return x.id === iSel; })) { fRincianI(); return; }
    iSel = '';
    var buka = iurUrut().filter(function (i) { return !i.tutup; }), tutup = iurUrut().filter(function (i) { return i.tutup; });
    $('#sum').innerHTML = bantuDev() +
      '<div class="card"><span class="lab">Terkumpul di ' + NAMA_IB.toLowerCase() + '</span>' +
        '<span class="big mono">' + rp(sum(IP, jml)) + '</span>' +
        '<p class="sm">' + buka.length + ' iuran berjalan' + (tutup.length ? ' &middot; ' + tutup.length + ' ditutup' : '') +
          (IX.length ? ' &middot; keluar ' + rp(sum(IX, jml)) + ' &middot; sisa <b>' + rp(sum(IP, jml) - sum(IX, jml)) + '</b>' : '') + '</p></div>' +
      (canEdit ? formTambahIuran() : '') +
      (buka.map(kartuIB).join('') ||
        '<div class="card"><p class="sm">Belum ada iuran berjalan.' + (canEdit ? ' Ketuk Tambah iuran di atas untuk membuat.' : '') + '</p></div>') +
      (tutup.length ? '<h2 style="margin-top:6px">Iuran ditutup</h2>' + tutup.map(kartuIB).join('') : '') +
      kartuBayar();
    if (canEdit && ibBuat && $('#fr2')) {
      $('#inm').value = ibF.n; $('#ipr2').value = ibF.p; $('#itg').value = ibF.t;
      maskRupiah($('#ipr2'));
      $('#fr2').oninput = function () { ibF = { n: $('#inm').value, p: $('#ipr2').value, t: $('#itg').value }; };
      $('#fr2').onsubmit = buatIB;
    }
  }
  /** Beranda Iuran bersama (pengurus): tombol plus sederhana; setelah diketuk baru muncul form lengkap. */
  function formTambahIuran() {
    if (!ibBuat) return menuSet([['tambah', 'Tambah iuran', 'Buat iuran bersama baru']]).replace('data-go="tambah"', 'data-a="ibn"');
    return '<form id="fr2" class="card"><h2>Tambah iuran</h2>' +
      '<input id="inm" placeholder="Nama iuran, misalnya Wisuda" maxlength="60" required>' +
      '<div class="row"><input id="ipr2" inputmode="numeric" placeholder="Nominal per anggota (kosong = bebas)"><input id="itg" type="date" aria-label="Tenggat"></div>' +
      '<p class="sm">Nominal kosong berarti bebas: anggota membayar berapa pun. Tenggat boleh dikosongkan.</p>' +
      '<button class="btn">Buat iuran</button> <button class="btn ghost" type="button" data-a="ibb">Batal</button><p id="imsg2" class="sm"></p></form>';
  }

  function fRincianI() {
    var i = IUR.filter(function (x) { return x.id === iSel; })[0], r = ringI(i), bisaUbah = canEdit && !i.tutup;
    var pct = r.target ? Math.min(100, Math.round(r.terkumpul / r.target * 100)) : 0, urutSt = { belum: 0, kurang: 1, lunas: 2 };
    var peserta = r.rows.slice().sort(function (a, b) { return urutSt[a.st] - urutSt[b.st] || byNama(a.m, b.m); }).map(function (x) {
      return '<div class="pv"><span><b>' + esc(x.m.nama) + '</b>' + (kodeTampil() && x.m.nim ? ' <small class="sm">' + esc(x.m.nim) + '</small>' : '') + '</span>' +
        '<span class="chip ' + x.st + '">' + kap(i.per > 0 ? x.st : (x.st === 'lunas' ? 'sudah bayar' : 'belum')) + '</span>' +
        '<span class="mono" style="text-align:right">' + rp(x.c) + (i.per > 0 && x.c < i.per ? '<br><small class="sm">kurang ' + rp(i.per - x.c) + '</small>' : '') + '</span></div>';
    }).join('');
    var bayar = r.pay.slice().sort(terbaru).slice(0, 30).map(function (p) {
      var m = M.filter(function (z) { return z.id === p.mid; })[0] || { nama: '?' };
      return '<div class="pv hv"><span>' + esc(p.tgl) + '</span><span>' + esc(m.nama) + '</span><span class="mono in">' + rp(p.jumlah) + '</span>' +
        (bisaUbah ? '<span class="acts"><button class="btn ghost sm2 del" data-a="ibp" data-id="' + p.id + '">' + (armed === 'ibp' + p.id ? 'Yakin?' : 'Hapus') + '</button></span>' : '') + '</div>';
    }).join('');
    var keluarList = IX.filter(function (x) { return x.iid === i.id; }).sort(terbaru).map(function (x) {
      return '<div class="pv hv"><span>' + esc(x.tgl) + '</span><span>' + esc(x.ket) + '</span><span class="mono out">' + rp(x.jumlah) + '</span>' +
        (bisaUbah ? '<span class="acts"><button class="btn ghost sm2 del" data-a="ibx" data-id="' + x.id + '">' + (armed === 'ibx' + x.id ? 'Yakin?' : 'Hapus') + '</button></span>' : '') + '</div>';
    }).join('');
    $('#sum').innerHTML = bantuDev() +
      '<button class="lnk" type="button" data-a="ibk" style="align-self:flex-start">&larr; Semua iuran</button>' +
      '<div class="card ibmain"><div class="ibhd"><h2>' + esc(i.nama) + (i.tutup ? ' <span class="chip off">ditutup</span>' : '') + '</h2>' +
        (canEdit
          ? '<div class="kwrap"><button type="button" class="kebab" data-a="ibm" aria-haspopup="menu" aria-expanded="' + ibMenu + '" aria-label="Menu iuran">' +
              '<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true"><circle cx="12" cy="5" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="12" cy="19" r="2"/></svg></button>' +
              '<div class="kmenu" role="menu"' + (ibMenu ? '' : ' hidden') + '>' +
                '<button type="button" role="menuitem" data-a="ibt" data-id="' + i.id + '">' + (i.tutup ? 'Buka kembali' : 'Tutup iuran') + '</button>' +
                (isHost ? '<button type="button" role="menuitem" class="del" data-a="ibh" data-id="' + i.id + '">' + (armed === 'ibh' + i.id ? 'Yakin hapus?' : 'Hapus iuran') + '</button>' : '') +
              '</div></div>'
          : '') + '</div>' +
        '<span class="lab">Terkumpul</span><span class="big mono">' + rp(r.terkumpul) + '</span>' +
        '<p class="sm">' + (i.per > 0
          ? 'dari target ' + rp(r.target) + ' (' + rp(i.per) + ' &times; ' + r.n + ' anggota) &middot; ' + r.lunas + ' lunas'
          : r.lunas + ' dari ' + r.n + ' anggota sudah bayar &middot; nominal bebas') +
          (i.tenggat ? ' &middot; tenggat ' + esc(tglID(i.tenggat)) : '') + '</p>' +
        (i.per > 0 ? '<div class="track">' + isiBar(r.terkumpul, r.target) + '</div>' : '') +
        '<div class="grid">' +
          '<div><span class="lab out">Keluar</span><div class="mono">' + rp(r.keluar) + '</div></div>' +
          '<div><span class="lab in">Sisa</span><div class="mono ' + (r.sisa < 0 ? 'out' : '') + '">' + rp(r.sisa) + '</div></div>' +
        '</div>' +
        (i.tutup ? '<p class="sm">Iuran ditutup: pembayaran dan pengeluaran dikunci. Buka kembali bila perlu mengubah.</p>' : '') +
        (canEdit && !i.tutup ? '<button class="btn" type="button" data-a="ibc">Catat pembayaran</button>' : '') +
      '</div>' +
      bannerTenggatDetail(i) +
      '<div class="card"><h2>Rekap</h2><p class="sm">Bagikan atau simpan ringkasan iuran ini.</p>' +
        '<div class="row"><button class="btn ghost" type="button" data-a="ibr" data-id="' + i.id + '">Salin ringkasan</button>' +
        '<button class="btn ghost" type="button" data-a="ibu" data-id="' + i.id + '">Unduh rekap (CSV)</button></div></div>' +
      '<div class="card" id="ibpes"><h2>Peserta</h2>' + (peserta || '<p class="sm ks">Belum ada anggota.</p>') + '</div>' +
      '<div class="card"><h2>Pembayaran</h2>' + (bayar || '<p class="sm">Belum ada pembayaran.</p>') + '</div>' +
      '<div class="card"><h2>Pengeluaran</h2>' + (keluarList || '<p class="sm">Belum ada pengeluaran.' + (canEdit && !i.tutup ? ' Catat di tab Catat.' : '') + '</p>') + '</div>';
  }

  /* ---- BAGIAN 12.6 · Anggota ---- */
  function statusAnggotaI(m) {
    var buka = IUR.filter(function (i) { return !i.tutup; }), lunas = 0;
    buka.forEach(function (i) {
      var c = sum(IP.filter(function (x) { return x.iid === i.id && x.mid === m.id; }), jml);
      if (i.per > 0 ? c >= i.per : c > 0) lunas++;
    });
    return { n: buka.length, lunas: lunas };
  }
  function fAnggotaI() {
    var f = q.toLowerCase();
    var L = M.filter(function (m) {
      return cocokCari(m, f);
    }).sort(function (a, b) {
      if (urutDipakai() === 'nim') return String(a.nim || '').localeCompare(String(b.nim || ''), 'id', { numeric: true }) || byNama(a, b);
      return byNama(a, b);
    });
    $('#cnt').textContent = L.length === M.length ? M.length + ' anggota' : L.length + ' dari ' + M.length + ' anggota';
    $('#list').innerHTML = L.map(function (m) {
      var s = statusAnggotaI(m);
      var chip = m.aktif === false ? '<span class="chip off">Nonaktif</span>'
        : (s.n ? '<span class="chip ' + (s.lunas === s.n ? 'lunas' : (s.lunas ? 'kurang' : 'belum')) + '">' + s.lunas + '/' + s.n + ' lunas</span>'
               : '<span class="chip off">Belum ada iuran</span>');
      var row = '<div class="m" data-s="' + m.id + '"><div><b>' + esc(m.nama) + '</b>' + subKode(m) + '</div>' +
        '<div style="text-align:right">' + chip + '</div></div>';
      return sel === m.id ? row + detailI(m) : row;
    }).join('') || '<p class="sm ks">' + (M.length ? 'Tidak ada yang cocok.' : 'Belum ada anggota.' + (canEdit ? ' Ketuk Tambah atau impor anggota di bawah.' : '')) + '</p>';
  }
  function detailI(m) {
    var tabel = IUR.length
      ? '<table><tr><th>Iuran</th><th>Tagihan</th><th>Terbayar</th></tr>' + iurUrut().map(function (i) {
          var c = sum(IP.filter(function (x) { return x.iid === i.id && x.mid === m.id; }), jml), oke = i.per > 0 ? c >= i.per : c > 0;
          return '<tr><td>' + esc(i.nama) + (i.tutup ? ' <small class="sm">(ditutup)</small>' : '') + '</td><td class="mono">' + (i.per > 0 ? rp(i.per) : 'bebas') + '</td>' +
                 '<td class="mono ' + (oke ? 'in' : 'out') + '">' + rp(c) + '</td></tr>';
        }).join('') + '</table>'
      : '<p class="sm">Belum ada iuran.</p>';
    var h = '<div class="det">' + tabel;
    if (canEdit) h += blokEdit(m, P.some(function (p) { return p.mid === m.id; }) || IP.some(function (p) { return p.mid === m.id; }));
    return h + '</div>';
  }

  /* ---- BAGIAN 12.7 · Catat ---- */
  function fCatatI() {
    var si = $('#qi'), sm = $('#qm'), vi = si.value || qPre, vm = sm.value;
    qPre = '';
    var terbuka = iurUrut().filter(function (i) { return !i.tutup; });
    si.innerHTML = '<option value="">Pilih iuran</option>' + terbuka.map(function (i) {
      return '<option value="' + i.id + '" data-lbl="' + esc(i.nama) + '" data-sub="' + (i.per > 0 ? rp(i.per) + ' per anggota' : 'nominal bebas') + '">' + esc(i.nama) + '</option>';
    }).join('');
    si.value = vi;
    if (si.value !== vi) si.value = '';
    var aktif = M.filter(isAktif).sort(byNama);
    sm.innerHTML = '<option value="">Pilih anggota</option>' + aktif.map(function (m) {
      return '<option value="' + m.id + '" data-lbl="' + esc(m.nama) + '"' + atrKode(m) + '>' + esc(m.nama) + teksKode(m) + '</option>';
    }).join('');
    sm.value = vm;
    si.onchange = sm.onchange = isiSisaIB;

    var sz = $('#zi'), vz = sz.value;
    sz.innerHTML = '<option value="">Pilih iuran</option>' + terbuka.map(function (i) {
      return '<option value="' + i.id + '" data-lbl="' + esc(i.nama) + '" data-sub="sisa ' + rp(ringI(i).sisa) + '">' + esc(i.nama) + '</option>';
    }).join('');
    sz.value = vz;
    if (sz.value !== vz) sz.value = '';

    var nama = function (id) { return (IUR.filter(function (z) { return z.id === id; })[0] || { nama: '?' }); };
    var semuaH = IP.map(function (p) {
      var m = M.filter(function (z) { return z.id === p.mid; })[0] || { nama: '?' }, i = nama(p.iid);
      return { id: p.id, tgl: p.tgl, ts: p.ts, t: 'in', ket: m.nama + ' · ' + i.nama, j: p.jumlah, a: 'ibp', kunci: !!i.tutup };
    }).concat(IX.map(function (x) {
      var i = nama(x.iid);
      return { id: x.id, tgl: x.tgl, ts: x.ts, t: 'out', ket: i.nama + ': ' + x.ket, j: x.jumlah, a: 'ibx', kunci: !!i.tutup };
    })).sort(terbaru), H = semuaH.slice(0, histN);
    $('#hist').innerHTML = (H.map(function (h) {
      return '<div class="pv hv"><span>' + esc(h.tgl) + '</span><span>' + esc(h.ket) + '</span>' +
        '<span class="mono ' + h.t + '">' + (h.t === 'in' ? '+' : '-') + rp(h.j) + '</span>' +
        (h.kunci ? '<span class="sm">terkunci</span>'
                 : '<span class="acts"><button class="btn ghost sm2 del" data-a="' + h.a + '" data-id="' + h.id + '">' + (armed === h.a + h.id ? 'Yakin?' : 'Hapus') + '</button></span>') + '</div>';
    }).join('') || '<p class="sm ks">Belum ada catatan.</p>') +
      (semuaH.length > histN ? '<button class="btn ghost" type="button" data-a="more" style="margin-top:8px">Tampilkan lebih banyak</button>' : '');
  }
  /** Isi otomatis jumlah dengan sisa yang belum dibayar (bila iuran bernominal tetap). */
  function isiSisaIB() {
    var i = IUR.filter(function (x) { return x.id === $('#qi').value; })[0], m = $('#qm').value;
    if (!i || !m || !(i.per > 0)) return;
    var c = sum(IP.filter(function (x) { return x.iid === i.id && x.mid === m; }), jml);
    $('#qj').value = c < i.per ? Number(i.per - c).toLocaleString('id-ID') : '';
  }

  function buatIB(e) {
    e.preventDefault();
    var nama = $('#inm').value.trim().replace(/\s+/g, ' '), per = num($('#ipr2').value), tg = $('#itg').value, msg = $('#imsg2');
    if (!nama) { msg.className = 'err'; msg.textContent = 'Isi nama iuran.'; return; }
    if (IUR.some(function (i) { return i.nama.toLowerCase() === nama.toLowerCase(); })) { msg.className = 'err'; msg.textContent = 'Sudah ada iuran dengan nama itu.'; return; }
    var d = { nama: nama, per: per, tutup: false, ts: Date.now() };
    if (tg) d.tenggat = tg;
    msg.className = 'sm'; msg.textContent = 'Menyimpan…';
    ibBuat = false; ibF = { n: '', p: '', t: '' };
    simpan(function (b) { b.set(db.collection('iur').doc(), d); }, 'Buat iuran',
      nama + (per > 0 ? ' ' + rp(per) + ' per anggota' : ' (nominal bebas)') + (tg ? ', tenggat ' + tg : '')).then(function (ok) {
      if (!ok) { ibBuat = true; ibF = { n: nama, p: per ? String(per) : '', t: tg || '' }; }
      else note('Iuran ' + nama + ' dibuat.');
      fill();
    });
  }

  function catatIB(e) {
    e.preventDefault();
    var iid = $('#qi').value, mid = $('#qm').value, j = num($('#qj').value), t = $('#qt').value, msg = $('#qmsg');
    var i = IUR.filter(function (x) { return x.id === iid; })[0], m = M.filter(function (x) { return x.id === mid; })[0];
    if (!i || !m || !j || !t) { msg.className = 'err'; msg.textContent = 'Lengkapi iuran, anggota, tanggal, dan jumlah.'; return; }
    var tolakIb = alasanTolakCatat(mid); if (tolakIb) { msg.className = 'err'; msg.textContent = tolakIb; return; }
    var k = 'q|' + iid + '|' + mid + '|' + t + '|' + j;
    if (dup !== k && IP.some(function (p) { return p.iid === iid && p.mid === mid && p.tgl === t && p.jumlah === j; })) {
      dup = k; msg.className = 'err';
      msg.textContent = 'Sudah ada pembayaran ' + m.nama + ' ' + rp(j) + ' tgl ' + t + ' untuk ' + i.nama + '. Ketuk Simpan lagi bila memang benar dua kali.';
      return;
    }
    dup = '';
    var c = sum(IP.filter(function (x) { return x.iid === iid && x.mid === mid; }), jml);
    var pesan = 'Tersimpan: ' + m.nama + ' ' + rp(j) + ' untuk ' + i.nama + '.' + (i.per > 0 && c + j > i.per ? ' Melebihi nominal ' + rp(i.per) + ' sebesar ' + rp(c + j - i.per) + '.' : '');
    var op = opMulai('ipay', { iid: iid, mid: mid, tgl: t, jumlah: j, ts: Date.now() }, 'Catat bayar iuran', m.nama + ' · ' + i.nama + ' ' + rp(j) + ' tgl ' + t);
    if (op.err) { msg.className = 'err'; msg.textContent = op.err; return; }
    msg.className = 'sm'; msg.textContent = 'Menyimpan…';
    $('#qj').value = ''; $('#qm').value = '';
    opKirim(op.e).then(function (ok) {
      msg.className = ok ? 'ok' : 'err';
      msg.textContent = ok ? pesan : GAGAL_OP;
    });
  }

  function catatKeluarIB(e) {
    e.preventDefault();
    var iid = $('#zi').value, ket = $('#zk').value.trim().replace(/\s+/g, ' '), j = num($('#zj').value), t = $('#zt').value, msg = $('#zmsg');
    var i = IUR.filter(function (x) { return x.id === iid; })[0];
    if (!i || !ket || !j || !t) { msg.className = 'err'; msg.textContent = 'Lengkapi iuran, keperluan, tanggal, dan jumlah.'; return; }
    if (i.tutup) { msg.className = 'err'; msg.textContent = 'Iuran ini sudah ditutup. Buka kembali dulu.'; return; }
    var k = 'z|' + iid + '|' + ket + '|' + t + '|' + j;
    if (dup !== k && IX.some(function (x) { return x.iid === iid && x.ket === ket && x.tgl === t && x.jumlah === j; })) {
      dup = k; msg.className = 'err';
      msg.textContent = 'Sudah ada pengeluaran yang sama untuk ' + i.nama + '. Ketuk Simpan lagi bila memang benar dua kali.';
      return;
    }
    dup = '';
    var r = ringI(i), pesan = 'Tersimpan: ' + ket + ' ' + rp(j) + ' untuk ' + i.nama + '.' + (r.sisa - j < 0 ? ' Perhatian: pengeluaran melebihi uang terkumpul (sisa ' + rp(r.sisa - j) + ').' : '');
    var op = opMulai('iexp', { iid: iid, tgl: t, ket: ket, jumlah: j, ts: Date.now() }, 'Catat keluar iuran', i.nama + ': ' + ket + ' ' + rp(j) + ' tgl ' + t);
    if (op.err) { msg.className = 'err'; msg.textContent = op.err; return; }
    msg.className = 'sm'; msg.textContent = 'Menyimpan…';
    $('#zj').value = ''; $('#zk').value = '';
    opKirim(op.e).then(function (ok) {
      msg.className = ok ? 'ok' : 'err';
      msg.textContent = ok ? pesan : GAGAL_OP;
    });
  }
  function hapusKeluarIB(id) {
    var x = IX.filter(function (z) { return z.id === id; })[0];
    if (!x) return;
    var i = IUR.filter(function (z) { return z.id === x.iid; })[0] || { nama: '?' };
    if (i.tutup) { note('Iuran ' + esc(i.nama) + ' ditutup. Buka kembali dulu untuk mengubah.', 'red'); return; }
    if (!arm('ibx' + id)) return;
    simpan(function (b) { b.delete(db.doc('iexp/' + id)); }, 'Hapus keluar iuran', i.nama + ': ' + x.ket + ' ' + rp(x.jumlah) + ' tgl ' + x.tgl);
  }

  /** Ringkasan teks satu iuran untuk ditempel ke WhatsApp. */
  function teksRingkasIB(i) {
    var r = ringI(i), belum = r.rows.filter(function (x) { return x.st !== 'lunas'; });
    var t = [(RNAMA ? RNAMA + ' · ' : '') + 'Iuran ' + i.nama + (i.tutup ? ' (ditutup)' : ''),
      'Terkumpul: ' + rp(r.terkumpul) + (i.per > 0 ? ' dari ' + rp(r.target) + ' (' + r.lunas + ' dari ' + r.n + ' lunas, ' + rp(i.per) + ' per anggota)' : ' (' + r.lunas + ' dari ' + r.n + ' sudah bayar)'),
      'Pengeluaran: ' + rp(r.keluar), 'Sisa: ' + rp(r.sisa)];
    if (i.tenggat) t.push('Tenggat: ' + tglID(i.tenggat));
    if (belum.length) t.push('', (i.per > 0 ? 'Belum lunas (' : 'Belum bayar (') + belum.length + '):' ,
      belum.map(function (x) { return '- ' + x.m.nama + (i.per > 0 ? ' (kurang ' + rp(i.per - x.c) + ')' : ''); }).join('\n'));
    else t.push('', 'Semua anggota sudah lunas.');
    return t.join('\n');
  }
  function csvQ(v) { return '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"'; }
  function unduhRekapIB(id) {
    var i = IUR.filter(function (x) { return x.id === id; })[0];
    if (!i) return;
    var r = ringI(i), b = [], L = function (a) { b.push(a.map(csvQ).join(',')); };
    L(['Iuran', i.nama]); L(['Room', RNAMA]); L(['Nominal per anggota', i.per > 0 ? i.per : 'Bebas']); L(['Tenggat', i.tenggat || '']);
    L(['Status', i.tutup ? 'Ditutup' : 'Berjalan']); L(['Terkumpul', r.terkumpul]); L(['Target', i.per > 0 ? r.target : '']); L(['Pengeluaran', r.keluar]); L(['Sisa', r.sisa]);
    b.push(''); L(['Nama', 'Status', 'Dibayar', 'Kurang']);
    r.rows.forEach(function (x) { L([x.m.nama].concat([x.st === 'lunas' ? (i.per > 0 ? 'Lunas' : 'Sudah bayar') : (x.st === 'kurang' ? 'Kurang' : 'Belum'), x.c, i.per > 0 ? Math.max(0, i.per - x.c) : ''])); });
    b.push(''); L(['Pengeluaran', 'Tanggal', 'Jumlah']);
    IX.filter(function (x) { return x.iid === id; }).sort(terbaru).forEach(function (x) { L([x.ket, x.tgl, x.jumlah]); });
    b.push(''); L(['Pembayaran', 'Tanggal', 'Jumlah']);
    r.pay.slice().sort(terbaru).forEach(function (p) { var m = M.filter(function (z) { return z.id === p.mid; })[0] || {}; L([m.nama || '?', p.tgl, p.jumlah]); });
    unduh('iuran-' + String(i.nama).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') + '-' + today() + '.csv', b.join('\r\n'), 'text/csv;charset=utf-8');
    note('Rekap ' + esc(i.nama) + ' diunduh (bisa dibuka di Excel).');
  }
  function unduhRekapSemuaIB() {
    var b = [['Iuran', 'Status', 'Nominal per anggota', 'Tenggat', 'Terkumpul', 'Target', 'Pengeluaran', 'Sisa', 'Lunas', 'Peserta'].map(csvQ).join(',')];
    iurUrut().forEach(function (i) {
      var r = ringI(i);
      b.push([i.nama, i.tutup ? 'Ditutup' : 'Berjalan', i.per > 0 ? i.per : 'Bebas', i.tenggat || '', r.terkumpul, i.per > 0 ? r.target : '', r.keluar, r.sisa, r.lunas, r.n].map(csvQ).join(','));
    });
    unduh(namaBerkas('csv').replace('kas-', 'iuran-'), b.join('\r\n'), 'text/csv;charset=utf-8');
    note('Rekap semua iuran diunduh (bisa dibuka di Excel).');
  }

  function hapusBayarIB(id) {
    var pp = IP.filter(function (x) { return x.id === id; })[0], ii = pp && IUR.filter(function (x) { return x.id === pp.iid; })[0];
    if (ii && ii.tutup) { note('Iuran ' + esc(ii.nama) + ' ditutup. Buka kembali dulu untuk mengubah.', 'red'); return; }
    var p = IP.filter(function (x) { return x.id === id; })[0];
    if (!p) return;
    var tolakHb = alasanTolakCatat(p.mid); if (tolakHb) { note(tolakHb, 'red'); return; }
    if (!arm('ibp' + id)) return;
    var m = M.filter(function (x) { return x.id === p.mid; })[0] || {}, i = IUR.filter(function (x) { return x.id === p.iid; })[0] || {};
    simpan(function (b) { b.delete(db.doc('ipay/' + id)); }, 'Hapus bayar iuran', (m.nama || '?') + ' · ' + (i.nama || '?') + ' ' + rp(p.jumlah) + ' tgl ' + p.tgl);
  }
  function tutupMenuIB() {
    ibMenu = false;
    var km = $('.kmenu'); if (km) km.hidden = true;
    var kb = $('.kebab'); if (kb) kb.setAttribute('aria-expanded', 'false');
  }
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && ibMenu) { var kb = $('.kebab'); tutupMenuIB(); if (kb) kb.focus(); }
  });
  function tutupIB(id) {
    var i = IUR.filter(function (x) { return x.id === id; })[0];
    if (!i) return;
    simpan(function (b) { b.update(db.doc('iur/' + id), { tutup: !i.tutup }); }, i.tutup ? 'Buka iuran' : 'Tutup iuran', i.nama);
  }
  function hapusIB(id) {
    if (!arm('ibh' + id)) return;
    var i = IUR.filter(function (x) { return x.id === id; })[0];
    if (!i) return;
    var pay = IP.filter(function (x) { return x.iid === id; }), keluarIni = IX.filter(function (x) { return x.iid === id; });
    if (pay.length + keluarIni.length > 450) { note('Iuran ini punya terlalu banyak pembayaran untuk dihapus sekaligus. Tutup saja, atau hubungi Dev.', 'red'); return; }
    iSel = ''; ibMenu = false;
    simpan(function (b) { b.delete(db.doc('iur/' + id)); pay.forEach(function (p) { b.delete(db.doc('ipay/' + p.id)); }); keluarIni.forEach(function (x) { b.delete(db.doc('iexp/' + x.id)); }); },
      'Hapus iuran', i.nama + ' (' + pay.length + ' pembayaran dan ' + keluarIni.length + ' pengeluaran ikut terhapus)');
  }

  function simpanFitur() {
    var k = $('#fk').checked, i = $('#fi').checked, msg = $('#fmsg');
    if (!k && !i) { msg.className = 'err'; msg.textContent = 'Pilih minimal satu fitur.'; return; }
    msg.className = 'sm'; msg.textContent = 'Menyimpan…';
    simpan(function (b) { b.set(db.doc('cfg/fitur'), { kas: k, iuran: i, ts: Date.now() }); }, 'Atur fitur',
      'Aktif: ' + (k && i ? 'Kas dan ' + NAMA_IB : (i ? NAMA_IB : 'Kas'))).then(function (ok) {
      var el = $('#fmsg');
      if (el) { el.className = ok ? 'ok' : 'err'; el.textContent = ok ? 'Tersimpan.' : 'Gagal menyimpan.'; }
    });
  }

  /* ---- BAGIAN 12.8 · Laporan ---- */
  function fLaporanI() {
    muatPelaku();
    var baris = iurUrut().map(function (i) {
      var r = ringI(i);
      return '<tr><td>' + esc(i.nama) + (i.tutup ? ' <small class="sm">(ditutup)</small>' : '') + '</td><td class="mono in">' + rp(r.terkumpul) + '</td>' +
        '<td class="mono out">' + rp(r.keluar) + '</td><td class="mono">' + rp(r.sisa) + '</td><td class="mono">' + r.lunas + '/' + r.n + '</td></tr>';
    }).join('');
    var KAT = [['', 'Semua'], ['keuangan', 'Keuangan'], ['anggota', 'Anggota'], ['pengurus', 'Pengurus'], ['batal', 'Dibatalkan']];
    var riwayat = LOG.filter(function (l) { return !lf || (l.kat || kategori(l.aksi)) === lf; }).map(barisRiwayat).join('');
    $('#rep').innerHTML =
      '<div class="card"><h2>Rekap ' + NAMA_IB.toLowerCase() + '</h2><div style="overflow-x:auto"><table>' +
        '<tr><th>Iuran</th><th>Terkumpul</th><th>Keluar</th><th>Sisa</th><th>Lunas</th></tr>' +
        (baris || '<tr><td colspan="5" class="sm">Belum ada iuran.</td></tr>') +
        (IUR.length ? '<tr><td><b>Total</b></td><td class="mono in"><b>' + rp(sum(IP, jml)) + '</b></td><td class="mono out"><b>' + rp(sum(IX, jml)) + '</b></td><td class="mono"><b>' + rp(sum(IP, jml) - sum(IX, jml)) + '</b></td><td></td></tr>' : '') +
      '</table></div>' +
      (IUR.length ? '<button class="btn ghost" type="button" data-a="ibua" style="margin-top:8px">Unduh rekap semua iuran (CSV)</button>' : '') +
      '</div>' +
      '<div class="card"><h2>Riwayat perubahan</h2>' +
        '<p class="sm">Jejak 100 perubahan terakhir, termasuk yang dibatalkan.</p>' +
        '<div class="chips">' + KAT.map(function (k) {
          return '<button type="button" data-lf="' + k[0] + '" aria-pressed="' + (lf === k[0]) + '">' + k[1] + '</button>';
        }).join('') + '</div>' +
        (riwayat || '<p class="sm">Tidak ada catatan di kelompok ini.</p>') + '</div>';
  }

  /* =========================================================
   * BAGIAN 13 · PENGATURAN: DAFTAR KE SUB-HALAMAN
   * Tanggung jawab: gaya UI, tema, ukuran huruf, mode hemat performa (preferensi perangkat ini di localStorage), dan transisi antar sub-halaman.
   * Sub-bagian: 13.1 gaya UI, 13.2 mode hemat.
   * Catatan: layar Pengaturan itu sendiri (fSet) ada di BAGIAN 14.
   * ========================================================= */
  var SET_JUDUL = { tautan: 'Penautan akun', akun: 'Akun', room: 'Room', pengurus: 'Pengurus', anggota: 'Kelola anggota', iuran: 'Nominal kas', data: 'Cadangan data', tampilan: 'Tampilan', tentang: 'Tentang', semua: 'Semua room', bayar: 'Metode pembayaran', fitur: 'Fitur room', kelola: 'Kelola room', tambah: 'Tambah room' };
  /* halaman yang dibuka dari folder "Kelola room" (tombol Kembali menuju folder itu) */
  var KELOLA_ISI = ['fitur', 'pengurus', 'tautan', 'bayar', 'anggota', 'iuran', 'data'];
  var TEMA = ['auto', 'light', 'dark', 'sage-light', 'sage-dark', 'hitam', 'biru', 'mawar', 'eukaliptus', 'nordik'];
  var TEMA_BAR = { light: '#F2F4F1', dark: '#0F1613', hitam: '#000000', biru: '#222F4C', mawar: '#F6E7E3', eukaliptus: '#EBF0EC', nordik: '#EDF1F4', 'sage-light': '#F1F6EA', 'sage-dark': '#0F1613' };
  var UKURAN = ['75', '88', '100', '118'];
  var lsGet = function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } };
  var lsSet = function (k, v) { try { localStorage.setItem(k, v); } catch (e) {} };
  var IC = {
    tambah: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 8v8M8 12h8"/></svg>',
    akun: '<svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7"/></svg>',
    anggota: '<svg viewBox="0 0 24 24"><circle cx="9" cy="8" r="3.5"/><path d="M2 20c0-3.5 3-6 7-6s7 2.5 7 6M16 4.5a3.5 3.5 0 010 7M18 14c2.5.6 4 2.6 4 6"/></svg>',
    iuran: '<svg viewBox="0 0 24 24"><path d="M3 7h16a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2z"/><path d="M3 7l12-3v3M16 14h2"/></svg>',
    tampilan: '<svg viewBox="0 0 24 24"><path d="M4 7V5h16v2M12 5v14M9 19h6"/></svg>',
    tentang: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/></svg>',
    room: '<svg viewBox="0 0 24 24"><path d="M3 11l9-7 9 7M5 10v10h14V10M10 20v-6h4v6"/></svg>',
    semua: '<svg viewBox="0 0 24 24"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></svg>',
    bayar: '<svg viewBox="0 0 24 24"><path d="M3 7a2 2 0 012-2h13v4"/><path d="M3 7v11a2 2 0 002 2h14a1 1 0 001-1v-9a1 1 0 00-1-1H5a2 2 0 01-2-2z"/><circle cx="16" cy="14.5" r="1"/></svg>',
    data: '<svg viewBox="0 0 24 24"><path d="M12 3v12M7 10l5 5 5-5M4 20h16"/></svg>',
    tautan: '<svg viewBox="0 0 24 24"><path d="M10 14a4 4 0 005.7 0l3-3a4 4 0 00-5.7-5.7l-1 1M14 10a4 4 0 00-5.7 0l-3 3a4 4 0 005.7 5.7l1-1"/></svg>',
    kelola: '<svg viewBox="0 0 24 24"><path d="M4 7h9M19 7h1M4 17h1M11 17h9"/><circle cx="16" cy="7" r="2.5"/><circle cx="8" cy="17" r="2.5"/></svg>',
    fitur: '<svg viewBox="0 0 24 24"><rect x="3" y="7" width="18" height="10" rx="5"/><circle cx="16" cy="12" r="2.5"/></svg>',
    pengurus: '<svg viewBox="0 0 24 24"><circle cx="8" cy="15" r="4"/><path d="M11 12l9-9M16 7l3 3M14 9l2 2"/></svg>'
  };

  /* ----- BAGIAN 13.1 · Gaya UI: 3 kategori, 16 gaya. Disimpan di perangkat ini (kk-ui), dipasang lewat data-ui pada <html>. ----- */
  var UI_KAT = [
    { id: 'fungsional', t: 'Fungsional & Bersih', d: 'Nyaman untuk baca angka & hemat baterai', items: [
      ['flat-minimalis', 'Flat Minimalis', 'Kartu bersih, garis tipis', 'linear-gradient(90deg,#F2F4F1 55%,#fff 55% 80%,#1F4E79 80%)'],
      ['material-you', 'Material You', 'Tonal hijau, progres bergelombang', 'linear-gradient(90deg,#F1F6EA 55%,#C9E5C1 55% 80%,#2F6B3A 80%)'] ] },
    { id: 'modern', t: 'Modern & Atmosferik', d: 'Efek kaca, cahaya, dan tekstur', items: [
      ['glassmorphism', 'Glassmorphism', 'Kaca abu-biru buram', 'linear-gradient(135deg,#56677A,#2E3844 60%,#6BB3FF)'],
      ['liquid-glass', 'Liquid Glass', 'Bulatan cahaya dan kilau tepi', 'radial-gradient(circle at 20% 30%,#7C5CFF,transparent 55%),radial-gradient(circle at 85% 70%,#00C8FF,transparent 55%),#05070D'],
      ['aurora-gradient', 'Aurora Gelap', 'Gradasi aurora di latar gelap', 'linear-gradient(120deg,#34D399,#6366F1 55%,#EC4899)'],
      ['aurora-terang', 'Aurora Terang', 'Pastel cerah dan lembut', 'linear-gradient(120deg,#C9B8FF,#FFC6E0 55%,#BFF3E0)'],
      ['neumorphism', 'Neumorphism', 'Timbul dan cekung, bayangan lembut', 'linear-gradient(135deg,#fff,#E6EAE8)'],
      ['skeuomorphism', 'Skeuomorphism', 'Seperti buku kas dan struk', 'linear-gradient(90deg,#EADFC6 55%,#FBF6E8 55% 80%,#7A4A1C 80%)'] ] },
    { id: 'eksperimen', t: 'Eksperimental & Artistik', d: 'Tampilan unik, retro, dan nyentrik', items: [
      ['neobrutalism', 'Neobrutalism', 'Garis tebal, bayangan kaku', 'linear-gradient(90deg,#FBF8F1 55%,#FFD93D 55% 80%,#0B0B0B 80%)'],
      ['brutalist', 'Brutalist', 'Kotak tajam, hitam putih', 'linear-gradient(90deg,#fff 55%,#000 55% 80%,#fff 80%)'],
      ['terminal', 'Terminal', 'Layar perintah hijau', 'linear-gradient(90deg,#0A0A0A 55%,#0D120D 55% 80%,#22C55E 80%)'],
      ['pixel-art', 'Pixel Art', 'Retro 8-bit', 'linear-gradient(90deg,#0F0F2D 55%,#1E1E4A 55% 80%,#FFD93D 80%)'],
      ['manga', 'Manga', 'Panel komik, aksen merah', 'linear-gradient(225deg,#E60012 0 30%,transparent 31%),repeating-linear-gradient(135deg,#fff 0 4px,#bbb 4px 5px)'],
      ['y2k-chrome', 'Y2K Chrome', 'Perak metalik, biru elektrik', 'linear-gradient(135deg,#E9EDF3,#fff 40%,#C6CCD8 70%,#2563EB 70%)'],
      ['vaporwave', 'Vaporwave', 'Senja retro, matahari dan grid', 'linear-gradient(135deg,#2B0B4E 40%,#F472B6 40% 70%,#22D3EE 70%)'],
      ['bauhaus', 'Bauhaus', 'Lingkaran, kotak, warna primer', 'linear-gradient(90deg,#D62828 33%,#F2C200 33% 66%,#1346C4 66%)'],
      ['hand-drawn', 'Hand-drawn', 'Garis sketsa tangan', 'linear-gradient(90deg,#FBF7EC 55%,#FFFEFA 55% 80%,#2F5FD0 80%)'] ] }
  ];
  var UI_LIST = [], UI_BEBAS = ['flat-minimalis', 'material-you', 'neumorphism'];
  UI_KAT.forEach(function (k) { k.items.forEach(function (i) { UI_LIST.push(i[0]); }); });
  var UI_BAR = { 'glassmorphism': '#3E4A57', 'liquid-glass': '#05070D', 'aurora-gradient': '#08111F', 'aurora-terang': '#F3F0FF', 'skeuomorphism': '#EADFC6', 'neobrutalism': '#FBF8F1', 'brutalist': '#FFFFFF', 'terminal': '#0A0A0A', 'pixel-art': '#1A1244', 'manga': '#FFFFFF', 'y2k-chrome': '#DDE2EA', 'vaporwave': '#2A0A4A', 'bauhaus': '#F4EFE6', 'hand-drawn': '#FBF7EC' };
  var uiKat = '';
  var CHEV = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>';
  function uiAktif() {
    var u = lsGet('kk-ui');
    if (UI_LIST.indexOf(u) === -1) {
      u = lsGet('kk-tema') === 'kaca' ? 'glassmorphism' : 'material-you';   // tema Kaca lama pindah jadi gaya Glassmorphism
      if (lsGet('kk-tema') === 'kaca') { lsSet('kk-ui', u); lsSet('kk-tema', 'auto'); }
    }
    return u;
  }
  function uiKunci(u) { return UI_BEBAS.indexOf(u || uiAktif()) === -1; }

  function applyTema() {
    var ui = uiAktif();
    document.documentElement.setAttribute('data-ui', ui);
    if (window.kkFont) window.kkFont(ui);
    if (typeof pillSegarkan === 'function') pillSegarkan();
    var tm = lsGet('kk-tema');
    if (TEMA.indexOf(tm) === -1) tm = ui === 'material-you' ? 'light' : 'auto';   // bawaan Material You: tema terang biru; "Otomatis" tetap bisa dipilih
    var kunci = uiKunci(ui);
    if (tm === 'auto' || kunci) document.documentElement.removeAttribute('data-theme');
    else document.documentElement.setAttribute('data-theme', tm);
    var m = document.querySelector('meta[name="theme-color"]');
    if (m) m.setAttribute('content', kunci ? UI_BAR[ui] : (tm === 'auto' ? '#F2F4F1' : TEMA_BAR[tm]));
    return tm;
  }
  /** Dipanggil SEBELUM gaya diganti lewat ketukan pengguna. Tema bawaan berbeda per gaya (Material You: terang; lainnya: Otomatis), jadi tema yang
   *  sedang terlihat tetapi belum pernah disimpan dicatat dulu agar tidak ikut berganti. Gaya terkunci tidak menampilkan tema, jadi tidak dicatat. */
  function bekukanTema() {
    if (!uiKunci() && TEMA.indexOf(lsGet('kk-tema')) === -1) lsSet('kk-tema', applyTema());
  }
  /* ----- BAGIAN 13.2 · Mode hemat performa: pilihan perangkat ini (kk-hemat: auto | on | off). Auto = perkiraan dari RAM & inti CPU (window.kkHematAuto di index.html). Dipasang lewat data-hemat pada <html>. ----- */
  var HEMAT = ['auto', 'on', 'off'];
  function hematAuto() { return typeof window.kkHematAuto === 'function' ? window.kkHematAuto() : false; }
  function applyHemat() {
    var p = lsGet('kk-hemat');
    if (HEMAT.indexOf(p) === -1) p = 'auto';
    var on = p === 'on' || (p === 'auto' && hematAuto());
    if (on) document.documentElement.setAttribute('data-hemat', ''); else document.documentElement.removeAttribute('data-hemat');
    return p;
  }
  function applyUkuran() {
    var u = lsGet('kk-ukuran');
    if (UKURAN.indexOf(u) === -1) u = '100';
    document.documentElement.style.fontSize = u + '%';
    return u;
  }

  /** Jalankan perpindahan halaman Pengaturan dengan animasi: arah 'f' (maju, masuk dari kanan) atau 'b' (kembali, masuk dari kiri). */
  var pgTimer = 0;
  function pgGeser(arah, ubah) {
    var v = $('#view');
    window.scrollTo(0, 0);
    ubah();
    window.scrollTo(0, 0);
    if (!v) return;
    v.classList.remove('pg-f', 'pg-b');
    void v.offsetWidth;                       /* mulai ulang animasi bila diklik cepat */
    v.classList.add(arah === 'b' ? 'pg-b' : 'pg-f');
    clearTimeout(pgTimer);
    var selesai = function () { v.classList.remove('pg-f', 'pg-b'); };
    v.onanimationend = selesai;
    pgTimer = setTimeout(selesai, 500);
  }

  /** Satu langkah mundur di Pengaturan (dipakai tombol Kembali dan tombol back HP). */
  function kembaliSet() {
    pgGeser('b', function () { if (sub) { sub = sub === 'tambah' ? 'room' : (KELOLA_ISI.indexOf(sub) > -1 ? 'kelola' : ''); fSet(); } else { tab = prevTab; show(); } });
  }

  /* =========================================================
   * BAGIAN 14 · RIWAYAT TOMBOL BACK, LAYAR PENGATURAN (fSet), DAN PANEL DEV
   * Tombol back bawaan HP: setiap "masuk lebih dalam" menambah satu entri riwayat,
   * back = mundur satu langkah di dalam aplikasi. Dari Beranda polos, back keluar aplikasi seperti biasa.
   * Sub-bagian: 14.1 riwayat tombol back, 14.2 layar Pengaturan (openSet, menuSet, fSet, sekitar 215 baris), 14.3 panel Dev (riwayat audit, daftar room,
   *   cadangan, pulihkan, hapus room).
   * Catatan: 14.3 hanya untuk pemilik aplikasi (DEV_UID); izin sebenarnya ada di firestore.rules.
   * ========================================================= */
  /* ----- BAGIAN 14.1 · Riwayat tombol back ----- */
  var navH = 0, navLewat = false, navTimer = 0;
  function navTerbuka(id) { var e = document.getElementById(id); return !!e && !e.hidden; }
  /** Kedalaman layar saat ini = jumlah langkah dari Beranda polos. */
  function navDalam() {
    var d = 0;
    if (tab === 'set') {
      d = 1 + (prevTab !== 'home' ? 1 : 0);
      if (sub) d += (sub === 'tambah' || KELOLA_ISI.indexOf(sub) > -1) ? 2 : 1;
    } else if (tab !== 'home') d = 1;
    else if (iSel) d = 1;
    if (document.getElementById('pbk')) d++;
    if (navTerbuka('kks')) d++;
    if (navTerbuka('sht')) d++;
    if (navTerbuka('lgn')) d++;
    return d;
  }
  /** Mundur satu langkah, mulai dari lapisan paling atas. */
  function navMundur() {
    var e = document.getElementById('pbk');
    if (e) { e.parentNode.removeChild(e); return; }
    var x = ['sht', 'kks'];
    for (var i = 0; i < x.length; i++) {
      if (navTerbuka(x[i])) { var t = document.getElementById(x[i]).querySelector('[data-x]'); if (t) t.click(); else document.getElementById(x[i]).hidden = true; return; }
    }
    if (navTerbuka('lgn')) { tutupLogin(); return; }
    if (tab === 'set') { kembaliSet(); return; }
    if (tab === 'home' && iSel) { iSel = ''; ibMenu = false; fill(); window.scrollTo(0, 0); return; }
    if (tab !== 'home') {
      tab = 'home'; ed = null; dup = ''; pengingat = ''; memEd = null; edBuka = ''; iSel = ''; show(); tabMasuk('b', true);
    }
  }
  /** Samakan jumlah entri riwayat dengan kedalaman layar. */
  function navSync() {
    clearTimeout(navTimer);
    navTimer = setTimeout(function () {
      if (navLewat) { navSync(); return; }
      var d = navDalam();
      try {
        if (d > navH) { for (var i = navH + 1; i <= d; i++) history.pushState({ kk: i }, ''); navH = d; }
        else if (d < navH) { var n = navH - d; navH = d; navLewat = true; history.go(-n); }
      } catch (e) { navH = d; navLewat = false; }
    }, 30);
  }
  window.addEventListener('popstate', function (e) {
    if (navLewat) { navLewat = false; navSync(); return; }
    var n = (e.state && e.state.kk) || 0;
    if (n > navH) { navLewat = true; history.go(navH - n); return; }   /* tombol maju: dibatalkan */
    navH = n;
    navMundur();
    navSync();
  });
  if (history.state && history.state.kk) { navLewat = true; history.go(-history.state.kk); }   /* muat ulang di tengah riwayat: kembali ke dasar */
  (function () {
    if (!window.MutationObserver) return;
    var v = $('#view'); if (v) new MutationObserver(navSync).observe(v, { childList: true });
    new MutationObserver(navSync).observe(document.body, { childList: true, attributes: true, attributeFilter: ['hidden'], subtree: true });
  })();

  /* ----- BAGIAN 14.2 · Layar Pengaturan ----- */
  function openSet(s) {
    if (tab !== 'set') prevTab = tab;
    pgGeser('f', function () { tab = 'set'; sub = s || ''; ed = null; PV = []; pengingat = ''; show(); });
  }

  /** Isian untuk masuk dengan kode dan membuat room baru (dipakai halaman Tambah room, dan halaman Room bila belum ada room aktif). */
  function formTambahRoom() {
    var u2 = auth && auth.currentUser;
    return '<div class="card"><h2>Masuk dengan kode</h2>' +
          '<p class="sm">Minta kode room ke bendahara kelompokmu.</p>' +
          kotakKode() + '</div>' +
        '<div class="card"><h2>Buat room baru</h2>' +
          (u2
            ? '<input id="rn" placeholder="Nama room, mis. Kas 3A" maxlength="40">' +
              '<select id="rp" aria-label="Periode kas" required><option value="" selected>Pilih periode kas</option><option value="bulan">Kas bulanan</option><option value="minggu">Kas mingguan (mulai Senin)</option></select>' +
              '<select id="rta" aria-label="Jenis anggota" required><option value="" selected>Pilih jenis anggota</option><option value="individu">Anggota perorangan</option><option value="kelompok">Anggota berupa kelompok (nominal dihitung per orang)</option></select>' +
              '<label class="sm lb"><span>Nominal kas<span class="per-orang"> per orang</span> per periode</span><input id="rb" inputmode="numeric" placeholder="Contoh: 10.000" required></label>' +
              '<p class="sm">Nominal bisa diubah nanti di dalam room.</p>' +
              '<p id="bmsg" class="err" role="alert"></p>' +
              '<button class="btn" type="button" data-a="br">Buat room</button>' +
              '<p class="sm">Kamu otomatis menjadi Host. Kode room dibuat otomatis.</p>'
            : '<p class="sm">Untuk membuat room kamu perlu akun.</p><button class="btn" type="button" data-a="in">Masuk atau daftar</button>') +
        '</div>';
  }
  function menuSet(it) {
    return '<div class="smenu">' + it.map(function (x) {
      return '<button type="button" data-go="' + x[0] + '">' + IC[x[0]] + '<span><b>' + x[1] + '</b><small>' + esc(x[2]) + '</small></span></button>';
    }).join('') + '</div>';
  }

  /** Layar sambutan (halaman login pertama): pengenalan Kaskita + pintu masuk Google. Tampil bagi siapa pun yang belum login saat membuka halaman Room. */
  var LOGO_G = '<svg class="glogo" viewBox="0 0 48 48" width="20" height="20" aria-hidden="true" focusable="false"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg>';   // logo Google resmi (SVG), warna asli jangan diubah
  var authSiap = false;
  function layarSambut() {
    var v = $('#view');
    document.body.classList.add('sambut');   // sembunyikan header (sapaan, jabatan, room) selama layar ini tampil
    var manfaat = [
      ['<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>', 'Pantau pemasukan &amp; pengeluaran secara transparan.'],
      ['<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7"/><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7"/></svg>', 'Gabung ke kelompok menggunakan kode atau tautan undangan.'],
      ['<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><circle cx="9" cy="8" r="4"/><path d="M2.5 21v-1a5 5 0 0 1 5-5h3a5 5 0 0 1 5 5v1"/><path d="M19 8v6M22 11h-6"/></svg>', 'Buat dan kelola kas kelompok dalam satu tempat.']
    ].map(function (m) { return '<li><span class="sambut-ikon">' + m[0] + '</span><span>' + m[1] + '</span></li>'; }).join('');
    v.innerHTML = '<div class="wrap sambut-isi">' +
      '<div class="sambut-atas"><img src="' + encodeURI(MASKOT.tamu) + '" alt="" width="128" height="128" decoding="async" draggable="false">' +
        '<h1>Kaskita</h1><p>Catat dan pantau kas bersama dengan transparan.</p></div>' +
      '<div class="card"><ul class="sambut-manfaat">' + manfaat + '</ul></div>' +
      '<div class="card sambut-masuk">' +
        '<button class="btn gbtn" type="button" id="sbGoogle">' + LOGO_G + '<span>Masuk dengan Google</span></button>' +
        '<p class="sm">Gunakan akun Google untuk bergabung atau membuat room.</p></div>' +
      '<p class="sm sambut-kaki">Kaskita • Ziana Labs</p>' +
      '</div>';
    $('#sbGoogle').onclick = function () {
      loginGoogle($('#sbGoogle'), function (m) { if (m) { bukaLogin(); $('#lgErr').textContent = m; } });
    };
  }
  function kartuKodeAnggota() {
    if (!kodeTampil()) return '';
    return '<div class="card"><h2>Kode anggota</h2>' +
      '<p class="sm">Anggota memakai ' + esc(labelKode()) + ' untuk menautkan akunnya. Isi otomatis yang masih kosong, lalu salin daftarnya untuk dibagikan ke anggota.</p>' +
      '<div class="row"><button class="btn" type="button" data-a="kkosong">Isi kode kosong</button>' +
      '<button class="btn ghost" type="button" data-a="ksalin">Salin daftar kode</button></div><p id="kmsg2" class="sm"></p></div>';
  }
  function kartuLabelKode() {
    var isi = (CFG.kodeLabel || '').trim();
    return '<div class="card"><h2>Label identitas anggota</h2>' +
      '<p class="sm">Nama untuk nomor atau kode tiap anggota di room ini. Bila dikosongkan, dipakai "Kode Anggota".</p>' +
      '<input id="kl" maxlength="20" placeholder="Contoh: NIM, No. Kamar, No. Absen" aria-label="Nama label" autocomplete="off" value="' + esc(isi) + '">' +
      '<label class="sm" style="display:flex;gap:10px;align-items:flex-start"><input id="kt" type="checkbox" style="width:auto;min-height:0;margin-top:3px"' + (kodeTampil() ? ' checked' : '') + '><span><b>Tampilkan kolom kode anggota</b><br>Matikan untuk menyembunyikan kode. Kode yang sudah tersimpan tidak dihapus, tetapi anggota yang belum punya kode tidak bisa menautkan akun untuk melihat kas.</span></label>' +
      '<label class="sm">Jumlah digit kode (opsional)<input id="kd" type="number" inputmode="numeric" min="1" max="30" step="1" placeholder="Kosong = tidak diperiksa" value="' + (kodeDigit() || '') + '"></label>' +
      '<label class="sm">Jenis kode<select id="kj">' + [['angka', 'Angka saja'], ['huruf-angka', 'Huruf dan angka'], ['huruf', 'Huruf saja']].map(function (o) {
        return '<option value="' + o[0] + '"' + (kodeJenis() === o[0] ? ' selected' : '') + '>' + o[1] + '</option>';
      }).join('') + '</select></label>' +
      '<p class="sm">Kode yang tidak sesuai tetap bisa disimpan setelah peringatan. Kode kembar tidak bisa.</p>' +
      '<button class="btn" type="button" data-a="ksim">Simpan</button><p id="kmsg" class="sm"></p></div>';
  }

  function fSet() {
    document.body.classList.remove('sambut');
    renderNav();
    if (!KODE && !(isDev && ['', 'semua', 'akun', 'tampilan', 'tentang'].indexOf(sub || '') >= 0)) sub = 'room';   // Dev tanpa room aktif tetap bisa ke menu (Semua room)
    if ((sub === 'room' || sub === 'tambah') && !(auth && auth.currentUser)) {   /* halaman Room hanya untuk akun yang sudah login */
      if (!authSiap) { $('#view').innerHTML = '<p class="sm">Memuat…</p>'; return; }   /* tunggu status login pasti, supaya tidak berkedip */
      layarSambut(); return;
    }
    var tm = applyTema(), uk = applyUkuran(), hm = applyHemat();
    var h = '';
    if (!sub) {
      var u0 = auth && auth.currentUser;
      var it = [['akun', 'Akun', u0 ? esc(u0.email || 'Sudah masuk') : 'Belum masuk'],
                ['room', 'Room', KODE ? ((RNAMA || '') + ' · ' + KODE) : 'Masuk atau buat room']];
      if (isDev) it.push(['semua', 'Semua room', 'Khusus Dev: lihat dan masuk ke room mana pun']);
      if (isHost || canEdit) it.push(['kelola', 'Kelola room', jmlMenunggu() ? jmlMenunggu() + ' ajuan penautan menunggu' : (isHost ? 'Fitur, pengurus, penautan akun, metode pembayaran, dan anggota' : 'Penautan akun, anggota, dan nominal kas')]);
      it.push(['tampilan', 'Tampilan', 'Gaya UI, tema warna, ukuran teks, dan mode hemat']);
      it.push(['tentang', 'Tentang', 'Versi dan privasi']);
      h = menuSet(it);
    } else if (sub === 'kelola') {
      var ff = fitur(), ik = [];
      if (isHost) ik.push(['fitur', 'Fitur room', ff.kas && ff.iuran ? 'Kas dan ' + NAMA_IB : (ff.iuran ? NAMA_IB : 'Kas')]);
      if (isHost) ik.push(['pengurus', 'Pengurus', 'Bendahara dan Host']);
      if (canEdit) ik.push(['tautan', 'Penautan akun', jmlMenunggu() ? jmlMenunggu() + ' ajuan menunggu persetujuan' : 'Setujui akun yang mengajukan diri sebagai anggota']);
      if (isHost) ik.push(['bayar', 'Metode pembayaran', BAYAR && BAYAR.nomor ? BAYAR.dompet + ' \u00b7 sudah diatur' : 'Bank atau dompet digital untuk kas']);
      if (canEdit) {
        ik.push(['anggota', 'Kelola anggota', 'Tambah dan impor anggota']);
        if (ff.kas) ik.push(['iuran', 'Nominal kas', 'Sekarang ' + rp(nominal(cur())) + (KELOMPOK() ? ' per orang' : '') + ' per ' + SATUAN()]);
        ik.push(['data', 'Cadangan data', 'Unduh salinan utuh room (JSON)']);
      }
      h = menuSet(ik);
    } else if (sub === 'semua') {
      h = '<div class="card"><p class="sm">Semua room di Kaskita. Ketuk nama untuk masuk (mode lihat dulu; aktifkan edit di Beranda bila perlu). Semua tindakanmu tercatat.</p><div id="dvList"><p class="sm">Memuat…</p></div></div>' +
          '<div class="card"><h2>Pulihkan room</h2><p class="sm">Pilih file cadangan (.json) hasil Unduh cadangan.</p><input type="file" id="dvf" accept=".json,application/json"><div id="dvPv"></div></div>' +
          '<div class="card"><h2>Jejak audit Dev</h2><div id="dvAudit"><p class="sm">Memuat…</p></div></div>';
    } else if (sub === 'akun') {
      var u1 = auth && auth.currentUser;
      h = '<div class="card">' + (u1
        ? '<p>' + esc(u1.email || 'Sudah masuk') + '</p>' +
          '<p class="sm">Peran di room ini: <b>' + namaPeran() + '</b></p>' +
          '<button class="btn ghost" type="button" data-a="out">' + (armed === 'out' ? 'Yakin keluar?' : 'Keluar') + '</button>'
        : '<p class="sm">Masuk dengan akun Google untuk membuat room, bergabung ke room, atau menjadi pengurus.</p>' +
          '<button class="btn" type="button" data-a="in">Masuk atau daftar</button>') + '</div>' +
        (u1 ? '<div class="card"><h2>Kode akun</h2>' +
          '<p class="sm">Berikan kode ini ke Host supaya kamu bisa diangkat menjadi bendahara.</p>' +
          '<p class="mono" style="word-break:break-all">' + esc(u1.uid) + '</p>' +
          '<button class="btn ghost" type="button" data-a="cuid">Salin kode akun</button></div>' : '') + kartuTautSaya();
    } else if (sub === 'room') {
      var lain = daftarRoom().filter(function (r) { return r.kode !== KODE; });
      var u2 = auth && auth.currentUser;
      h = (pesanRoom ? '<div class="alert red">' + esc(pesanRoom) + '</div>' : '') +
        (KODE
          ? '<div class="card"><h2>' + esc(RNAMA || 'Room') + '</h2>' +
              '<p class="sm">Kode room (bagikan ke anggota; mereka perlu menautkan akun untuk melihat kas)</p>' +
              '<p class="big mono">' + esc(KODE) + '</p>' +
              '<div class="row"><button class="btn ghost" type="button" data-a="ckd">Salin kode</button>' +
              '<button class="btn ghost" type="button" data-a="ctl">Salin tautan</button></div>' +
              '<button class="btn ghost del" type="button" data-a="kroom">' + (armed === 'kroom' ? 'Yakin keluar dari room?' : 'Keluar dari room ini') + '</button>' +
              '<p class="sm">Keluar hanya melepas room dari perangkat ini. Data tidak terhapus.</p>' +
            '</div>' +
            (isHost ? '<div class="card" id="lama" hidden><h2>Data Kas Kelas lama</h2>' +
              '<p class="sm">Ditemukan data dari versi aplikasi sebelumnya. Salin sekali saja ke room ini, supaya anggota, iuran, dan riwayat lama ikut terbawa.</p>' +
              '<button class="btn" type="button" data-a="sl">Salin data lama ke room ini</button><p id="slmsg" class="sm"></p></div>' : '')
          : '<div class="card"><p class="sm">Masukkan kode room untuk melihat kas, atau buat room baru.</p></div>') +
        (lain.length
          ? '<div class="card"><h2>Ganti room</h2><div class="smenu">' + lain.map(function (r) {
              return '<button type="button" data-a="gr" data-id="' + esc(r.kode) + '">' + IC.room + '<span><b>' + esc(r.nama) + '</b><small>' + esc(r.kode) + '</small></span></button>';
            }).join('') + '</div></div>'
          : '') +
        (KODE
          ? menuSet([['tambah', 'Tambah room', 'Masuk dengan kode atau buat room baru']])
          : formTambahRoom()) +
        '<p id="rmsg" class="sm"></p>';
    } else if (sub === 'tambah') {
      h = formTambahRoom() + '<p id="rmsg" class="sm"></p>';
    } else if (sub === 'pengurus') {
      var me = auth.currentUser ? auth.currentUser.uid : '';
      var lb = ROLES.label || {};
      var baris = Object.keys(ROLES).filter(function (k) { return k !== 'label'; })
        .sort(function (x, y) { return (ROLES[x] === 'host' ? 0 : 1) - (ROLES[y] === 'host' ? 0 : 1); })
        .map(function (k) {
          return '<div class="kv"><span>' + esc(lb[k] || 'Tanpa nama') + (k === me ? ' (kamu)' : '') +
            '<br><small class="sm">' + (ROLES[k] === 'host' ? 'Host' : 'Bendahara') + '</small></span>' +
            (ROLES[k] === 'bendahara'
              ? '<span class="acts"><button class="btn ghost sm2" type="button" data-a="thost" data-id="' + esc(k) + '">' + (armed === 'th' + k ? 'Yakin?' : 'Jadikan Host') + '</button>' +
                '<button class="btn ghost sm2 del" type="button" data-a="prm" data-id="' + esc(k) + '">' + (armed === 'prm' + k ? 'Yakin?' : 'Hapus') + '</button></span>'
              : '') + '</div>';
        }).join('');
      h = '<div class="card"><h2>Pengurus room</h2>' + baris +
            '<p class="sm">Host dan bendahara bisa mengubah data kas. Hanya Host yang mengatur pengurus. Jadikan Host akan memindahkan jabatan Host kepadanya, dan kamu menjadi bendahara.</p>' +
            (soloHostKini() ? '<p class="sm">Kamu satu-satunya pengurus: klaim dan catatan kas atas namamu boleh kamu proses sendiri (akunmu harus tertaut). Setelah ada Bendahara, keduanya harus diproses pengurus lain yang akunnya tertaut.</p>' : '') + '</div>' +
          '<div class="card"><h2>Tambah bendahara</h2>' +
            '<p class="sm">Calon bendahara mendaftar akun dulu, lalu menyalin Kode akun dari Pengaturan &gt; Akun dan mengirimkannya kepadamu.</p>' +
            '<input id="pu" placeholder="Kode akun calon bendahara" autocomplete="off">' +
            '<input id="pn" placeholder="Nama panggilan" maxlength="30">' +
            '<button class="btn" type="button" data-a="pad">Tambah</button><p id="pmsg2" class="err"></p></div>';
    } else if (sub === 'tautan') {
      h = halamanTautan();
    } else if (sub === 'fitur') {
      var fx = fitur();
      h = '<div class="card"><h2>Fitur room</h2>' +
            '<p class="sm">Pilih apa saja yang dipakai room ini. Data fitur yang dimatikan tetap tersimpan dan muncul lagi bila dinyalakan. Minimal satu harus aktif. Bila dua-duanya aktif, semua orang melihat tombol untuk berpindah tampilan. Hanya Host yang bisa mengubahnya.</p>' +
            '<label class="sm" style="display:flex;gap:10px;align-items:flex-start"><input id="fk" type="checkbox" style="width:auto;min-height:0;margin-top:3px"' + (fx.kas ? ' checked' : '') + '><span><b>Kas</b><br>Kas rutin per bulan atau minggu, pemasukan lain, dan pengeluaran.</span></label>' +
            '<label class="sm" style="display:flex;gap:10px;align-items:flex-start"><input id="fi" type="checkbox" style="width:auto;min-height:0;margin-top:3px"' + (fx.iuran ? ' checked' : '') + '><span><b>' + NAMA_IB + '</b><br>Banyak iuran untuk keperluan tertentu (misalnya Wisuda), masing-masing dengan target, tenggat, dan pembayaran sendiri.</span></label>' +
            '<button class="btn" type="button" data-a="fsim">Simpan</button><p id="fmsg" class="err"></p></div>';
    } else if (sub === 'bayar') {
      var B = BAYAR || {};
      h = '<div class="card"><h2>Metode pembayaran</h2>' +
            '<p class="sm">Nomor pembayaran (bank atau dompet digital) tempat anggota membayar. Sebaiknya yang khusus untuk kas, bukan milik pribadi sehari-hari. Anggota baru melihat nomornya setelah membaca tiga pengingat. Nomor tidak dicantumkan di Riwayat. Hanya Host yang bisa mengubah.</p>' +
            '<input id="bd" list="bdl" placeholder="Nama bank atau dompet digital (mis. BCA, Dana)" maxlength="30" autocomplete="off" value="' + esc(B.dompet || '') + '">' +
            '<datalist id="bdl"><option value="BCA"><option value="BRI"><option value="BNI"><option value="Mandiri"><option value="Dana"><option value="OVO"><option value="GoPay"><option value="ShopeePay"><option value="LinkAja"></datalist>' +
            '<input id="bn" inputmode="numeric" placeholder="Nomor pembayaran" maxlength="30" autocomplete="off" value="' + esc(B.nomor || '') + '">' +
            '<input id="ba" placeholder="Atas nama (disarankan, supaya anggota bisa mencocokkan)" maxlength="60" autocomplete="off" value="' + esc(B.an || '') + '">' +
            '<div class="row"><button class="btn" type="button" data-a="bsim">Simpan</button>' +
            (BAYAR ? '<button class="btn ghost del" type="button" data-a="bhap">' + (armed === 'bhap' ? 'Yakin hapus?' : 'Hapus') + '</button>' : '') + '</div>' +
            '<p id="bmsg" class="err"></p></div>';
    } else if (sub === 'anggota') {
      h = '<div class="card"><h2>Tambah anggota</h2>' +
            '<div class="row"><input id="an" placeholder="Nama">' +
            (kodeTampil() ? '<input id="ai" placeholder="' + esc(labelKode()) + '" maxlength="30"' + (kodeAngka() ? ' inputmode="numeric"' : '') + '><button class="btn ghost sm2" type="button" data-a="aacak" aria-label="Buat ' + esc(labelKode()) + ' acak">Acak</button>' : '') +
            (KELOMPOK() ? '<input id="aj" inputmode="numeric" placeholder="Jumlah orang" aria-label="Jumlah orang" maxlength="5">' : '') +
            '<input id="am" type="' + (MINGGU() ? 'date' : 'month') + '" value="' + (MINGGU() ? today() : cur()) + '"></div>' +
            (MINGGU() ? '<p class="sm">Pilih tanggal mana saja; ditagih mulai Senin minggu itu.</p>' : '') +
            '<button class="btn" type="button" data-a="aok">Tambah</button><p id="amsg" class="err"></p>' +
          '</div>' +
          '<div class="card"><h2>Impor massal</h2>' +
            '<p class="sm">' + (KELOMPOK()
              ? (kodeTampil() ? 'Tempel satu kelompok per baris: nama, ' + esc(labelKode()) + ', lalu jumlah orang, dipisah koma atau tab. ' + esc(labelKode()) + ' boleh dikosongkan lalu diisi dengan Acak kode.'
                : 'Tempel satu kelompok per baris: nama, lalu jumlah orang, dipisah koma atau tab.')
              : kodeTampil() ? 'Tempel satu anggota per baris (nama dan ' + esc(labelKode()) + ', dipisah spasi, tab, atau koma).'
              : 'Tempel satu nama anggota per baris.') + ' Nomor urut di depan diabaikan.</p>' +
            '<textarea id="ib" placeholder="' + (KELOMPOK() ? (kodeTampil() ? 'Kelas A, K7M2, 30&#10;Kelas B, R8T3, 25' : 'Kelas A, 30&#10;Kelas B, 25') : kodeTampil() ? 'Ahmad Haqi, 2021001&#10;Budi Santoso, 2021002' : 'Ahmad Haqi&#10;Budi Santoso') + '"></textarea>' +
            '<div class="row"><label class="sm">Mulai ditagih ' + (MINGGU() ? '(tanggal, dihitung dari Senin)' : 'bulan') + '<input id="im" type="' + (MINGGU() ? 'date' : 'month') + '" value="' + (MINGGU() ? today() : cur()) + '"></label></div>' +
            '<div id="ipv"></div>' +
            '<div class="row"><button class="btn ghost" type="button" data-a="ipr">Pratinjau</button>' +
            '<button class="btn" type="button" data-a="iok" id="iok" hidden>Impor</button>' +
            '<button class="btn ghost del" type="button" data-a="iun">Batalkan impor terakhir</button></div>' +
            '<p id="imsg" class="sm"></p>' +
          '</div>' + (canEdit ? kartuKodeAnggota() + kartuLabelKode() : '');
    } else if (sub === 'iuran') {
      h = '<div class="card"><h2>Nominal saat ini</h2><div id="nkList"></div></div>' +
          '<div class="card"><h2>Ubah nominal kas</h2>' +
            '<p class="sm">Perubahan hanya berlaku mulai ' + SATUAN() + ' yang dipilih, yang sebelumnya tetap.</p>' +
            '<div class="row"><label class="sm lb">Nominal baru<input id="cn" inputmode="numeric" placeholder="Contoh: 7.000"></label>' +
            '<label class="sm lb">Berlaku mulai<input id="cm" type="' + (MINGGU() ? 'date' : 'month') + '" value="' + (MINGGU() ? today() : cur()) + '"></label></div>' +
            '<div class="row"><button class="btn" type="button" data-a="cok">Terapkan</button></div>' +
            '<p id="cmsg" class="err" role="alert" hidden></p>' +
          '</div>' +
          '<div class="card" id="cbKartu" hidden><h2>Koreksi nominal awal</h2>' +
            '<p class="sm">Nominal awal berlaku sampai perubahan pertama. Mengubahnya ikut mengubah tagihan semua ' + SATUAN() + ' sebelum perubahan pertama. Untuk menaikkan atau menurunkan kas mulai ' + SATUAN() + ' tertentu, pakai "Ubah nominal kas" di atas.</p>' +
            '<div class="row"><input id="cb" inputmode="numeric" placeholder="Nominal awal"><button class="btn" type="button" data-a="sb">Simpan</button></div>' +
          '</div>' +
          '<div class="card"><h2>Saldo awal</h2>' +
            '<p class="sm">Uang yang sudah ada sebelum room kas ini dibuat. Masuk ke kas umum sebagai pemasukan lain, tidak memengaruhi tagihan anggota.</p>' +
            '<div class="row"><label class="sm lb">Jumlah<input id="sa" inputmode="numeric" placeholder="Contoh: 150.000"></label>' +
            '<label class="sm lb">Tanggal<input id="st" type="date" value="' + today() + '"></label></div>' +
            '<div class="row"><button class="btn" type="button" data-a="ssa">Simpan</button></div>' +
            '<p id="smsg" class="sm"></p>' +
          '</div>';
    } else if (sub === 'data') {
      h = '<div class="card"><h2>Cadangan universal</h2>' +
            '<p class="sm">Simpan salinan utuh semua data room ini sebagai satu berkas JSON: kas rutin, ' + (fitur().iuran ? 'semua ' + NAMA_IB.toLowerCase() + ' beserta peserta dan pengeluarannya, ' : '') + 'anggota, pengaturan, dan riwayat transaksi. Simpan di tempat aman, misalnya Drive.</p>' +
            '<button class="btn" type="button" data-a="xj">Unduh cadangan (JSON)</button><p id="dmsg" class="sm"></p></div>';
    } else if (sub === 'tampilan') {
      var sw = {
        auto: 'linear-gradient(135deg,#F2F4F1 50%,#0F1613 50%)',
        light: 'linear-gradient(90deg,#F2F4F1 55%,#FFFFFF 55% 80%,#1F4E79 80%)',
        dark: 'linear-gradient(90deg,#0F1613 55%,#18221E 55% 80%,#7FB0E0 80%)',
        'sage-light': 'linear-gradient(90deg,#F1F6EA 55%,#FAFDF5 55% 80%,#2F6B3A 80%)',
        'sage-dark': 'linear-gradient(90deg,#0F1613 55%,#18221E 55% 80%,#A8D5A0 80%)',
        hitam: 'linear-gradient(90deg,#000 55%,#111413 55% 80%,#7FB0E0 80%)',
        biru: 'linear-gradient(90deg,#222F4C 55%,#26344F 55% 80%,#9DB8E0 80%)',
        mawar: 'linear-gradient(90deg,#F3E4E1 55%,#FBF3F1 55% 80%,#8C2F39 80%)',
        eukaliptus: 'linear-gradient(90deg,#EBF0EC 55%,#F9FBF9 55% 80%,#2C3E35 80%)',
        nordik: 'linear-gradient(90deg,#EDF1F4 55%,#FFFFFF 55% 80%,#1E4E5F 80%)'
      };
      var nm = { auto: 'Otomatis', light: 'Terang', dark: 'Gelap', 'sage-light': 'Sage Light', 'sage-dark': 'Sage Dark', hitam: 'Hitam', biru: 'Biru', mawar: 'Mawar', eukaliptus: 'Eukaliptus', nordik: 'Nordik' };
      var un = { '75': 'Mini', '88': 'Kecil', '100': 'Normal', '118': 'Besar' };
      var uiNow = uiAktif(), kunciUI = uiKunci(uiNow);
      h = '<div class="card"><p class="sm">Gaya UI (berlaku di perangkat ini)</p><div class="uikat">' +
            UI_KAT.map(function (k) {
              var buka = uiKat === k.id;
              return '<button type="button" data-kat="' + k.id + '" aria-expanded="' + buka + '"><span><b>' + k.t + '</b><small>' + k.d + '</small></span>' + CHEV + '</button>' +
                (buka ? '<div class="uigaya">' + k.items.map(function (i) {
                  return '<button type="button" data-ui="' + i[0] + '" aria-pressed="' + (i[0] === uiNow) + '"><span class="sw" style="background:' + i[3] + '"></span>' + i[1] + '<small>' + i[2] + '</small></button>';
                }).join('') + '</div>' : '');
            }).join('') + '</div></div>' +
          '<div class="card"><p class="sm">Tema warna (berlaku di perangkat ini)</p><div class="themes' + (kunciUI ? ' kunci' : '') + '">' +
            TEMA.map(function (k) {
              return '<button type="button" data-t="' + k + '" aria-pressed="' + (k === tm) + '"' + (kunciUI ? ' disabled' : '') + '><span class="sw" style="background:' + sw[k] + '"></span>' + nm[k] + '</button>';
            }).join('') + '</div>' +
          (kunciUI ? '<p class="sm">Palet warna otomatis mengikuti gaya UI ini.</p>' : '') +
          '<p class="sm" style="margin-top:8px">Ukuran teks (berlaku di perangkat ini)</p><div class="sizes">' +
            UKURAN.map(function (k) {
              return '<button type="button" data-u="' + k + '" aria-pressed="' + (k === uk) + '">' + un[k] + '</button>';
            }).join('') + '</div>' +
          '<p class="sm">Contoh: saldo kas <b class="mono">Rp 1.250.000</b></p></div>' +
          '<div class="card"><p class="sm">Mode hemat performa (berlaku di perangkat ini)</p><div class="sizes hm">' +
            HEMAT.map(function (k) {
              return '<button type="button" data-hm="' + k + '" aria-pressed="' + (k === hm) + '">' + { auto: 'Otomatis', on: 'Aktif', off: 'Nonaktif' }[k] + '</button>';
            }).join('') + '</div>' +
          '<p class="sm">Mengurangi blur, bayangan berat, dan animasi masuk supaya lebih lancar di perangkat yang kurang kencang.' +
            (hm === 'auto' ? ' Otomatis: saat ini ' + (hematAuto() ? 'aktif' : 'nonaktif') + ' (RAM ' + (navigator.deviceMemory || '?') + ' GB, ' + (navigator.hardwareConcurrency || '?') + ' inti).' : '') + '</p></div>' + kartuMaskotSet();
    } else if (sub === 'tentang') {
      h = '<div class="card"><p><b>Kaskita</b> &middot; versi 5.3</p>' +
          '<p class="sm">Catatan kas disimpan di server. Nama anggota, ' + (kodeTampil() || M.some(function (m) { return m.nim; }) ? esc(labelKode()) + ', ' : '') + 'dan status bayar hanya bisa dibaca pengurus, anggota yang akunnya sudah tertaut, dan pengelola aplikasi. Yang baru punya kode room hanya bisa melihat nama room. Kas dicatat oleh Host dan bendahara. Tetap bagikan kode room hanya ke kelompokmu.</p></div>';
    }
    $('#view').innerHTML = '<div class="wrap"><div class="shead"><h2>' + (sub ? SET_JUDUL[sub] : 'Pengaturan') +
      '</h2>' + ((KODE || isDev) ? '<button class="lnk" type="button" data-a="sback">&larr; Kembali</button>' : '') + '</div>' + h + '</div>';
    if (sub === 'tampilan') pasangMaskotSet();
    if (sub === 'room') cekDataLama();
    if ((sub === 'room' || sub === 'tambah') && $('#rb')) {
      maskRupiah($('#rb'));
      ['rn', 'rp', 'rta', 'rb'].forEach(function (id) {   // bingkai merah hilang begitu isian disentuh lagi
        $('#' + id).oninput = function () { this.classList.remove('salah'); if (!$('#view .salah')) $('#bmsg').textContent = ''; };
      });
    }
    if (sub === 'semua') { dhKode = ''; dvBuka = ''; dvInfo = {}; dvPulih = null; muatSemuaRoom(); muatAudit(); if ($('#dvf')) $('#dvf').onchange = bacaCadangan; }
    if (sub === 'iuran') { maskRupiah($('#cn')); maskRupiah($('#cb')); updIuran(); }
  }

  /** Khusus Dev: daftar semua room (aturan Firestore menolak siapa pun selain Dev). */
  var DVLIST = null, dhKode = '', dvBuka = '', dvInfo = {}, dvPulih = null, dvGrup = {};   // dvGrup: grup pembuat yang dibuka/ditutup Dev
  var DOTS = '<svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true"><circle cx="12" cy="5" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="12" cy="19" r="2"/></svg>';
  var KOL_ID = ['akun', 'tautMid'];   // identitas: akun (UID -> anggota) dan tautMid (anggota -> UID)
  var KOL_BUKTI = ['klaim', 'klaimArsip'];   // punya subkoleksi bukti/foto; tidak ikut cadangan (foto besar, klaim bersifat sementara), tetap ikut dihapus
  var KOL = ['members', 'pay', 'exp', 'log', 'cfg', 'iur', 'ipay', 'iexp'];   // 'akses/roles' dibaca/dihapus sebagai dokumen (aturan tidak mengizinkan list)

  /* ----- BAGIAN 14.3 · Panel Dev: riwayat, audit, daftar room, cadangan, pulihkan, hapus room ----- */
  /** Waktu catatan: dua baris tanpa koma, misalnya 24 Nov / 07.50. */
  function waktuLog(ts) {
    var d = new Date(ts);
    return '<b>' + d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short' }) + '</b>' +
           d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
  }
  /** Waktu relatif versi singkat untuk Jejak audit. */
  function laluPendek(ts) {
    if (!ts) return '-';
    var s = Math.max(0, (Date.now() - ts) / 1000);
    if (s < 90) return 'baru saja';
    if (s < 3600) return Math.round(s / 60) + ' mnt lalu';
    if (s < 86400) return Math.round(s / 3600) + ' jam lalu';
    return Math.round(s / 86400) + ' hr lalu';
  }
  function lalu(ts) {
    if (!ts) return '-';
    var s = Math.max(0, (Date.now() - ts) / 1000);
    if (s < 90) return 'baru saja';
    if (s < 3600) return Math.round(s / 60) + ' menit lalu';
    if (s < 86400) return Math.round(s / 3600) + ' jam lalu';
    return Math.round(s / 86400) + ' hari lalu';
  }
  function tglPendek(ts) { return ts ? new Date(ts).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' }) : '-'; }

  /** Catatan siapa pun yang dilakukan Dev dicatat di koleksi audit (hanya Dev yang bisa membaca). */
  function audit(kode, nama, aksi, ket, batch) {
    if (!fdb) return;
    var d = fdb.collection('audit').doc(), o = { ts: Date.now(), kode: kode || '', nama: nama || '', aksi: aksi, ket: ket || '' };
    if (batch) { batch.set(d, o); return; }
    return tulis(d.set(o));
  }
  function muatAudit() {
    var box = $('#dvAudit');
    if (!box || !isDev || !fdb) return;
    fdb.collection('audit').orderBy('ts', 'desc').limit(30).get().then(function (s) {
      var el = $('#dvAudit'); if (!el) return;
      el.innerHTML = s.docs.length ? s.docs.map(function (d) {
        var x = d.data();
        return '<div class="pv hs ha"><span class="sm wk">' + esc(laluPendek(x.ts)) + '</span><span><b>' + esc(x.aksi) + '</b> &middot; ' + esc(x.nama || x.kode) + (x.ket ? ': ' + esc(x.ket) : '') + '</span></div>';
      }).join('') : '<p class="sm">Belum ada catatan.</p>';
    }).catch(function () { var el = $('#dvAudit'); if (el) el.innerHTML = '<p class="err">Gagal memuat.</p>'; });
  }

  /** Baca seluruh isi satu room. */
  function muatInfo(kode) {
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
  function ringkas(o) {
    var lain = sum(o.exp.filter(function (x) { return x.d.kind === 'masuk'; }), function (x) { return x.d.jumlah; });
    var masuk = sum(o.pay, function (x) { return x.d.jumlah; }) + lain;
    var keluar = sum(o.exp.filter(function (x) { return x.d.kind !== 'masuk'; }), function (x) { return x.d.jumlah; });
    var cfg = (o.cfg.filter(function (x) { return x.id === 'main'; })[0] || { d: {} }).d;
    var roles = (o.akses.filter(function (x) { return x.id === 'roles'; })[0] || { d: {} }).d, lb = roles.label || {};
    var peng = Object.keys(roles).filter(function (k) { return k !== 'label'; }).map(function (k) { return (lb[k] || 'Tanpa nama') + ' (' + (roles[k] === 'host' ? 'Host' : 'Bendahara') + ')'; });
    var logs = o.log.slice().sort(function (a, b) { return (b.d.ts || 0) - (a.d.ts || 0); });
    return {
      dibuat: o.meta.dibuat, minggu: cfg.periode === 'minggu', n: o.members.filter(function (x) { return x.d.selesai !== PENGELOLA_SELESAI; }).length,
      aktif: o.members.filter(function (x) { return x.d.aktif !== false; }).length,
      peng: peng, tangan: masuk - keluar, nPay: o.pay.length, nLog: o.log.length, terakhir: logs[0]
    };
  }
  function panelRoom(r) {
    var i = dvInfo[r.kode], isi;
    if (!i) isi = '<p class="sm">Memuat…</p>';
    else if (i.err) isi = '<p class="err">Gagal memuat detail.</p>';
    else {
      var s = i.s, t = s.terakhir;
      isi = '<div class="kv"><span>Dibuat</span><b>' + esc(tglPendek(s.dibuat)) + '</b></div>' +
        '<div class="kv"><span>Kas</span><b>' + (s.minggu ? 'Mingguan' : 'Bulanan') + '</b></div>' +
        '<div class="kv"><span>Anggota</span><b>' + s.n + ' (aktif ' + s.aktif + ')</b></div>' +
        '<div class="kv"><span>Pengurus</span><b style="text-align:right">' + (s.peng.length ? esc(s.peng.join(', ')) : 'Belum ada') + '</b></div>' +
        '<div class="kv"><span>Uang di tangan</span><b class="mono">' + rp(s.tangan) + '</b></div>' +
        '<div class="kv"><span>Catatan kas</span><b>' + s.nPay + '</b></div>' +
        '<div class="kv"><span>Riwayat</span><b>' + s.nLog + ' catatan</b></div>' +
        '<div class="kv"><span>Aktivitas terakhir</span><b style="text-align:right">' + (t ? esc(lalu(t.d.ts)) + '<br><small class="sm">' + esc(t.d.aksi) + (t.d.uid === DEV_UID ? ' (oleh Dev)' : '') + '</small>' : '-') + '</b></div>' +
        '<div class="kv"><span>Dibuka sekarang</span><b>' + (r.kode === KODE ? 'Di perangkat ini' : '-') + '</b></div>';
    }
    var hapus = dhKode === r.kode
      ? '<div class="det"><p class="sm">Menghapus room ini <b>permanen</b>: semua anggota, kas, pengeluaran, dan riwayatnya hilang. Disarankan unduh cadangan dulu. Ketik kodenya (<b class="mono">' + esc(r.kode) + '</b>) untuk melanjutkan.</p>' +
        '<input id="dk" autocapitalize="characters" autocomplete="off" placeholder="Ketik kode room">' +
        '<div class="row"><button class="btn ghost" type="button" data-a="dhx">Batal</button><button class="btn ghost del" type="button" data-a="dh2" data-id="' + esc(r.kode) + '">Hapus permanen</button></div><p id="dhm" class="err"></p></div>'
      : '';
    return '<div class="dvp">' + isi +
      '<div class="row"><button class="btn sm2" type="button" data-a="gr" data-id="' + esc(r.kode) + '" data-nm="' + esc(r.nama) + '">Masuk</button>' +
      '<button class="btn ghost sm2" type="button" data-a="dvb" data-id="' + esc(r.kode) + '">Unduh cadangan</button>' +
      '<button class="btn ghost sm2 del" type="button" data-a="dh" data-id="' + esc(r.kode) + '">Hapus room</button></div>' + hapus + '</div>';
  }
  function kartuRoomDv(r) {
    var buka = dvBuka === r.kode;
    return '<div class="card dvc"><div class="dvr">' +
      '<button type="button" class="dvmain" data-a="gr" data-id="' + esc(r.kode) + '" data-nm="' + esc(r.nama) + '">' + IC.room + '<span><b>' + esc(r.nama) + '</b><small>' + esc(r.kode) + (r.kode === KODE ? ' &middot; sedang dibuka' : '') + '</small></span></button>' +
      '<button type="button" class="dvdot" data-a="dvm" data-id="' + esc(r.kode) + '" aria-label="Detail room" aria-expanded="' + buka + '">' + DOTS + '</button></div>' +
      (buka ? panelRoom(r) : '') + '</div>';
  }
  /** Room dikelompokkan per akun pembuat (akses/pembuat); room tanpa catatan pembuat dikumpulkan di paling bawah. */
  function grupRoom() {
    var peta = {}, urut = [];
    DVLIST.forEach(function (r) {
      var id = r.uid || '-', g = peta[id];
      if (!g) { g = peta[id] = { id: id, label: '', rooms: [] }; urut.push(g); }
      if (!g.label && r.label) g.label = r.label;
      g.rooms.push(r);
    });
    urut.forEach(function (g) { if (!g.label) g.label = g.id === '-' ? 'Pembuat tidak tercatat' : 'Akun …' + g.id.slice(-6); });
    return urut.sort(function (x, y) { return (x.id === '-') - (y.id === '-') || x.label.localeCompare(y.label, 'id') || x.id.localeCompare(y.id); });
  }
  function grupTerbuka(g) {
    return dvGrup[g.id] !== undefined ? dvGrup[g.id] : g.rooms.some(function (r) { return r.kode === KODE; });   // awalnya hanya grup room yang sedang dibuka
  }
  function tampilSemuaRoom() {
    var box = $('#dvList'); if (!box || !DVLIST) return;
    if (!DVLIST.length) { box.innerHTML = '<p class="sm">Belum ada room.</p>'; return; }
    var grup = grupRoom(), saya = auth && auth.currentUser ? auth.currentUser.uid : '';
    box.innerHTML = '<p class="sm">' + DVLIST.length + ' room dari ' + grup.length + ' pembuat. Ketuk nama pembuat untuk membuka, &#8942; untuk detail, cadangan, atau hapus.</p>' +
      grup.map(function (g) {
        var buka = grupTerbuka(g);
        return '<div class="dvg"><button type="button" class="dvgh" data-a="dvg" data-id="' + esc(g.id) + '" aria-expanded="' + buka + '">' + CHEV +
          '<span><b>' + esc(g.label) + (g.id === saya ? ' (kamu)' : '') + '</b><small>' + g.rooms.length + ' room</small></span></button>' +
          (buka ? g.rooms.map(kartuRoomDv).join('') : '') + '</div>';
      }).join('');
  }
  /** UID pembuat dan namanya (label peran; bila ia bukan pengurus lagi, dari dokumen akunnya). Gagal baca tidak menghilangkan room. */
  function pemilikRoom(kode) {
    var root = fdb.collection('groups').doc(kode), kosong = { uid: '', label: '' };
    return root.collection('akses').doc('pembuat').get().then(function (p) {
      var uid = p.exists ? (p.data() || {}).uid || '' : '';
      if (!uid) return kosong;
      return root.collection('akses').doc('roles').get().then(function (r) {
        var lb = r.exists ? ((r.data() || {}).label || {})[uid] || '' : '';
        if (lb) return { uid: uid, label: lb };
        return root.collection('akun').doc(uid).get().then(function (a) {
          var d = a.exists ? a.data() || {} : {};
          return { uid: uid, label: d.email || d.namaAkun || '' };
        });
      }).catch(function () { return { uid: uid, label: '' }; });
    }).catch(function () { return kosong; });
  }
  function muatSemuaRoom() {
    if (!isDev || !fdb) return;
    fdb.collection('groups').get().then(function (s) {
      return Promise.all(s.docs.map(function (d) {
        return pemilikRoom(d.id).then(function (p) { return { kode: d.id, nama: (d.data() || {}).nama || d.id, uid: p.uid, label: p.label }; });
      }));
    }).then(function (daftar) {
      DVLIST = daftar.sort(function (x, y) { return x.nama.localeCompare(y.nama, 'id') || x.kode.localeCompare(y.kode); });
      tampilSemuaRoom();
    }).catch(function () {
      var box = $('#dvList'); if (box) box.innerHTML = '<p class="err">Gagal memuat. Pastikan aturan Firestore versi Dev sudah dipublikasikan.</p>';
    });
  }
  function bukaPanel(kode) {
    dvBuka = dvBuka === kode ? '' : kode;
    dhKode = '';
    tampilSemuaRoom();
    if (dvBuka && !dvInfo[kode]) {
      muatInfo(kode).then(function (o) { dvInfo[kode] = { s: ringkas(o) }; }, function () { dvInfo[kode] = { err: 1 }; })
        .then(function () { if (dvBuka === kode) tampilSemuaRoom(); });
    }
  }
  function namaRoomDv(kode) { var r = (DVLIST || []).filter(function (x) { return x.kode === kode; })[0]; return r ? r.nama : kode; }

  /** Cadangan satu room ke file JSON. */
  function unduhRoom(kode) {
    note('Menyiapkan cadangan…');
    muatInfo(kode).then(function (o) {
      var one = function (c) { return (o[c.n] || []).filter(function (x) { return c.id ? x.id === c.id : true; }); };
      var isi = {
        versi: 4, kode: kode, nama: o.meta.nama || kode, pembuat: o.pembuat || '', dibuat: o.meta.dibuat || 0, waktu: new Date().toISOString(),
        akses: (one({ n: 'akses', id: 'roles' })[0] || {}).d || null,
        cfg: (one({ n: 'cfg', id: 'main' })[0] || {}).d || null,
        bayar: (one({ n: 'cfg', id: 'bayar' })[0] || {}).d || null,
        fitur: (one({ n: 'cfg', id: 'fitur' })[0] || {}).d || null,
        members: o.members, pay: o.pay, exp: o.exp, log: o.log, iur: o.iur, ipay: o.ipay, iexp: o.iexp,
        akun: o.akun, tautMid: o.tautMid
      };
      unduh('kas-' + kode.toLowerCase() + '-cadangan-' + today() + '.json', JSON.stringify(isi, null, 1), 'application/json');
      audit(kode, o.meta.nama, 'Unduh cadangan', o.members.length + ' anggota, ' + o.pay.length + ' catatan kas');
      note('Cadangan ' + kode + ' diunduh.');
      muatAudit();
    }).catch(function () { note('Gagal membuat cadangan.', 'red'); });
  }

  /** Pulihkan room dari file cadangan. */
  function bacaCadangan() {
    var f = $('#dvf') && $('#dvf').files[0], pv = $('#dvPv');
    dvPulih = null;
    if (!f || !pv) return;
    var fr = new FileReader();
    fr.onload = function () {
      try {
        var d = JSON.parse(fr.result);
        if ((d.versi !== 3 && d.versi !== 4) || !kodeSah(d.kode) || typeof d.nama !== 'string' || !Array.isArray(d.members)) throw new Error('x');
        dvPulih = d;
        var ada = (DVLIST || []).some(function (r) { return r.kode === d.kode; });
        pv.innerHTML = '<div class="det"><p class="sm"><b>' + esc(d.nama) + '</b> (' + esc(d.kode) + ')<br>' + d.members.length + ' anggota, ' + (d.pay || []).length + ' catatan kas, ' + (d.exp || []).length + ' catatan lain, ' + (d.log || []).length + ' riwayat.</p>' +
          (ada ? '<p class="err">Room ini masih ada. Data dengan id sama akan ditimpa, riwayat yang sudah ada tidak diubah.</p>' : '<p class="sm">Room ini akan dibuat kembali.</p>') +
          '<button class="btn" type="button" data-a="dvr">Pulihkan</button><p id="dvPm" class="sm"></p></div>';
      } catch (e) { pv.innerHTML = '<p class="err">File bukan cadangan room Kaskita yang sah.</p>'; }
    };
    fr.readAsText(f);
  }
  function pulihRoom() {
    var d = dvPulih, pm = $('#dvPm');
    if (!d || !pm) return;
    var kode = d.kode, root = fdb.collection('groups').doc(kode);
    pm.className = 'sm'; pm.textContent = 'Memulihkan…';
    root.collection('log').get().then(function (ls) {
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
    }).then(function (n) {
      simpanRoom(kode, d.nama);
      if (!(DVLIST || []).some(function (r) { return r.kode === kode; })) { DVLIST = (DVLIST || []).concat([{ kode: kode, nama: d.nama, uid: d.pembuat || '', label: (d.akses && d.akses.label && d.akses.label[d.pembuat]) || '' }]); }
      dvGrup[d.pembuat || '-'] = true;   // room yang baru dipulihkan langsung terlihat
      delete dvInfo[kode]; dvPulih = null;
      tampilSemuaRoom(); muatAudit();
      var el = $('#dvPm'); if (el) { el.className = 'ok'; el.textContent = 'Room ' + kode + ' dipulihkan (' + n + ' dokumen).'; }
    }).catch(function () {
      var el = $('#dvPm'); if (el) { el.className = 'err'; el.textContent = 'Gagal memulihkan. Pastikan aturan Firestore versi terbaru sudah dipublikasikan.'; }
    });
  }

  /** Hapus satu room beserta seluruh isinya (subkoleksi dulu, baru dokumen room). */
  function hapusRoom(kode) {
    var msg = $('#dhm'), root = fdb.collection('groups').doc(kode), nama = namaRoomDv(kode);
    msg.className = 'sm'; msg.textContent = 'Menghapus…';
    var n = 0;
    var p = audit(kode, nama, 'Hapus room', 'Room dihapus permanen') || Promise.resolve();
    KOL.forEach(function (c) {
      p = p.then(function () { return root.collection(c).get(); }).then(function (s) {
        var ids = s.docs.map(function (d) { return d.id; }), q = Promise.resolve();
        for (var i = 0; i < ids.length; i += 400) {
          (function (potong) {
            q = q.then(function () {
              var bt = fdb.batch();
              potong.forEach(function (id) { bt.delete(root.collection(c).doc(id)); });
              return bt.commit().then(function () { n += potong.length; });
            });
          })(ids.slice(i, i + 400));
        }
        return q;
      });
    });
    // Atribusi pelaku. Sebelum Rules-nya di-deploy koleksi ini tidak bisa dibaca; hapus room tetap jalan.
    p = p.then(function () {
      return root.collection('logPelaku').get().then(function (s) {
        var q = Promise.resolve();
        s.docs.forEach(function (d) { q = q.then(function () { return root.collection('logPelaku').doc(d.id).delete(); }); });
        return q;
      }).catch(function () {});
    });
    // Identitas dan klaim. Foto bukti ada di subkoleksi bukti/foto: hapus dulu sebelum dokumen induknya.
    KOL_ID.concat(KOL_BUKTI).forEach(function (c) {
      p = p.then(function () { return root.collection(c).get(); }).then(function (s) {
        var ids = s.docs.map(function (d) { return d.id; }), bukti = KOL_BUKTI.indexOf(c) >= 0, q = Promise.resolve();
        if (bukti) ids.forEach(function (id) { q = q.then(function () { return root.collection(c).doc(id).collection('bukti').doc('foto').delete(); }); });
        for (var i = 0; i < ids.length; i += 400) {
          (function (potong) {
            q = q.then(function () {
              var bt = fdb.batch();
              potong.forEach(function (id) { bt.delete(root.collection(c).doc(id)); });
              return bt.commit().then(function () { n += potong.length; });
            });
          })(ids.slice(i, i + 400));
        }
        return q;
      });
    });
    p.then(function () { return root.collection('akses').doc('pembuat').delete(); })
      .then(function () { return root.collection('akses').doc('roles').delete(); }).then(function () { return root.delete(); }).then(function () {
      lupakanRoom(kode);
      dhKode = ''; dvBuka = ''; delete dvInfo[kode];
      if (lsGet('kk-room-aktif') === kode) { lsSet('kk-room-aktif', ''); muatUlang(); return; }
      DVLIST = (DVLIST || []).filter(function (r) { return r.kode !== kode; });
      tampilSemuaRoom(); muatAudit();
      note('Room ' + kode + ' dihapus (' + n + ' dokumen).');
    }).catch(function () {
      var el = $('#dhm'); if (el) { el.className = 'err'; el.textContent = 'Gagal menghapus sebagian. Cek aturan Firestore versi terbaru, lalu coba lagi.'; }
    });
  }

  /** Daftar iuran di sub-halaman Iuran; dibangun ulang tanpa menyentuh kolom isian. */
  function updIuran() {
    var box = $('#nkList');
    if (!box) return;
    var naik = (CFG.naik || []).slice().sort(function (a, c) { return a.dari < c.dari ? -1 : 1; });
    box.innerHTML = '<p style="margin:0 0 10px"><b class="mono" style="font-size:1.5em">' + rp(nominal(cur())) + '</b> <span class="sm">' + (KELOMPOK() ? 'per orang ' : '') + 'per ' + SATUAN() + '</span></p>' +
      '<p class="sm">Riwayat nominal</p>' +
      '<p class="sm">Nominal awal adalah nominal sejak room dibuat. Ketuk Koreksi kalau angkanya keliru.</p>' +
      '<div class="kv"><span>Nominal awal</span><span class="acts"><b class="mono">' + rp(CFG.base || 10000) + '</b>' +
        '<button class="btn ghost sm2" type="button" data-a="kb">Koreksi</button></span></div>' +
      naik.map(function (x) {
        return '<div class="kv"><span>Mulai ' + bln(x.dari) + '</span><span class="acts"><b class="mono">' + rp(x.nominal) + '</b>' +
          '<button class="btn ghost sm2 del" type="button" data-a="dn" data-id="' + esc(x.dari) + '">' + (armed === 'dn' + x.dari ? 'Yakin?' : 'Hapus') + '</button></span></div>';
      }).join('');
  }

  /* =========================================================
   * BAGIAN 16 · GERBANG AKSES
   * Data room (anggota, kas, klaim) baru dimuat setelah status 'ok'. Aturan sebenarnya ada di firestore.rules;
   * layar ini hanya mengarahkan pengguna, bukan sumber otorisasi.
   * Sub-bagian: 16.1 status akses dan gerbang, 16.2 persetujuan penautan akun oleh pengurus, 16.3 pengurus belum tertaut dan login Google.
   * ========================================================= */
  /* ----- BAGIAN 16.1 · Status akses dan gerbang (statusAkses, gerbang, kirimAjuan) ----- */
  function pengurusKini() { var u = auth && auth.currentUser; return !!u && (ROLES[u.uid] === 'host' || ROLES[u.uid] === 'bendahara'); }
  /** Status akses di room aktif: ok | muat | tamu | ajukan | menunggu | ditolak | ulang */
  function statusAkses() {
    var u = auth && auth.currentUser;
    if (!KODE || !db) return 'ok';              // tanpa room aktif, layar Pengaturan > Room yang berlaku
    if (!authSiap) return 'muat';
    if (!u) return 'tamu';
    if (u.uid === DEV_UID) return 'ok';
    if (!akunMuat || !rolesMuat) return 'muat';
    if (pengurusKini()) return 'ok';
    if (!AKUN) return 'ajukan';
    return { 'terverifikasi': 'ok', 'menunggu': 'menunggu', 'ditolak': 'ditolak', 'perlu-ulang': 'ulang' }[AKUN.status] || 'ajukan';
  }
  /** true = layar gerbang sudah digambar (data room jangan ditampilkan); false = lolos, data room dimuat sekali. */
  function gerbang() {
    var s = statusAkses(), v = $('#view');
    if (s === 'ok') { if (mulaiData && !dataMulai) mulaiData(); return false; }
    document.body.classList.remove('sambut');
    var u = auth && auth.currentUser, nm = esc(RNAMA || KODE);
    if (s === 'muat') { v.innerHTML = '<p class="sm">Memuat…</p>'; return true; }
    if (s === 'tamu') {
      v.innerHTML = '<div class="wrap"><div class="card"><h2>' + nm + '</h2>' +
        '<p class="sm">Masuk dengan akun Google untuk melihat kas room ini.</p>' +
        '<button class="btn gbtn" type="button" data-a="lg">' + LOGO_G + '<span>Masuk dengan Google</span></button>' +
        '<p id="gmsg" class="err"></p></div></div>';
      return true;
    }
    if (s === 'menunggu') {
      v.innerHTML = '<div class="wrap"><div class="card"><h2>' + (akunTunda ? 'Belum terkirim' : 'Menunggu persetujuan') + '</h2>' +
        '<p class="sm">' + (akunTunda ? 'Ajuanmu ke room ' + nm + ' masih tersimpan di perangkat ini dan menunggu koneksi. Sambungkan internet; halaman ini berubah sendiri setelah terkirim.'
          : 'Ajuanmu ke room ' + nm + ' sudah terkirim. Pengurus akan memeriksa datamu lalu menautkan akunmu ke daftar anggota. Halaman ini berubah sendiri setelah disetujui.') + '</p>' +
        '<p class="sm">' + esc(labelKode()) + ' yang kamu isi: <b class="mono">' + esc(AKUN.nim) + '</b></p>' +
        '<p class="sm">Ajuan tidak bisa disetujui bila ' + esc(labelKode()) + ' tidak cocok dengan daftar anggota atau sudah dipakai akun lain. Pastikan ' + esc(labelKode()) + ' milikmu ke pengurus; bila salah, batalkan lalu ajukan ulang.</p>' +
        '<button class="btn ghost" type="button" data-a="ajb">Batalkan ajuan</button>' +
        '<p id="gmsg" class="err"></p></div></div>';
      return true;
    }
    // ajukan | ditolak | ulang
    var info = s === 'ditolak' ? '<div class="alert red">Ajuanmu ditolak. Periksa ' + esc(labelKode()) + ' dan namamu, lalu ajukan ulang.</div>'
      : s === 'ulang' ? '<div class="alert red">Tautan akunmu ke anggota dicabut pengurus. Ajukan ulang bila perlu.</div>' : '';
    var nim0 = AKUN ? (AKUN.nim || '') : '', nama0 = AKUN ? (AKUN.namaAkun || '') : ((u && u.displayName) || '');
    v.innerHTML = '<div class="wrap">' + info + '<div class="card"><h2>' + nm + '</h2>' +
      '<p class="sm">Kamu masuk sebagai <b>' + esc((u && u.email) || '') + '</b>. Untuk melihat kas, tautkan akunmu ke datamu di daftar anggota. Isi ' + esc(labelKode()) + ' persis seperti yang didaftarkan pengurus. Belum punya atau belum tahu? Minta ke pengurus.' +
      /* yang belum tertaut tidak boleh membaca cfg, jadi nama label room belum tentu diketahui di sini */
      ((CFG.kodeLabel || '').trim() ? '' : ' Di room-mu namanya bisa berbeda, misalnya nomor induk atau nomor absen.') + '</p>' +
      '<input id="ajn" placeholder="Nama lengkap" maxlength="100" autocomplete="name" value="' + esc(nama0) + '">' +
      '<input id="aji" placeholder="' + esc(labelKode()) + '" aria-label="' + esc(labelKode()) + '" maxlength="30" autocomplete="off" value="' + esc(nim0) + '">' +
      '<button class="btn" type="button" data-a="ajuan">Ajukan penautan</button><p id="gmsg" class="err"></p></div></div>';
    return true;
  }
  /** Ajukan (atau ajukan ulang) penautan: status 'menunggu'. UID dan email diambil dari sesi login, bukan dari isian. */
  function kirimAjuan(btn) {
    var u = auth && auth.currentUser, g = $('#gmsg');
    if (!u || !db || !g) return;
    var nama = ($('#ajn').value || '').trim().replace(/\s+/g, ' ').slice(0, 100), nim = ($('#aji').value || '').trim();
    g.className = 'err';
    if (!nama) { g.textContent = 'Isi nama lengkapmu.'; return; }
    if (!nim) { g.textContent = 'Isi ' + labelKode() + '.'; return; }
    if (nim.length > 30) { g.textContent = labelKode() + ' maksimal 30 karakter.'; return; }
    if (!u.email) { g.textContent = 'Akun Google ini tidak punya alamat email.'; return; }
    g.className = 'sm'; g.textContent = 'Mengirim…'; btn.disabled = true;
    db.doc('akun/' + u.uid).set({ uid: u.uid, status: 'menunggu', nim: nim, namaAkun: nama, email: u.email, ts: Date.now() })
      .catch(function () {
        var g2 = $('#gmsg'); if (g2) { g2.className = 'err'; g2.textContent = 'Gagal mengirim. Cek internet, lalu coba lagi.'; }
        btn.disabled = false;
      });
  }
  /* ----- BAGIAN 16.2 · Pengurus: persetujuan penautan akun ke anggota. Aturan sebenarnya ada di firestore.rules (NIM wajib sama,
   *       tautMid dibuat bersama akun, pengurus tidak boleh menyetujui ajuannya sendiri). ----- */
  function langgananAkun() {
    unsubAkuns = db.collection('akun').onSnapshot(function (s) {
      AKUNS = s.docs.map(function (d) { return Object.assign({ id: d.id }, d.data()); });
      segarTautan();
    }, function () { AKUNS = []; });
    unsubTaut = db.collection('tautMid').onSnapshot(function (s) {
      TAUTS = {}; s.docs.forEach(function (d) { TAUTS[d.id] = d.data().uid; });
      segarTautan();
    }, function () { TAUTS = {}; });
  }
  function segarTautan() {
    if (tab === 'set' && (sub === 'tautan' || sub === 'kelola' || !sub)) fSet();
    else if (tab === 'home' && K.length) fill();   // penjelasan di kartu klaim bergantung pada siapa yang sudah tertaut
  }
  function jmlMenunggu() { return canEdit ? AKUNS.filter(function (a) { return a.status === 'menunggu'; }).length : 0; }
  function akunById(uid) { return AKUNS.filter(function (x) { return x.id === uid; })[0]; }
  function namaAnggota(mid) { var m = M.filter(function (x) { return x.id === mid; })[0]; return m ? m.nama : 'anggota dihapus'; }
  /** Riwayat (tanpa email, karena riwayat terbaca semua anggota). Gagal mencatat tidak membatalkan keputusan. */
  function catatTautan(aksi, ket, pel) {
    var lref = db.collection('log').doc();
    var p = lref.set(isiLog({ ts: Date.now(), aksi: aksi, ket: (isDev ? '[Dev] ' : '') + ket, kat: 'anggota', uid: auth.currentUser.uid }));
    catatSesudah(p, lref.id, pel);
    p.catch(function () {});
    if (isDev) audit(KODE, RNAMA, aksi, ket);
  }
  /** Kenapa sebagian anggota belum bisa menautkan akun: belum punya kode, atau kolom kodenya disembunyikan. */
  function catatanKode() {
    var n = M.filter(function (m) { return m.aktif !== false && !m.nim && !TAUTS[m.id]; }).length;
    var t = (n ? n + ' anggota belum punya ' + esc(labelKode()) + ', jadi belum bisa menautkan akun. ' : '') +
      (!kodeTampil() ? 'Kolom kode anggota sedang disembunyikan. Untuk melihat atau mengisi kode, nyalakan lewat Kelola anggota &gt; Label identitas anggota.'
        : (n ? 'Isi lewat Kelola anggota &gt; Kode anggota, lalu bagikan ke mereka.' : ''));
    return t ? '<div class="card"><p class="sm">' + t + '</p></div>' : '';
  }
  function halamanTautan() {
    var me = auth.currentUser ? auth.currentUser.uid : '';
    var cmp = function (x, y) { return String(x.namaAkun || '').localeCompare(String(y.namaAkun || ''), 'id'); };
    var menunggu = AKUNS.filter(function (a) { return a.status === 'menunggu'; }).sort(function (x, y) { return x.ts - y.ts; });
    var aktif = AKUNS.filter(function (a) { return a.status === 'terverifikasi'; }).sort(cmp);
    var lain = AKUNS.filter(function (a) { return a.status === 'ditolak' || a.status === 'perlu-ulang'; }).sort(cmp);
    var info = function (a) { return '<b>' + esc(a.namaAkun) + (a.uid === me ? ' (kamu)' : '') + '</b><br><small class="sm">' + esc(a.email) + '</small>'; };
    var sendiri = pengurusKini() && akunMuat && !(AKUN && (AKUN.status === 'terverifikasi' || AKUN.status === 'menunggu'));
    var h = (sendiri ? '<div class="card"><p class="sm">Akunmu sendiri belum tertaut ke anggota.</p><button class="btn ghost" type="button" data-go="akun">Tautkan akunku</button></div>' : '') + catatanKode() +
      '<div class="card"><h2>Ajuan menunggu</h2>' + (menunggu.length ? menunggu.map(function (a) {
      var cocok = M.filter(function (m) { return m.nim === a.nim && !TAUTS[m.id]; });
      var aksi, dipakai = M.some(function (m) { return m.nim === a.nim && TAUTS[m.id]; });
      if (a.uid === me) aksi = soloHostKini() ? panduanTunggal() : '<p class="sm">Ajuanmu sendiri harus disetujui pengurus lain (Host pembuat room tertaut otomatis saat room dibuat).</p>';
      else if (cocok.length) aksi = '<div class="row">' + cocok.map(function (m) {
        return '<button class="btn sm2" type="button" data-a="tsetuju" data-id="' + esc(a.id) + '" data-m="' + esc(m.id) + '">' +
          (armed === 'ts' + a.id + m.id ? 'Yakin tautkan?' : 'Setujui sebagai ' + esc(m.nama)) + '</button>';
      }).join('') + '</div>';
      else if (dipakai) aksi = '<p class="sm">Anggota dengan ' + esc(labelKode()) + ' <b class="mono">' + esc(a.nim) + '</b> sudah tertaut ke akun lain. Periksa daftar akun tertaut di bawah, atau tolak ajuan ini.</p>';
      else aksi = '<p class="sm">Tidak ada anggota dengan ' + esc(labelKode()) + ' <b class="mono">' + esc(a.nim) + '</b>. Periksa daftar anggota, atau tolak agar pengguna memperbaikinya dan mengajukan ulang.</p>';
      return '<div class="kv"><span>' + info(a) + '<br><small class="sm">' + esc(labelKode()) + ' diajukan: <span class="mono">' + esc(a.nim) + '</span></small></span>' +
        (a.uid === me ? '' : '<span class="acts"><button class="btn ghost sm2 del" type="button" data-a="ttolak" data-id="' + esc(a.id) + '">' + (armed === 'tt' + a.id ? 'Yakin?' : 'Tolak') + '</button></span>') +
        '</div>' + aksi;
    }).join('') : '<p class="sm">Tidak ada ajuan yang menunggu.</p>') +
      '<p class="sm">' + esc(labelKode()) + ' yang diajukan harus sama persis dengan milik anggota yang dipilih. Bila salah ketik, tolak ajuannya: pengguna memperbaiki lalu mengajukan ulang.</p></div>';
    h += '<div class="card"><h2>Akun tertaut</h2>' + (aktif.length ? aktif.map(function (a) {
      return '<div class="kv"><span>' + info(a) + '<br><small class="sm">Anggota: ' + esc(namaAnggota(a.mid)) + '</small></span>' +
        (a.uid === me ? '' : '<span class="acts"><button class="btn ghost sm2 del" type="button" data-a="tcabut" data-id="' + esc(a.id) + '">' + (armed === 'tc' + a.id ? 'Yakin cabut?' : 'Cabut') + '</button></span>') + '</div>';
    }).join('') : '<p class="sm">Belum ada akun yang tertaut.</p>') +
      '<p class="sm">Mencabut tautan membuat akun itu kehilangan akses sampai mengajukan ulang dan disetujui.</p></div>';
    if (lain.length) h += '<div class="card"><h2>Ditolak atau dicabut</h2>' + lain.map(function (a) {
      return '<div class="kv"><span>' + info(a) + '<br><small class="sm">' + (a.status === 'ditolak' ? 'Ditolak' : 'Dicabut') + ' &middot; ' + esc(labelKode()) + ' ' + esc(a.nim) + '</small></span>' +
        '<span class="acts"><button class="btn ghost sm2 del" type="button" data-a="thapus" data-id="' + esc(a.id) + '">' + (armed === 'th2' + a.id ? 'Yakin?' : 'Hapus') + '</button></span></div>';
    }).join('') + '</div>';
    return h + '<p id="tmsg" class="err"></p>';
  }
  function pesanTautan(t) { var e = $('#tmsg'); if (e) { e.className = 'err'; e.textContent = t; } }
  /** Setujui: akun -> terverifikasi + tautMid dalam SATU batch (aturan mewajibkan keduanya). */
  function setujuiAjuan(uid, mid) {
    var me = auth.currentUser.uid, a = akunById(uid), m = M.filter(function (x) { return x.id === mid; })[0];
    if (!a || !m || a.status !== 'menunggu' || uid === me) return;
    if (m.nim !== a.nim) { pesanTautan(labelKode() + ' anggota tidak sama dengan yang diajukan.'); return; }
    if (TAUTS[mid]) { pesanTautan('Anggota itu sudah tertaut ke akun lain.'); return; }
    var b = db.batch(), pel = fotoPelaku();
    b.set(db.doc('akun/' + uid), { uid: a.uid, status: 'terverifikasi', nim: a.nim, namaAkun: a.namaAkun, email: a.email, ts: a.ts, mid: mid, oleh: me });
    b.set(db.doc('tautMid/' + mid), { uid: uid, ts: Date.now(), oleh: me });
    tulis(b.commit()).then(function (ok) {
      if (ok) catatTautan('Tautkan akun anggota', a.namaAkun + ' ditautkan ke anggota ' + m.nama, pel);
      else pesanTautan('Gagal menyetujui. Mungkin anggota itu baru saja tertaut, atau izinmu tidak cukup.');
    });
  }
  function tolakAjuan(uid) {
    var me = auth.currentUser.uid, a = akunById(uid), pel = fotoPelaku();
    if (!a || a.status !== 'menunggu' || uid === me) return;
    tulis(db.doc('akun/' + uid).set({ uid: a.uid, status: 'ditolak', nim: a.nim, namaAkun: a.namaAkun, email: a.email, ts: a.ts, oleh: me })).then(function (ok) {
      if (ok) catatTautan('Tolak penautan akun', 'Ajuan ' + a.namaAkun + ' ditolak', pel);
      else pesanTautan('Gagal menolak ajuan.');
    });
  }
  /** Cabut: akun -> perlu-ulang dan tautMid dihapus dalam SATU batch. */
  function cabutTautan(uid) {
    var me = auth.currentUser.uid, a = akunById(uid);
    if (!a || a.status !== 'terverifikasi' || !a.mid || uid === me) return;
    var b = db.batch(), nama = namaAnggota(a.mid), pel = fotoPelaku();
    b.set(db.doc('akun/' + uid), { uid: a.uid, status: 'perlu-ulang', nim: a.nim, namaAkun: a.namaAkun, email: a.email, ts: a.ts, oleh: me, tsPutus: Date.now() });
    b.delete(db.doc('tautMid/' + a.mid));
    tulis(b.commit()).then(function (ok) {
      if (ok) catatTautan('Cabut tautan akun', 'Tautan ' + a.namaAkun + ' ke anggota ' + nama + ' dicabut', pel);
      else pesanTautan('Gagal mencabut tautan.');
    });
  }
  /** Bersihkan akun yang ditolak/dicabut dari daftar (aturan hanya mengizinkan hapus akun yang tidak punya mid). */
  function hapusAkunLain(uid) {
    var a = akunById(uid);
    if (!a || (a.status !== 'ditolak' && a.status !== 'perlu-ulang')) return;
    tulis(db.doc('akun/' + uid).delete()).then(function (ok) { if (!ok) pesanTautan('Gagal menghapus.'); });
  }

  /* ----- BAGIAN 16.3 · Pengurus belum tertaut dan login Google ----- */
  /** Batalkan ajuan yang masih menunggu (aturan hanya mengizinkan hapus akun yang belum tertaut). */
  /** Kartu di Pengaturan > Akun untuk pengurus (Bendahara/Host) yang akunnya belum tertaut ke anggota.
   *  Gerbang meloloskan pengurus tanpa layar ajuan, tetapi Rules mewajibkan pengurus tertaut untuk mencatat kas
   *  dan memutus klaim, jadi ajuannya diajukan dari sini. Memakai id #ajn, #aji, #gmsg dan aksi 'ajuan'/'ajb' yang sama dengan gerbang. */
  function kartuTautSaya() {
    var u = auth && auth.currentUser;
    if (!u || !KODE || !akunMuat || !pengurusKini() || (AKUN && AKUN.status === 'terverifikasi')) return '';
    var st = AKUN ? AKUN.status : '';
    if (st === 'menunggu') {
      return '<div class="card"><h2>Penautan akun</h2><p class="sm">' + (akunTunda ? 'Ajuanmu belum terkirim: menunggu koneksi.' : (soloHostKini() ? 'Ajuanmu sudah terkirim.' : 'Ajuanmu menunggu persetujuan pengurus lain.')) +
        (isDev ? '' : ' Sebelum disetujui, kamu belum bisa mencatat kas atau memutus klaim.') + '</p>' +
        (soloHostKini() ? panduanTunggal() : '') +
        '<button class="btn ghost" type="button" data-a="ajb">Batalkan ajuan</button><p id="gmsg" class="sm"></p></div>';
    }
    return '<div class="card"><h2>Tautkan akunmu ke anggota</h2>' +
      '<p class="sm">' + (st === 'ditolak' ? 'Ajuanmu ditolak. Periksa nama dan ' + esc(labelKode()) + ', lalu ajukan lagi. ' : (st === 'perlu-ulang' ? 'Tautanmu dicabut. Ajukan lagi. ' : '')) +
      'Akunmu belum tertaut ke data anggota di room ini' + (isDev ? '. Sebagai Dev kamu tetap bisa mencatat; tautan membuat akunmu dikenali sebagai anggota itu.' : ', jadi kamu belum bisa mencatat kas atau memutus klaim.') +
      ' Isi ' + esc(labelKode()) + ' persis seperti di daftar anggota.</p>' +
      '<label class="sm" for="ajn">Namamu</label><input id="ajn" autocomplete="name" placeholder="Nama lengkap">' +
      '<label class="sm" for="aji">' + esc(labelKode()) + '</label><input id="aji" inputmode="' + (kodeAngka() ? 'numeric' : 'text') + '" autocomplete="off" maxlength="30" placeholder="' + esc(labelKode()) + '">' +
      '<button class="btn" type="button" data-a="ajuan">Ajukan penautan</button><p id="gmsg" class="sm"></p>' +
      (soloHostKini() ? panduanTunggal() : '') + '</div>';
  }

  function batalAjuan() {
    var u = auth && auth.currentUser;
    if (!u || !db || !AKUN || AKUN.status !== 'menunggu') return;
    if (!window.confirm('Batalkan ajuan penautan?')) return;
    db.doc('akun/' + u.uid).delete().catch(function () {
      var g = $('#gmsg'); if (g) { g.className = 'err'; g.textContent = 'Gagal membatalkan. Coba lagi.'; }
    });
  }

  /* Satu-satunya metode login: akun Google (popup). */
  /** Buka popup Google. btn = tombol pemicu (dinonaktifkan sementara), galat(pesan) = tempat menampilkan galat ('' = tidak ada galat). */
  function loginGoogle(btn, galat) {
    if (!auth) return;
    var label = btn.innerHTML;   // simpan isi lengkap (logo + teks) supaya logo tidak hilang setelah proses
    galat(''); btn.disabled = true; btn.innerHTML = '<span>Membuka Google…</span>';
    var p = new firebase.auth.GoogleAuthProvider(); p.setCustomParameters({ prompt: 'select_account' });
    auth.signInWithPopup(p).then(tutupLogin).catch(function (x) {
      var c = x && x.code;
      galat(
        (c === 'auth/popup-closed-by-user' || c === 'auth/cancelled-popup-request') ? '' :
        c === 'auth/popup-blocked' ? 'Popup diblokir browser. Izinkan popup untuk situs ini, lalu coba lagi.' :
        c === 'auth/unauthorized-domain' ? 'Domain aplikasi belum didaftarkan di Firebase (Authentication > Settings > Authorized domains).' :
        c === 'auth/operation-not-allowed' ? 'Login Google belum diaktifkan di Firebase (Authentication > Sign-in method).' :
        c === 'auth/network-request-failed' ? 'Tidak ada koneksi internet.' : 'Gagal masuk dengan Google.');
    }).then(function () { btn.disabled = false; btn.innerHTML = label; });
  }
  $('#lgGoogle').onclick = function () { loginGoogle($('#lgGoogle'), function (m) { $('#lgErr').textContent = m; }); };

  /* =========================================================
   * BAGIAN 17 · MULAI
   * Tanggung jawab: pemuatan data awal (langganan onSnapshot, penanda muat, deteksi data basi), init() yang membuat firebase.firestore()/auth()
   *   dan merangkai alur autentikasi, lalu pendaftaran service worker. init() dipanggil sekali di akhir bagian ini.
   * Sub-bagian: 17.1 pemuatan data dan langganan, 17.2 init dan service worker.
   * ========================================================= */
  /* ----- BAGIAN 17.1 · Pemuatan data dan langganan Firestore ----- */
  function tandaiMuat() {
    if (++loaded === TOTAL_SUMBER) {
      clearTimeout(loadTimer);
      note('');
      show(); if (tab !== 'set') tabMasuk('f', tab === 'home');
    }
  }

  /** Tampilkan peringatan bila data yang terlihat masih dari simpanan HP, atau ada perubahan yang belum diterima server. */
  function cekStale() {
    var dariHP = Object.keys(dariCache).some(function (k) { return dariCache[k]; });
    var tunda = Object.keys(tundaKol).some(function (k) { return tundaKol[k]; });
    if (!dariHP && !tunda) { clearTimeout(staleTimer); staleTimer = null; $('#stale').hidden = true; return; }
    var teks = tunda ? 'Ada perubahan yang belum terkonfirmasi server. Jangan input ulang; akan terkirim sendiri saat tersambung.'
      : 'Menampilkan data yang tersimpan di HP. Belum tersambung ke server, jadi angkanya mungkin belum yang terbaru.';
    if ($('#stale').textContent !== teks) $('#stale').textContent = teks;
    if ($('#stale').hidden && !staleTimer) staleTimer = setTimeout(function () { staleTimer = null; $('#stale').hidden = false; }, 4000);
  }

  /** Langganan realtime satu koleksi. */
  function langganan(koleksi, simpanData, query) {
    var pertama = true;
    (query || db.collection(koleksi)).onSnapshot({ includeMetadataChanges: true }, function (s) {
      dariCache[koleksi] = !!s.metadata.fromCache;
      tundaKol[koleksi] = !!s.metadata.hasPendingWrites;
      cekStale();
      var ambil = function () { simpanData(s.docs.map(function (d) { return Object.assign({ id: d.id }, d.data()); })); };
      if (pertama) { pertama = false; ambil(); tandaiMuat(); return; }
      if (!s.docChanges().length) return;   // hanya status sinkron yang berubah
      ambil();
      fill();
    }, function () {
      note('Data belum bisa dimuat.', 'red');
    });
  }

  /* ----- BAGIAN 17.2 · init() dan pendaftaran service worker ----- */
  function init() {
    applyTema();
    lensGeser('#nav', 'nav'); lensGeser('#modebar', 'seg');
    applyUkuran();
    applyHemat();
    renderNav();
    $('#view').innerHTML = '<p class="sm">Memuat…</p>';

    var dariUrl = '';
    try { dariUrl = normKode(new URLSearchParams(location.search).get('r')); } catch (e) {}
    KODE = kodeSah(dariUrl) ? dariUrl : normKode(lsGet('kk-room-aktif'));
    if (!kodeSah(KODE)) KODE = '';
    if (KODE && dariUrl === KODE) lsSet('kk-room-aktif', KODE);

    try {
      firebase.initializeApp(FIREBASE_CONFIG);
      fdb = firebase.firestore();
      auth = firebase.auth();
      fdb.enablePersistence({ synchronizeTabs: true }).catch(function () {});   // data tetap terbaca saat sinyal buruk
    } catch (e) {
      fdb = null;
    }

    if (!fdb) {
      $('#role').textContent = 'Tamu';
      $('#view').innerHTML = '<div class="alert red">Koneksi ke server gagal. Cek internet lalu muat ulang.</div>';
      return;
    }

    db = KODE ? ruang(KODE) : null;
    var rn = daftarRoom().filter(function (r) { return r.kode === KODE; })[0];
    if (rn) { RNAMA = rn.nama; $('#ttl').textContent = RNAMA; }

    auth.onAuthStateChanged(function (u) {
      authSiap = true;
      // ganti akun atau keluar setelah data dimuat: muat ulang halaman agar tidak ada data/langganan akun sebelumnya yang tersisa
      var uidBaru = u ? u.uid : '';
      if (uidSebelum !== null && uidBaru !== uidSebelum && (dataMulai || roomMulai)) { muatUlang(); return; }
      uidSebelum = uidBaru;
      if (unsubRoles) { unsubRoles(); unsubRoles = null; }
      if (unsubAkun) { unsubAkun(); unsubAkun = null; }
      ROLES = {}; AKUN = null; akunTunda = false; akunMuat = false; rolesMuat = false;
      if (u && db) {
        if (mulaiRoomDoc) mulaiRoomDoc();
        unsubRoles = db.doc('akses/roles').onSnapshot(function (s) {
          ROLES = s.exists ? s.data() : {}; rolesMuat = true;
          terapkanPeran();
        }, function () { ROLES = {}; rolesMuat = true; terapkanPeran(); });   // bukan anggota/pengurus: tidak boleh membaca peran
        // includeMetadataChanges: ajuan yang masih tertahan di perangkat tidak boleh tampil sebagai "sudah terkirim"
        var akunLama = null;
        unsubAkun = db.doc('akun/' + u.uid).onSnapshot({ includeMetadataChanges: true }, function (s) {
          var d = s.exists ? s.data() : null, tunda = !!(d && s.metadata.hasPendingWrites), tanda = JSON.stringify([d, tunda]);
          if (akunMuat && tanda === akunLama) return;
          akunLama = tanda; AKUN = d; akunTunda = tunda; akunMuat = true;
          terapkanPeran();
        }, function () { AKUN = null; akunTunda = false; akunMuat = true; terapkanPeran(); });
      }
      terapkanPeran();
    });

    if (!KODE) { tab = 'set'; sub = 'room'; show(); return; }

    // Dokumen room hanya bisa dibaca pengguna yang sudah login, jadi langganannya dimulai setelah login (mulaiRoomDoc).
    mulaiRoomDoc = function () {
    if (roomMulai) return; roomMulai = true;
    fdb.collection('groups').doc(KODE).onSnapshot(function (s) {
      if (s.exists) {
        RNAMA = s.data().nama || KODE;
        $('#ttl').textContent = RNAMA;
        simpanRoom(KODE, RNAMA);
      } else if (!s.metadata.fromCache) {
        pesanRoom = 'Room ' + KODE + ' tidak ditemukan. Periksa kodenya.';
        lupakanRoom(KODE); lsSet('kk-room-aktif', '');
        KODE = ''; db = null; RNAMA = ''; $('#ttl').textContent = 'Kaskita';
        openSet('room');
      }
    }, function () {});
    };

    // Data room (anggota, kas, klaim, dst.) hanya dimuat sekali, setelah gerbang() menyatakan akun berhak (mulaiData).
    mulaiData = function () {
    if (dataMulai) return; dataMulai = true;
    loadTimer = setTimeout(function () {
      note('Data belum terjangkau, mungkin belum yang terbaru.');
    }, 10000);

    langganan('members', function (a) { M = a; });
    langganan('pay', function (a) { P = a; });
    langganan('exp', function (a) { X = a; });
    langganan('log', function (a) { LOG = a; pangkasPelaku(); }, db.collection('log').orderBy('ts', 'desc').limit(100));
    opPulihkan();   // konteks operasi yang belum terkonfirmasi (tanpa kirim ulang otomatis)

    var cfgPertama = true;
    db.doc('cfg/main').onSnapshot(function (s) {
      var sebelum = labelKode() + kodeTampil();
      if (s.exists) CFG = s.data();
      if (cfgPertama) { cfgPertama = false; tandaiMuat(); }
      else if (tab === 'anggota' && sebelum !== labelKode() + kodeTampil()) { keepEd(); show(); }   // kerangka tab (cari, urutkan) ikut berubah
      else { fill(); }
    }, function () {
      if (cfgPertama) { cfgPertama = false; tandaiMuat(); }
    });
    var fiturPertama = true;
    db.doc('cfg/fitur').onSnapshot(function (s) {
      FITUR = s.exists ? s.data() : null;
      if (fiturPertama) { fiturPertama = false; tandaiMuat(); return; }
      if (tab === 'set') { if (!sub) fSet(); } else { iSel = ''; show(); }
    }, function () {
      if (fiturPertama) { fiturPertama = false; tandaiMuat(); }
    });
    ['iur', 'ipay', 'iexp'].forEach(function (c) {
      var pertama = true, simpanData = function (a) { if (c === 'iur') IUR = a; else if (c === 'ipay') IP = a; else IX = a; };
      db.collection(c).onSnapshot(function (sn) {
        var ambil = function () { simpanData(sn.docs.map(function (d) { return Object.assign({ id: d.id }, d.data()); })); };
        if (pertama) { pertama = false; ambil(); IBMUAT[c] = true; if (mode() === 'iuran' || tab === 'anggota') fill(); return; }
        if (!sn.docChanges().length) return;
        ambil();
        if (mode() === 'iuran' || tab === 'anggota') fill();
      }, function () { IBMUAT[c] = true; if (mode() === 'iuran') fill(); });   // aturan lama belum mengenal koleksi ini: tampil kosong
    });
    var klaimPertama = true;
    // Rules: hanya pengurus/Dev yang boleh membaca semua klaim; anggota hanya klaim miliknya (query wajib difilter uid)
    var qKlaim = (pengurusKini() || isDev) ? db.collection('klaim') : db.collection('klaim').where('uid', '==', auth.currentUser.uid);
    var klaimLama = '';
    // includeMetadataChanges: klaim yang masih tertahan di perangkat tidak boleh tampil sebagai sudah sampai ke bendahara
    qKlaim.onSnapshot({ includeMetadataChanges: true }, function (sn) {
      K = sn.docs.map(function (d) { return Object.assign({ id: d.id }, d.data(), { tunda: !!(d.metadata && d.metadata.hasPendingWrites) }); })
        .filter(function (x) { return x.status === 'pending'; });
      var tanda = K.map(function (x) { return x.id + x.ts + x.tunda; }).join('|'), sama = tanda === klaimLama;
      klaimLama = tanda;
      if (klaimPertama) { klaimPertama = false; if (tab === 'home') fill(); return; }
      if (sama && !sn.docChanges().length) return;
      if (tab === 'home') fill();
    }, function () { K = []; });   // aturan lama belum mengenal koleksi ini: tampil kosong
    if (pengurusKini() || isDev) fdb.collection('groups').doc(KODE).collection('klaimArsip').orderBy('putus', 'desc').limit(100).onSnapshot(function (sn) {
      AR = {}; sn.docs.forEach(function (d) { AR[d.id] = d.data(); });
      if (tab === 'laporan' && sn.docChanges().length) fill();
    }, function () { AR = {}; });   // bukan pengurus atau aturan belum dipasang: tanpa tombol bukti
    $('#view').addEventListener('input', function (e) {
      if (e.target.id === 'kj') {
        kForm.j = e.target.value;
        var kk = $('#kkirim'); if (kk) kk.disabled = !(kForm.foto && num(kForm.j));
      } else if (e.target.id === 'kt') kForm.t = e.target.value;
    });
    $('#view').addEventListener('change', function (e) {
      if (e.target.id !== 'kf' || !e.target.files || !e.target.files[0]) return;
      var inf = $('#kfinfo'); if (inf) inf.textContent = 'Memproses foto\u2026';
      kompresFoto(e.target.files[0], function (d) {
        if (!d) { kForm.foto = ''; kForm.info = 'Foto tidak bisa diproses atau terlalu besar. Coba foto lain.'; }
        else { kForm.foto = d; kForm.info = 'Foto terlampir (' + Math.round(d.length * 0.75 / 1024) + ' KB).'; }
        var i2 = $('#kfinfo'); if (i2) i2.textContent = kForm.info;
        var kk = $('#kkirim'); if (kk) kk.disabled = !(kForm.foto && num(kForm.j || String(akuAnggota() ? tagihanPer(akuAnggota(), cur()) : nominal(cur()))));
      });
    });
    db.doc('cfg/bayar').onSnapshot(function (s) {
      BAYAR = s.exists ? s.data() : null;
      if (!cfgPertama) { if (tab === 'set' && sub === 'bayar') fSet(); else fill(); }
    }, function () {});
    };
  }

  init();

  /* Service worker (agar bisa dipasang sebagai PWA/APK). Strategi pembaruan: lihat komentar di sw.js.
     Versi baru dipasang atomik lalu MENUNGGU; banner muncul bila ada yang menunggu. Tombol banner meminta versi itu aktif sekarang
     (halaman dimuat ulang setelah pergantian). Tanpa menekan banner, versi baru aktif sendiri setelah semua tab versi lama ditutup. */
  if ('serviceWorker' in navigator) {
    var adaKontrol = !!navigator.serviceWorker.controller, sedangGanti = false, bannerBaru = function () { var u = $('#upd'); if (u) u.hidden = false; };
    var cekMenunggu = function (reg) { if (reg && reg.waiting && navigator.serviceWorker.controller) bannerBaru(); };
    var pantauSW = function (reg) {
      cekMenunggu(reg);
      reg.addEventListener('updatefound', function () {
        var w = reg.installing;
        if (w) w.addEventListener('statechange', function () { if (w.state === 'installed') cekMenunggu(reg); });
      });
    };
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('sw.js').then(pantauSW).catch(function () {});
    });
    /* Peralihan dari service worker lama (strategi lama masih memberi kabar lewat pesan 'baru'). */
    navigator.serviceWorker.addEventListener('message', function (e) { if (e.data && e.data.t === 'baru') bannerBaru(); });
    navigator.serviceWorker.addEventListener('controllerchange', function () {
      if (sedangGanti) { location.reload(); return; }   // pergantian atas permintaan pengguna: muat ulang tepat satu kali
      if (adaKontrol) bannerBaru();                      // pergantian dari tab lain: tab ini tetap utuh, hanya diberi banner
      adaKontrol = true;
    });
    document.addEventListener('click', function (e) {
      if (!e.target || e.target.id !== 'updBtn') return;
      navigator.serviceWorker.getRegistration().then(function (reg) {
        if (reg && reg.waiting) { sedangGanti = true; reg.waiting.postMessage({ t: 'aktifkan' }); } else location.reload();
      }, function () { location.reload(); });
    });
    /* Saat aplikasi dibuka kembali, minta peramban memeriksa sw.js baru dan tampilkan banner bila sudah ada yang menunggu. */
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) return;
      navigator.serviceWorker.getRegistration().then(function (reg) { if (reg) { cekMenunggu(reg); reg.update().catch(function () {}); } }).catch(function () {});
    });
  }
})();
