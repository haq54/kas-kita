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
  cek('S5 periode tujuan tiba: hitam bergaris biru berdampingan dengan hijau', r[M2].lalu === 'Rp10.000' && r[M2].kini === 'Rp10.000' && !r[M2].garis, JSON.stringify(r[M2]));
  cek('S7 saldo tidak bertambah dua kali saat periode tujuan tiba', r[M1].saldo === 'Rp20.000' && r[M2].saldo === 'Rp30.000', r[M1].saldo + ' -> ' + r[M2].saldo);
  r = rekap([['a', M1, 30000]], M3);
  cek('S7b tiga minggu dari satu pembayaran: saldo tetap Rp30.000', [M1, M2, M3].every((k) => r[k].saldo === 'Rp30.000') && r[M2].lalu === 'Rp10.000' && r[M3].lalu === 'Rp10.000', JSON.stringify(r));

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
  // Lajur: tepi kanan garis "akan datang" sejajar dengan angka di muka yang sudah tiba, dan lebarnya sama
  for (const lebar of [360, 800]) {
    await p.setViewportSize({ width: lebar, height: 800 });
    const g = await p.evaluate(([isi]) => {
      document.documentElement.setAttribute('data-ui', 'flat-minimalis'); document.documentElement.style.fontSize = '100%';
      document.querySelector('#view').innerHTML = '<div class="wrap">' + isi.replace(/123\.456\.789\.000/g, '10.000').replace(/width:17ch/g, 'width:8ch') + '</div>';
      const r = (q) => document.querySelector(q).getBoundingClientRect();
      const a = r('.n-muka.lalu'), b = r('.garis-muka');
      return { kanan: Math.abs(a.right - b.right), lebar: Math.abs(a.width - b.width) };
    }, [isi]);
    cek('S8 ' + lebar + 'px: garis akan datang sejajar dan selebar angka di muka', g.kanan < 1.5 && g.lebar < 3, JSON.stringify(g));
  }
  cek('tidak ada galat JavaScript', errs.length === 0, errs.join(' || '));
  await br.close();
  selesai();
})();
