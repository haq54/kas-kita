/* =========================================================
 * kode.js · Kode Anggota dan pengurai impor Kaskita (Tahap D)
 * FUNGSI MURNI: tidak membaca CFG/state global, DOM, maupun Firebase. Pengaturan room masuk lewat parameter cfg
 * (kodeLabel, kodeTampil, kodeJenis, kodeDigit, tipeAnggota). Sumber acak bisa disuntikkan (rand32) supaya hasil bisa diuji;
 * bawaannya crypto.getRandomValues. Dimuat dengan <script defer> SEBELUM app.js; app.js membungkusnya (tanda tangan lama tidak berubah).
 * Di browser: window.KaskitaKode. Di Node: module.exports.
 * Isi: aturan Kode Anggota (jenis, digit, validasi), pembuat kode acak, bacaJumlah, parseImpor. Dipindah apa adanya dari app.js BAGIAN 3.2, 3.3, 5.2, 9.5.
 * Nomor ?v= di index.html, SHELL di sw.js, dan nama cache V dinaikkan bersama app.js.
 * ========================================================= */
(function (root) {
  'use strict';

  var PANJANG_KODE_BAWAAN = 5;
  function labelKode(cfg) { return (cfg.kodeLabel || '').trim() || 'Kode Anggota'; }
  function kodeTampil(cfg) { return cfg.kodeTampil !== false; }
  function kodeJenis(cfg) { return ['angka', 'huruf-angka', 'huruf'].indexOf(cfg.kodeJenis) > -1 ? cfg.kodeJenis : 'angka'; }
  function kodeDigit(cfg) { return cfg.kodeDigit > 0 ? cfg.kodeDigit : 0; }
  /** Pemeriksaan kode terhadap aturan room. Mengembalikan teks masalah, atau '' bila sesuai (kode kosong tidak diperiksa di sini). */
  function cekKode(cfg, kode) {
    if (!kode) return '';
    var j = kodeJenis(cfg), d = kodeDigit(cfg), p = [];
    if (d && kode.length !== d) p.push('harus ' + d + (j === 'angka' ? ' digit' : ' karakter'));
    if (j === 'angka' && !/^[0-9]+$/.test(kode)) p.push('hanya boleh angka');
    else if (j === 'huruf' && !/^[A-Za-z]+$/.test(kode)) p.push('hanya boleh huruf');
    else if (j === 'huruf-angka' && !/^[A-Za-z0-9]+$/.test(kode)) p.push('hanya boleh huruf dan angka');
    return p.length ? labelKode(cfg) + ' ' + p.join(' dan ') : '';
  }

  /* Kode acak: jenis dan jumlah digit mengikuti cfg. Panjang 5 hanyalah NILAI BAWAAN saat jumlah digit dikosongkan; bukan batas minimum.
   * Huruf besar saja, tanpa karakter yang mudah tertukar (I, L, O, 0, 1). */
  function panjangKodeAcak(cfg) { return kodeDigit(cfg) || PANJANG_KODE_BAWAAN; }
  function hurufKodeAcak(cfg) {
    var j = kodeJenis(cfg);
    return j === 'angka' ? '0123456789' : j === 'huruf' ? 'ABCDEFGHJKMNPQRSTUVWXYZ' : 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  }
  /** Bilangan 32-bit acak dari crypto (bawaan). */
  function rand32Crypto() { var a = new Uint32Array(1); crypto.getRandomValues(a); return a[0]; }
  /** Indeks acak seragam 0..n-1 (tanpa bias modulo). rand32 opsional: fungsi yang mengembalikan bilangan 32-bit tak bertanda. */
  function acakIndeks(n, rand32) {
    var r = rand32 || rand32Crypto, batas = Math.floor(4294967296 / n) * n, v;
    do { v = r(); } while (v >= batas);
    return v % n;
  }
  /** Buat `butuh` kode unik yang belum ada di `dipakai` (objek kode -> 1). Hasil: { kode: [...] } atau { err: 'teks' }. */
  function buatKodeBanyak(cfg, dipakai, butuh, rand32) {
    var huruf = hurufKodeAcak(cfg), p = panjangKodeAcak(cfg), ruang = Math.pow(huruf.length, p), n = Object.keys(dipakai).length;
    if (ruang - n < butuh) {
      return { err: 'Kode ' + p + (kodeJenis(cfg) === 'angka' ? ' digit' : ' karakter') + ' hanya menyediakan sekitar ' + Math.max(0, Math.floor(ruang - n)) +
        ' kemungkinan lagi, kurang untuk ' + butuh + ' anggota. Tambah jumlah digit di Label identitas anggota.' };
    }
    var hasil = [], pakai = Object.assign({}, dipakai), coba = 0;
    while (hasil.length < butuh) {
      var k = '';
      for (var i = 0; i < p; i++) k += huruf.charAt(acakIndeks(huruf.length, rand32));
      if (pakai[k]) { if (++coba > 5000 + butuh * 50) return { err: 'Gagal membuat kode unik. Tambah jumlah digit di Label identitas anggota.' }; continue; }
      pakai[k] = 1; hasil.push(k);
    }
    return { kode: hasil };
  }

  /** Jumlah orang dari teks (1..99999), selain itu 0. */
  function bacaJumlah(v) { v = String(v || '').trim(); var n = /^\d{1,5}$/.test(v) ? parseInt(v, 10) : 0; return n >= 1 ? n : 0; }

  /** Pengurai teks impor massal: satu baris = satu anggota. Hasil: [{ nama, nim, orang? }]. Room kelompok: "Nama, [kode,] jumlah orang". */
  function parseImpor(cfg, teks) {
    return teks.split(/\r?\n/)
      .map(function (l) { return l.trim(); })
      .filter(Boolean)
      .map(function (l) {
        l = l.replace(/^\d{1,3}[.)]\s+/, '');                 // buang nomor urut
        if ((cfg.tipeAnggota === 'kelompok')) {                                     // format: Nama kelompok, jumlah orang
          var g = l.match(/^(.*?)\s*[\t,;|]\s*(\d+)\s*$/), nk = (g ? g[1] : l), kk = '';
          nk = nk.replace(/[\s,;|]+$/, '');                    // kolom kode dikosongkan ("Kelas A, , 34") meninggalkan koma di akhir nama
          if (kodeTampil(cfg)) {                                 // kode opsional di antara nama dan jumlah: "Kelas A, K7M2, 30"
            var pc = nk.match(/^(.*?)\s*[\t,;|]\s*([^\t,;|]+?)\s*$/);
            if (pc && pc[2].length <= 30) { nk = pc[1]; kk = pc[2].trim(); }
          }
          return { nama: nk.replace(/\s+/g, ' ').trim(), nim: kk, orang: g ? bacaJumlah(g[2]) : 0 };
        }
        var nim = '', sisa = l, huruf = kodeTampil(cfg) && kodeJenis(cfg) === 'huruf', cocok = huruf ? null : l.match(/\d{5,}/);
        if (huruf) {
          // jenis kode "huruf saja": kode hanya diambil bila dipisah koma, tab, titik koma, atau garis tegak di akhir baris
          var hk = l.match(/[\t,;|]\s*([A-Za-z]+)\s*$/);
          if (hk) { nim = hk[1]; sisa = l.slice(0, l.length - hk[0].length); }
        }
        else if (cocok) { nim = cocok[0]; sisa = l.replace(nim, ''); }
        else if (kodeTampil(cfg) && kodeJenis(cfg) === 'angka' && l.match(/[A-Za-z.](\d+)$/)) {
          // jenis kode "angka saja": angka yang menempel di nama (Putri3333) diambil sebagai kode, hurufnya tetap nama
          nim = l.match(/(\d+)$/)[1]; sisa = l.slice(0, l.length - nim.length);
        }
        else if (kodeTampil(cfg)) {
          // kode pendek di akhir baris: setelah tab/koma, setelah spasi (2111, A-12), atau menempel di nama (Haha3333)
          var akhir = l.match(/[\t,;|]\s*([^\t,;|]*\d[^\t,;|]*)$/) || l.match(/\s([^\s,;|]*\d[^\s,;|]*)$/) || l.match(/[a-z.](\d{3,})$/i);
          if (akhir && akhir[1].trim().length <= 30) { nim = akhir[1].trim(); sisa = l.slice(0, l.length - akhir[1].length); }
          else if (kodeJenis(cfg) === 'huruf-angka') {
            // kode huruf-angka yang kebetulan tanpa digit (AB, KMPQR): hanya diambil bila dipisah koma, tab, titik koma, atau garis tegak
            var hk2 = l.match(/[\t,;|]\s*([A-Za-z]+)\s*$/);
            if (hk2) { nim = hk2[1]; sisa = l.slice(0, l.length - hk2[0].length); }
          }
        }
        var nama = sisa
          .replace(/[\t,;|]+/g, ' ')
          .replace(/\s[-–:](\s|$)/g, ' ')
          .replace(/\s+/g, ' ').trim().toLowerCase()
          .replace(/(^|[\s-])\S/g, function (s) { return s.toUpperCase(); });
        return { nama: nama, nim: nim };
      });
    }

  var api = { labelKode: labelKode, kodeTampil: kodeTampil, kodeJenis: kodeJenis, kodeDigit: kodeDigit, cekKode: cekKode,
              panjangKodeAcak: panjangKodeAcak, hurufKodeAcak: hurufKodeAcak, acakIndeks: acakIndeks, buatKodeBanyak: buatKodeBanyak,
              bacaJumlah: bacaJumlah, parseImpor: parseImpor };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.KaskitaKode = api;
})(typeof window !== 'undefined' ? window : this);
