/* Rekap periode: tiga penanda (hijau, hitam, biru), saldo tidak terhitung dua kali, dan tidak terpotong di layar HP. */
const { BASE, cek, selesai, tenang, buka } = require('../helpers');
const IU = require('../../iuran.js');
const LP = require('../../laporan.js');

const cfg = { periode: 'minggu', base: 10000 };
const M1 = '2026-12-07', M2 = '2026-12-14', M3 = '2026-12-21';
const rp = (n) => (n < 0 ? '-' : '') + 'Rp' + Math.abs(n).toLocaleString('id-ID');
/** Jalankan rumus iuran asli lalu render; skrg = minggu berjalan. Mengembalikan { minggu: {masuk, saldo} }. */
function rekap(bayar, skrg, mulai) {
  const P = bayar.map(([mid, tgl, jumlah], i) => ({ mid, tgl, jumlah, ts: i }));
  const ids = [...new Set(P.map((p) => p.mid))];
  const D = ids.map((id) => IU.hitung(cfg, { id, mulai: mulai || M1 }, P, [], skrg));
  const senin = (s) => { const d = IU.tglUTC(s); d.setUTCDate(d.getUTCDate() - (d.getUTCDay() + 6) % 7); return IU.strUTC(d); };
  const h = LP.html({ P, X: [], D, LOG: [], lf: '', skrg, minggu: true, satuan: 'minggu', kunci: (s) => senin(s), bln: (k) => '[' + k + ']', rp, sum: IU.sum, jml: (x) => x.jumlah, kategori: () => '', barisRiwayat: () => '' });
  const out = {};
  h.slice(0, h.indexOf('</table>')).split('<tr').slice(2).forEach((r) => {
    const td = r.split('<td').slice(1);
    const teks = (x) => '<td' + x;
    const k = (r.match(/\[([\d-]+)\]/) || [])[1];
    const ambil = (re) => (td[1].match(re) || [])[1];
    out[k] = { kini: ambil(/class="n-kini"[^>]*>([^<]*)</), fwd: ambil(/class="n-muka"[^>]*>([^<]*)</), lalu: ambil(/class="n-muka lalu"[^>]*>([^<]*)</),
      garis: /garis-muka/.test(td[1]), saldo: teks(td[3]).replace(/<[^>]+>/g, '') };
  });
  return out;
}

(async () => {
  let r = rekap([['a', M1, 10000]], M1);
  cek('S1 hanya tepat waktu: hijau saja', r[M1].kini === 'Rp10.000' && !r[M1].fwd && !r[M1].lalu && !r[M1].garis && r[M1].saldo === 'Rp10.000', JSON.stringify(r));
  r = rekap([['a', M1, 10000]], M1, M2);
  cek('S2 hanya di muka: hitam di minggu uang diterima, tanpa "Rp0" hijau', r[M1].fwd === 'Rp10.000' && !r[M1].kini && r[M1].saldo === 'Rp10.000', JSON.stringify(r));
  r = rekap([['a', M1, 20000]], M1);
  cek('S3 tepat waktu + di muka di minggu yang sama: hijau dan hitam', r[M1].kini === 'Rp10.000' && r[M1].fwd === 'Rp10.000' && r[M1].saldo === 'Rp20.000', JSON.stringify(r));
  cek('S4 periode tujuan belum tiba: hanya garis biru, tanpa nominal', r[M2].garis && !r[M2].kini && !r[M2].fwd && !r[M2].lalu, JSON.stringify(r[M2]));
  r = rekap([['a', M1, 20000], ['b', M2, 10000]], M2);
  cek('S5 periode tujuan tiba, campur dengan pembayar lain: garis biru tetap ada di samping hijau, tanpa nominal lama', !r[M2].lalu && r[M2].kini === 'Rp10.000' && !r[M2].fwd && r[M2].garis, JSON.stringify(r[M2]));
  cek('S7 saldo tidak bertambah dua kali saat periode tujuan tiba', r[M1].saldo === 'Rp20.000' && r[M2].saldo === 'Rp30.000', r[M1].saldo + ' -> ' + r[M2].saldo);
  r = rekap([['a', M1, 30000]], M3);
  cek('S7b tiga minggu dari satu pembayaran: saldo tetap Rp30.000', [M1, M2, M3].every((k) => r[k].saldo === 'Rp30.000') && [M2, M3].every((k) => r[k].garis && !r[k].kini && !r[k].fwd && !r[k].lalu), JSON.stringify(r));
  r = rekap([['a', M1, 30000]], M1);
  cek('S7c Masuk yang tampil = tambahan saldo (hijau + hitam)', r[M1].kini === 'Rp10.000' && r[M1].fwd === 'Rp20.000' && r[M1].saldo === 'Rp30.000', JSON.stringify(r));

  // S9 (regresi dari tampilan nyata): Rp30.000 di minggu 1 dengan iuran Rp5.000, lalu minggu 2 menerima uang hijau dan hitam dari orang lain
  const c5 = { periode: cfg.periode, base: cfg.base };
  cfg.base = 5000;
  r = rekap([['a', M1, 30000], ['b', M2, 600000]], M2);
  Object.assign(cfg, c5);
  cek('S9 minggu 1: hijau Rp5.000 + hitam Rp25.000, tanpa garis', r[M1].kini === 'Rp5.000' && r[M1].fwd === 'Rp25.000' && !r[M1].garis, JSON.stringify(r[M1]));
  cek('S9b minggu 2: garis biru tetap muncul walau ada hijau dan hitam', r[M2].garis && !!r[M2].kini && !!r[M2].fwd, JSON.stringify(r[M2]));
  cek('S9c saldo tidak dihitung dua kali', r[M1].saldo === 'Rp30.000' && r[M2].saldo === 'Rp630.000', r[M1].saldo + ' -> ' + r[M2].saldo);

  // S6: nominal besar di aplikasi sungguhan, semua gaya dan ukuran teks "Besar"
  const { br, ctx } = await buka();
  const p = await ctx.newPage(), errs = [];
  p.on('pageerror', (e) => errs.push(String(e)));
  await p.addInitScript(() => { sessionStorage.setItem('__uid', 'uHost'); });
  await p.goto(BASE);
  await tenang(p);
  await p.fill('#rn', 'Room Besar'); await p.selectOption('#rp', 'minggu'); await p.selectOption('#rta', 'individu'); await p.fill('#rb', '999000000');
  await Promise.all([p.waitForEvent('load'), p.click('button[data-a="br"]')]); await tenang(p);
  // Sisipkan rekap bernominal ratusan miliar ke kartu sungguhan (CSS aplikasi yang diuji)
  const isi = await p.evaluate(() => {
    const n = 123456789000, rp = (x) => 'Rp' + x.toLocaleString('id-ID');
    return window.KaskitaLaporan.html({ P: [{ tgl: '2026-12-07', jumlah: 3 * n }], X: [{ kind: 'keluar', tgl: '2026-12-08', jumlah: n }], D: [{ alok: [{ tgl: '2026-12-07', b: '2026-12-14', a: n }, { tgl: '2026-12-07', b: '2026-12-28', a: n }] }], LOG: [], lf: '',
      skrg: '2026-12-21', minggu: true, satuan: 'minggu', kunci: (s) => s, bln: () => '28 Des 2026\u20133 Jan 2027', rp, sum: (a, f) => a.reduce((t, x) => t + f(x), 0), jml: (x) => x.jumlah, kategori: () => '', barisRiwayat: () => '' });
  });
  for (const lebar of [320, 360, 390, 800]) {
    await p.setViewportSize({ width: lebar, height: 800 });
    for (const ui of ['flat-minimalis', 'material-you', 'neumorphism', 'pixel-art', 'hand-drawn']) {
      const m = await p.evaluate(([isi, ui]) => {
        document.documentElement.setAttribute('data-ui', ui);
        document.documentElement.style.fontSize = '118%';
        document.querySelector('#view').innerHTML = '<div class="wrap">' + isi + '</div>';
        const t = document.querySelector('.rekap'), w = t.parentNode;
        // hanya isi layar (#view); bilah navigasi di atas bukan bagian perubahan ini
        const lewat = [...document.querySelectorAll('#view *')].filter((e) => e.getBoundingClientRect().right > innerWidth + 0.5).length;
        return { lewat, lebih: w.scrollWidth - w.clientWidth, blok: getComputedStyle(t).display };
      }, [isi, ui]);
      if (lebar < 560) cek('S6 ' + lebar + 'px ' + ui + ': tampilan blok, tidak terpotong', m.blok === 'block' && m.lebih <= 0 && m.lewat === 0, JSON.stringify(m));
      else cek('S6 ' + lebar + 'px ' + ui + ': tetap tabel', m.blok === 'table', JSON.stringify(m));
    }
  }
  // Garis biru seragam: beberapa periode bernominal beda; acuannya nominal hitam terpanjang yang tampil
  for (const [nama, besar] of [['Rp63.000', 63000], ['Rp1.250.000', 1250000]]) {
    const isiG = await p.evaluate((besar) => {
      const rp = (x) => 'Rp' + x.toLocaleString('id-ID'), M = ['2026-12-07', '2026-12-14', '2026-12-21', '2026-12-28', '2027-01-04', '2027-01-11'];
      const al = (b, a) => ({ tgl: M[0], b, a });
      return window.KaskitaLaporan.html({ P: [{ tgl: M[0], jumlah: 200000 + besar }], X: [], D: [{ alok: [al(M[1], 5000), al(M[2], 40000), al(M[3], besar), al(M[4], 5000), al(M[5], 5000)] }], LOG: [], lf: '',
        skrg: M[2], minggu: true, satuan: 'minggu', kunci: (s) => s, bln: (k) => k, rp, sum: (a, f) => a.reduce((t, x) => t + f(x), 0), jml: (x) => x.jumlah, kategori: () => '', barisRiwayat: () => '' });
    }, besar);
    for (const lebar of [360, 800]) {
      await p.setViewportSize({ width: lebar, height: 800 });
      const g = await p.evaluate((isi) => {
        document.documentElement.setAttribute('data-ui', 'flat-minimalis'); document.documentElement.style.fontSize = '100%';
        document.querySelector('#view').innerHTML = '<div class="wrap">' + isi + '</div>';
        const kotak = (q) => [...document.querySelectorAll(q)].map((e) => e.getBoundingClientRect());
        const teks = [...document.querySelectorAll('.n-muka')].map((e) => { const r = document.createRange(); r.selectNodeContents(e); return r.getBoundingClientRect(); });
        const garis = kotak('.garis-muka');
        // lajur: setiap garis ada di lajur pertama (tengah), tepi kanannya sama dengan angka hitam, dan kiri dari lajur hijau
        const salah = [...document.querySelectorAll('.garis-muka')].filter((e) => e.parentNode !== e.closest('.nm').firstChild).length;
        const hitam = kotak('.n-muka').map((r) => r.right);
        return { salah, hitam, hijau: kotak('.n-kini').map((r) => r.right), n: garis.length, lebar: garis.map((r) => r.width), kanan: garis.map((r) => r.right), acuan: Math.max(...teks.map((r) => r.width)) };
      }, isiG);
      const sama = (a) => Math.max(...a) - Math.min(...a) < 1;
      cek('S8 ' + lebar + 'px, terpanjang tampil ' + (besar > 100000 ? 'jutaan' : 'ratusan ribu') + ': semua garis sama panjang, sejajar, selebar nominal hitam terpanjang',
        g.n === 5 && g.salah === 0 && sama(g.lebar) && sama(g.kanan.concat(g.hitam)) && g.hijau.every((x) => x > g.kanan[0] + 20) && Math.abs(g.lebar[0] - g.acuan) < 1.5, JSON.stringify(g));
    }
  }
  cek('tidak ada galat JavaScript', errs.length === 0, errs.join(' || '));
  await br.close();
  selesai();
})();
