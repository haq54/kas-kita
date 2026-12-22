/* =========================================================
 * iuran.js · Rumus iuran Kaskita (Tahap C)
 * FUNGSI MURNI: tidak membaca CFG/state global, tidak menyentuh DOM, Firebase, maupun jam. Semua masukan lewat parameter
 * (cfg = pengaturan room, m = anggota, P = pembayaran, X = transaksi lain, skrg = kunci periode berjalan), sehingga bisa diuji di Node.
 * Dimuat dengan <script defer> SEBELUM app.js (app.js membungkusnya; tanda tangan fungsi di app.js tidak berubah).
 * Di browser: window.KaskitaIuran. Di Node: module.exports.
 * Rumus dipindah apa adanya dari app.js BAGIAN 3.1 dan 5; ubah perilaku hanya lewat keputusan terpisah.
 * Nomor ?v= di index.html, SHELL di sw.js, dan nama cache V dinaikkan bersama app.js.
 * ========================================================= */
(function (root) {
  'use strict';

  var pad2 = function (n) { return String(n).padStart(2, '0'); };
  var tglUTC = function (s) { var p = s.split('-').map(Number); return new Date(Date.UTC(p[0], p[1] - 1, p[2])); };
  var strUTC = function (d) { return d.getUTCFullYear() + '-' + pad2(d.getUTCMonth() + 1) + '-' + pad2(d.getUTCDate()); };
  var tambahHari = function (s, n) { var d = tglUTC(s); d.setUTCDate(d.getUTCDate() + n); return strUTC(d); };
  var sum = function (arr, fn) {
    return arr.reduce(function (t, x) { return t + (fn(x) || 0); }, 0);
  };
  var jml = function (x) { return x.jumlah; };

  /** Kunci periode sesudah b (minggu: +7 hari, bulan: bulan berikutnya tanpa lompatan akhir bulan). */
  var nextKey = function (cfg, b) {
    if (cfg.periode === 'minggu') return tambahHari(b, 7);
    var p = b.split('-').map(Number), y = p[0], m = p[1] + 1;
    if (m > 12) { m = 1; y++; }
    return y + '-' + pad2(m);
  };

  /** Daftar bulan 'YYYY-MM' dari a sampai b (inklusif); bila a berupa tanggal (minggu) daftar Senin tiap 7 hari. */
  function rentangBulan(a, b) {
    if (a.length > 7) { var w = [], d = a; while (d <= b) { w.push(d); d = tambahHari(d, 7); } return w; }
    var r = [], p = a.split('-').map(Number), e = b.split('-').map(Number);
    var y = p[0], m = p[1];
    while (y < e[0] || (y === e[0] && m <= e[1])) {
      r.push(y + '-' + pad2(m));
      if (++m > 12) { m = 1; y++; }
    }
    return r;
  }

  /** Nominal iuran yang berlaku pada periode b. */
  function nominal(cfg, b) {
    var n = cfg.base || 10000;
    (cfg.naik || []).slice()
      .sort(function (a, c) { return a.dari < c.dari ? -1 : 1; })
      .forEach(function (x) { if (x.dari <= b) n = x.nominal; });
    return n;
  }

  /** Jumlah orang yang berlaku pada periode b. m.jumlah = [{ dari, n }]. Selalu minimal 1; bukan room kelompok = 1. */
  function jumlahPada(cfg, m, b) {
    if (cfg.tipeAnggota !== 'kelompok') return 1;
    var l = (m.jumlah || []).slice().sort(function (a, c) { return a.dari < c.dari ? -1 : 1; });
    var n = l.length ? l[0].n : 1;
    l.forEach(function (x) { if (x.dari <= b) n = x.n; });
    return Math.max(1, n || 1);
  }

  function tagihanPer(cfg, m, b) { return nominal(cfg, b) * jumlahPada(cfg, m, b); }

  /**
   * 'mulai' yang dipakai menghitung. Room mingguan yang pernah menyimpan 'mulai' berformat bulan (anggota Host sebelum 2026-12-22)
   * dibaca sebagai Senin dari minggu anggota itu dibuat (ts); bila ts tidak ada atau beda bulan, Senin pertama bulan itu.
   * Hanya cara membaca: data tersimpan tidak diubah.
   */
  function mulaiEfektif(cfg, m) {
    if (cfg.periode !== 'minggu' || !/^[0-9]{4}-[0-9]{2}$/.test(m.mulai || '')) return m.mulai;
    var t = m.ts ? new Date(m.ts) : null;
    var s = t ? t.getFullYear() + '-' + pad2(t.getMonth() + 1) + '-' + pad2(t.getDate()) : '';
    var dibuat = s.slice(0, 7) === m.mulai;
    if (!dibuat) s = m.mulai + '-01';
    var hari = (tglUTC(s).getUTCDay() + 6) % 7;   // 0 = Senin
    return tambahHari(s, dibuat ? -hari : (7 - hari) % 7);
  }

  /**
   * Hitung satu anggota. Setiap pembayaran (urut tanggal) mengisi periode paling lama dulu (FIFO):
   * tunggakan -> periode berjalan -> periode depan (baris fut). Sisa yang kurang dari satu periode
   * menjadi cicilan periode berikutnya. Anggota nonaktif tidak punya periode depan: lebihnya milik kas.
   * P = semua pembayaran, X = semua transaksi lain (kind 'kembali' mengurangi), skrg = kunci periode berjalan.
   */
  function hitung(cfg, m, P, X, skrg) {
    var nonaktif = m.aktif === false;
    var akhir = (nonaktif && m.selesai && m.selesai < skrg) ? m.selesai : skrg;
    var mulai = mulaiEfektif(cfg, m);
    var bulan = (mulai && mulai <= akhir) ? rentangBulan(mulai, akhir) : [];

    var pays = P.filter(function (p) { return p.mid === m.id; }).sort(function (x, y) {
      return String(x.tgl || '').localeCompare(String(y.tgl || '')) || ((x.ts || 0) - (y.ts || 0));
    });
    var bayar = sum(pays, jml)
              - sum(X.filter(function (x) { return x.mid === m.id && x.kind === 'kembali'; }), jml);

    var rows = bulan.map(function (b) { return { b: b, n: tagihanPer(cfg, m, b), c: 0, tg: [], fut: false }; });
    if (!nonaktif) {
      var tot = sum(rows, function (r) { return r.n; });
      var nb = rows.length ? nextKey(cfg, rows[rows.length - 1].b) : (mulai || skrg), guard = 600;
      while (tot < bayar && guard-- > 0) {
        var r0 = { b: nb, n: tagihanPer(cfg, m, nb), c: 0, tg: [], fut: nb > skrg };
        rows.push(r0); tot += r0.n; nb = nextKey(cfg, nb);
      }
    }

    var rem = Math.max(0, bayar), ri = 0, alok = [];
    pays.forEach(function (p) {
      var take = Math.min(p.jumlah, rem); rem -= take;
      while (take > 0 && ri < rows.length) {
        var r = rows[ri], room = r.n - r.c;
        if (room <= 0) { ri++; continue; }
        var a = Math.min(room, take);
        r.c += a; take -= a;
        if (r.tg.indexOf(p.tgl) < 0) r.tg.push(p.tgl);
        alok.push({ b: r.b, a: a, tgl: p.tgl });
        if (r.c >= r.n) ri++;
      }
    });

    var kini = rows.filter(function (r) { return !r.fut; });
    var tagih = sum(kini, function (r) { return r.n; });
    var terbayarKini = sum(kini, function (r) { return r.c; });
    var terakhir = kini[kini.length - 1];
    var sd = '';
    rows.forEach(function (r) { if (r.fut && r.c >= r.n && r.c > 0) sd = r.b; });
    var kurang = Math.max(0, tagih - terbayarKini);
    return {
      rows: rows,
      alok: alok,
      paid: bayar,
      tagih: tagih,
      kurang: kurang,
      kredit: Math.max(0, bayar - sum(rows, function (r) { return r.c; })),   // lebihan yang tak punya periode (nonaktif)
      dimuka: sum(rows.filter(function (r) { return r.fut; }), function (r) { return r.c; }),
      sd: sd,
      st: kurang === 0 ? 'lunas' : (terakhir && terakhir.c > 0 ? 'kurang' : 'belum')
    };
  }

  var api = { pad2: pad2, tglUTC: tglUTC, strUTC: strUTC, tambahHari: tambahHari, sum: sum, nextKey: nextKey, rentangBulan: rentangBulan,
              nominal: nominal, jumlahPada: jumlahPada, tagihanPer: tagihanPer, mulaiEfektif: mulaiEfektif, hitung: hitung };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.KaskitaIuran = api;
})(typeof window !== 'undefined' ? window : this);
