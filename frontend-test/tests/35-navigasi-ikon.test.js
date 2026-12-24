/* Navigasi utama di 17 gaya UI: ikon di atas label, warna "aktif" hanya di bagian yang tertutup indikator, nyaman di 320px. */
const H = require('../helpers');
const K = 'K1ROOMAA', R = 'groups/' + K + '/';
const isi = { ['groups/' + K]: { nama: 'Kas B', dibuat: 1 }, [R + 'akses/pembuat']: { uid: 'uHost' }, [R + 'akses/roles']: { uHost: 'host', label: {} }, [R + 'cfg/main']: { base: 5000, naik: [], periode: 'minggu', tipeAnggota: 'individu' } };
const GAYA = ['flat-minimalis', 'material-you', 'glassmorphism', 'liquid-glass', 'aurora-gradient', 'aurora-terang', 'neumorphism', 'skeuomorphism', 'neobrutalism', 'brutalist', 'terminal', 'pixel-art', 'manga', 'y2k-chrome', 'vaporwave', 'bauhaus', 'hand-drawn'];
/* selisih terbesar antara tepi potongan lapisan aktif dan tepi indikator, plus jumlah tab yang sedang tertutup sebagian */
const ukur = () => { const l = document.querySelector('#nav .lens').getBoundingClientRect(); let maks = 0, kena = 0;
  document.querySelectorAll('#nav .ni-on').forEach((n) => { const q = n.getBoundingClientRect(), v = (n.style.clipPath.split('round')[0].match(/-?[\d.]+px/g) || []).map(parseFloat);
    if (!v.length) { maks = 999; return; } const kiri = v[3] !== undefined ? v[3] : v[1] !== undefined ? v[1] : v[0];
    if (l.right > q.x + 1 && l.x < q.right - 1) { kena++; maks = Math.max(maks, Math.abs(q.x + kiri - l.x)); } });
  return { maks, kena }; };
(async () => {
  const br = await H.chromium.launch(), errs = [], ikon = {};
  for (const g of GAYA) {
    const ctx = await H.konteks(br), p = await ctx.newPage(); p.on('pageerror', (e) => errs.push(g + ' ' + e.message));
    await p.setViewportSize({ width: 320, height: 640 });
    await p.addInitScript(({ seed, g }) => { localStorage.setItem('kk-ui', g); if (!sessionStorage.getItem('__st')) { sessionStorage.setItem('__st', JSON.stringify(seed)); sessionStorage.setItem('__uid', 'uHost'); } }, { seed: isi, g });
    await p.goto(H.BASE + '?r=' + K); await H.tenang(p); await p.waitForTimeout(400);
    const t = await p.evaluate(() => [...document.querySelectorAll('#nav button')].map((b) => { const i = b.querySelector('.nik'), s = b.querySelector('span');
      return { t: b.dataset.t, teks: b.textContent, atas: i.getBoundingClientRect().bottom <= s.getBoundingClientRect().top + 0.5, mask: getComputedStyle(i).maskImage || getComputedStyle(i).webkitMaskImage, tinggi: b.getBoundingClientRect().height, muat: s.getBoundingClientRect().width <= b.getBoundingClientRect().width + 0.5 }; }));
    t.forEach((x) => { (ikon[x.t] = ikon[x.t] || new Set()).add(x.mask); });
    H.cek('1 ' + g + ': 4 tab berikon di atas label, muat, tinggi 44px', t.map((x) => x.teks).join() === 'Beranda,Anggota,Catat,Laporan' && t.every((x) => x.atas && x.muat && x.tinggi >= 43.5 && /svg/.test(x.mask)), JSON.stringify(t.map((x) => [x.teks, x.atas, x.muat, x.tinggi])));
    const a = await p.locator('#nav [data-t="home"]').boundingBox(), b = await p.locator('#nav [data-t="anggota"]').boundingBox();
    await p.mouse.move(a.x + a.width / 2, a.y + a.height / 2); await p.mouse.down(); await p.mouse.move(a.x + a.width / 2 + (b.x - a.x) * 0.5, a.y + a.height / 2, { steps: 5 }); await p.waitForTimeout(250);
    const tengah = await p.evaluate(ukur);
    H.cek('2 ' + g + ': indikator di tengah jalan, warna aktif terpotong pas di dua tab', tengah.kena === 2 && tengah.maks <= 1.5, JSON.stringify(tengah));
    await p.mouse.up(); await p.locator('#nav [data-t="laporan"]').click(); await p.waitForTimeout(1100);
    const akhir = await p.evaluate(ukur);
    H.cek('3 ' + g + ': setelah pindah, warna aktif ikut ke tab tujuan', akhir.maks <= 1.5 && akhir.kena >= 1 && (await p.locator('#nav [data-t="laporan"]').getAttribute('aria-pressed')) === 'true', JSON.stringify(akhir));
    await ctx.close();
  }
  H.cek('4 ikon tiap fungsi sama di semua gaya, berbeda antar fungsi', Object.values(ikon).every((s) => s.size === 1) && new Set(Object.values(ikon).map((s) => [...s][0])).size === 4);
  H.cek('Z tanpa error halaman', !errs.length, errs.join(' | '));
  await br.close();
  H.selesai();
})();
