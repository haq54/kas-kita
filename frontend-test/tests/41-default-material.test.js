/* Bawaan: gaya Material You dengan tema terang biru ("Terang"); pilihan yang sudah tersimpan di perangkat tidak diubah. */
const H = require('../helpers');
(async () => {
  const br = await H.chromium.launch(), errs = [];
  async function buka(simpan, skema = 'dark') {
    const ctx = await H.konteks(br, { colorScheme: skema }), p = await ctx.newPage(); p.on('pageerror', (e) => errs.push(e.message));
    await p.addInitScript((s) => { if (!sessionStorage.getItem('__siap')) { sessionStorage.setItem('__siap', '1'); localStorage.clear(); Object.entries(s).forEach(([k, v]) => localStorage.setItem(k, v)); } }, simpan);
    await p.goto(H.BASE, { waitUntil: 'commit' }); await p.waitForFunction(() => document.documentElement.getAttribute('data-ui'));
    const awal = await p.evaluate(() => [document.documentElement.getAttribute('data-ui'), document.documentElement.getAttribute('data-theme')]);
    await H.tenang(p);
    const jadi = await p.evaluate(() => [document.documentElement.getAttribute('data-ui'), document.documentElement.getAttribute('data-theme')]);
    const latar = await p.evaluate(() => getComputedStyle(document.body).backgroundColor);
    const aksen = await p.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--accent').trim());
    const tersimpan = await p.evaluate(() => [localStorage.getItem('kk-ui'), localStorage.getItem('kk-tema')]);
    await ctx.close();
    return { awal, jadi, latar, aksen, tersimpan };
  }
  const sama = (x, ui, tema) => JSON.stringify(x.awal) === JSON.stringify([ui, tema]) && JSON.stringify(x.jadi) === JSON.stringify([ui, tema]);
  let x = await buka({});
  const terang = await buka({}, 'light');
  H.cek('1 perangkat baru (HP mode gelap): Material You terang sejak lukisan pertama', sama(x, 'material-you', 'light') && x.latar === terang.latar && x.latar === 'rgb(242, 244, 241)' && x.aksen === '#1F4E79', JSON.stringify([x, terang.latar]));
  H.cek('2 bawaan tidak ditulis ke penyimpanan', x.tersimpan.join() === ',', JSON.stringify(x.tersimpan));
  x = await buka({ 'kk-ui': 'flat-minimalis', 'kk-tema': 'dark' });
  H.cek('3 pilihan tersimpan dipertahankan', sama(x, 'flat-minimalis', 'dark'), JSON.stringify(x));
  x = await buka({ 'kk-tema': 'auto' });
  H.cek('4 "Otomatis" yang dipilih tetap mengikuti HP', sama(x, 'material-you', null) && x.latar !== terang.latar, JSON.stringify(x));
  x = await buka({ 'kk-ui': 'neumorphism' });
  H.cek('5 gaya lain dipilih, tema belum: tetap Otomatis seperti sebelumnya', sama(x, 'neumorphism', null), JSON.stringify(x));
  x = await buka({ 'kk-tema': 'kaca' });
  H.cek('6 tema Kaca lama tetap pindah ke Glassmorphism', x.jadi[0] === 'glassmorphism' && x.jadi[1] === null, JSON.stringify(x));
  x = await buka({ 'kk-ui': 'material-you', 'kk-tema': 'sage-light' });
  H.cek('7 Material You Sage yang sudah dipilih tidak diganti', sama(x, 'material-you', 'sage-light') && x.aksen === '#2F6B3A', JSON.stringify(x));
  /* ---- ganti gaya lewat Pengaturan selagi tema belum pernah disimpan ---- */
  async function bukaTampilan(skema) {
    const ctx = await H.konteks(br, { colorScheme: skema }), p = await ctx.newPage(); p.on('pageerror', (e) => errs.push(e.message));
    await p.addInitScript(() => { sessionStorage.setItem('__uid', 'uHost'); });
    await p.goto(H.BASE); await H.tenang(p);
    await p.fill('#rn', 'Room Tema'); await p.selectOption('#rp', 'bulan'); await p.selectOption('#rta', 'individu'); await p.fill('#rb', '10000');
    await Promise.all([p.waitForEvent('load'), p.click('button[data-a="br"]')]); await H.tenang(p);
    await p.click('#role'); await H.tenang(p); await p.click('[data-go="tampilan"]'); await H.tenang(p);
    const pilih = async (u) => {
      if (!(await p.locator('button[data-ui="' + u + '"]').count())) await p.click('[data-kat="' + (['material-you', 'flat-minimalis'].includes(u) ? 'fungsional' : 'modern') + '"]');
      await p.click('button[data-ui="' + u + '"]'); await H.tenang(p);
    };
    const lihat = () => p.evaluate(() => ({ ui: document.documentElement.getAttribute('data-ui'), tema: document.documentElement.getAttribute('data-theme'), simpan: localStorage.getItem('kk-tema'),
      aktif: [...document.querySelectorAll('.themes button[aria-pressed="true"]')].map((b) => b.getAttribute('data-t')).join(), ui_aktif: [...document.querySelectorAll('button[data-ui][aria-pressed="true"]')].map((b) => b.getAttribute('data-ui')).join() }));
    return { ctx, p, pilih, lihat };
  }
  for (const [no, gaya] of [[8, 'flat-minimalis'], [9, 'neumorphism']]) {
    const t = await bukaTampilan('dark'), sebelum = await t.lihat();
    await t.pilih(gaya); const sesudah = await t.lihat();
    await t.p.reload(); await H.tenang(t.p); const ulang = await t.lihat();
    H.cek(no + ' HP gelap, tema belum disimpan, pindah Material You -> ' + gaya + ': tetap terang, sesudah muat ulang juga',
      sebelum.tema === 'light' && sebelum.simpan === null && sebelum.aktif === 'light' && sesudah.ui === gaya && sesudah.tema === 'light' && sesudah.aktif === 'light' && sesudah.ui_aktif === gaya &&
      sesudah.simpan === 'light' && ulang.tema === 'light' && ulang.ui === gaya, JSON.stringify([sebelum, sesudah, ulang]));
    await t.ctx.close();
  }
  let t = await bukaTampilan('dark');
  await t.pilih('material-you'); let k = await t.lihat();
  H.cek('10 mengetuk gaya yang sama tidak mengubah tampilan', k.ui === 'material-you' && k.tema === 'light', JSON.stringify(k));
  await t.p.evaluate(() => { localStorage.removeItem('kk-tema'); }); await t.pilih('glassmorphism'); await t.p.evaluate(() => { localStorage.removeItem('kk-tema'); });
  await t.pilih('material-you'); k = await t.lihat();
  H.cek('11 dari gaya terkunci (tema tidak terlihat): tidak ada yang dicatat, Material You memakai bawaannya (terang)', k.simpan === null && k.tema === 'light', JSON.stringify(k));
  await t.p.click('.themes button[data-t="dark"]'); await H.tenang(t.p); await t.pilih('flat-minimalis'); k = await t.lihat();
  H.cek('12 tema yang dipilih sendiri tidak ditimpa saat ganti gaya', k.tema === 'dark' && k.simpan === 'dark', JSON.stringify(k));
  await t.ctx.close();

  H.cek('Z tanpa error halaman', !errs.length, errs.join(' | '));
  await br.close();
  H.selesai();
})();
