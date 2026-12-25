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
  H.cek('Z tanpa error halaman', !errs.length, errs.join(' | '));
  await br.close();
  H.selesai();
})();
