/* Warna rekap Laporan harus cocok dengan keterangannya di semua gaya UI, dan peran di halaman Akun sejalan dengan header. */
const H = require('../helpers');
const K = 'K1ROOMAA', R = 'groups/' + K + '/';
const akun = (u, mid) => ({ uid: u, status: 'terverifikasi', nim: '1', namaAkun: 'N', email: u + '@m.test', ts: 1, mid, oleh: 'uHost' });
const isi = { ['groups/' + K]: { nama: 'Kas B', dibuat: 1 }, [R + 'akses/pembuat']: { uid: 'uHost' }, [R + 'akses/roles']: { uHost: 'host', label: {} },
  [R + 'cfg/main']: { base: 5000, naik: [], periode: 'minggu', tipeAnggota: 'individu' },
  [R + 'members/m1']: { nama: 'Andi', nim: '2', mulai: '2026-12-07', aktif: true, ts: 1 }, [R + 'akun/uA']: akun('uA', 'm1'), [R + 'tautMid/m1']: { uid: 'uA', ts: 1, oleh: 'uHost' },
  [R + 'pay/p1']: { mid: 'm1', tgl: '2026-12-08', jumlah: 10000, ts: 1 } };
const GAYA = ['flat-minimalis', 'material-you', 'glassmorphism', 'liquid-glass', 'aurora-gradient', 'aurora-terang', 'neumorphism', 'skeuomorphism', 'neobrutalism', 'brutalist', 'terminal', 'pixel-art', 'manga', 'y2k-chrome', 'vaporwave', 'bauhaus', 'hand-drawn'];
const warna = (s) => { const [r, g, b] = s.match(/\d+/g).map(Number), a = Math.max(r, g, b), i = Math.min(r, g, b), d = a - i;
  const h = !d ? 0 : ((a === r ? (g - b) / d : a === g ? (b - r) / d + 2 : (r - g) / d + 4) * 60 + 360) % 360;
  return { h, d, l: (a + i) / 510 }; };
(async () => {
  const br = await H.chromium.launch(), errs = [];
  async function buka(gaya) {
    const ctx = await H.konteks(br), p = await ctx.newPage(); p.on('pageerror', (e) => errs.push(e.message));
    await p.addInitScript(({ seed, gaya }) => { localStorage.setItem('kk-ui', gaya); if (!sessionStorage.getItem('__st')) { sessionStorage.setItem('__st', JSON.stringify(seed)); sessionStorage.setItem('__uid', 'uA'); } }, { seed: isi, gaya });
    await p.goto(H.BASE + '?r=' + K); await H.tenang(p);
    return { ctx, p };
  }
  for (const g of GAYA) {
    const x = await buka(g);
    await x.p.click('#nav [data-t="laporan"]'); await H.tenang(x.p);
    const c = await x.p.evaluate(() => ['.legenda .kini', '.legenda .muka', '.legenda .lalu'].map((s) => getComputedStyle(document.querySelector(s)).backgroundColor));
    const [kini, muka, lalu] = c.map(warna);
    H.cek('1 ' + g + ': hijau, hitam/putih, biru', kini.h >= 90 && kini.h <= 170 && kini.d > 40 && (muka.d < 40 || muka.l < 0.2) && lalu.h >= 185 && lalu.h <= 230, c.join(' | '));
    await x.ctx.close();
  }
  const x = await buka('flat-minimalis');
  await x.p.click('#role'); await H.tenang(x.p);
  if (!(await x.p.locator('#view [data-go="akun"]').count())) { await x.p.click('[data-a="sback"]'); await H.tenang(x.p); }
  await x.p.click('#view [data-go="akun"]'); await H.tenang(x.p);
  const t = await x.p.locator('#view').innerText();
  H.cek('2 anggota tertaut: halaman Akun menulis "Anggota (hanya lihat)"', /Peran di room ini: Anggota \(hanya lihat\)/.test(t), t);
  await x.ctx.close();
  H.cek('Z tanpa error halaman', !errs.length, errs.join(' | '));
  await br.close();
  H.selesai();
})();
