/* Tahap C/D/E1/E1b/E1c: app.js bergantung pada iuran.js, kode.js, login.js, laporan.js, catat.js, dan cadangan.js. Uji tujuh jalur: normal, lalu masing-masing berkas itu hilang (index.html lama + app.js baru saat pembaruan). */
const { BASE, cek, selesai, tenang, buka, konteks } = require('../helpers');
(async () => {
  const { br, ctx } = await buka();
  // Jalur normal
  let p = await ctx.newPage(); const errs = [];
  p.on('pageerror', (e) => errs.push(String(e)));
  await p.addInitScript(() => { sessionStorage.setItem('__uid', 'uHost'); });
  await p.goto(BASE + ''); await tenang(p);
  const n = await p.evaluate(() => ({ iu: typeof window.KaskitaIuran, ct: typeof window.KaskitaCatat, kd: typeof window.KaskitaKode, lp: typeof window.KaskitaLaporan, cd: typeof window.KaskitaCadangan, flag: sessionStorage.getItem('__iu'), nav: !!document.querySelector('#view') }));
  cek('L1 jalur normal: KaskitaIuran, KaskitaKode, KaskitaLaporan, KaskitaCatat, dan KaskitaCadangan (ekspor peramban) ada, penanda muat-ulang bersih, aplikasi tampil', n.iu === 'object' && n.ct === 'object' && n.kd === 'object' && n.lp === 'object' && n.cd === 'object' && n.flag === null && n.nav, JSON.stringify(n));
  cek('L2 jalur normal: tanpa galat JavaScript', errs.length === 0, errs.join(' || '));
  await p.close();

  // satu berkas pendukung gagal dimuat: muat ulang tepat satu kali, tidak berputar tanpa henti, tidak ada galat
  const tunggu = (ms) => new Promise((r) => setTimeout(r, ms));
  for (const [nm, kode] of [['iuran.js', 'L3'], ['kode.js', 'L5'], ['login.js', 'L7'], ['laporan.js', 'L9'], ['catat.js', 'L11'], ['cadangan.js', 'L13']]) {
    // konteks baru tiap kasus: service worker dari kasus sebelumnya akan menyajikan berkas dari cache dan melewati page.route
    const c2 = await konteks(br); p = await c2.newPage(); const errs2 = []; let appReq = 0, hilang = 0;
    p.on('pageerror', (e) => errs2.push(String(e)));
    await p.route(new RegExp('/' + nm.replace('.', '\\.')), (r) => { hilang++; r.fulfill({ status: 404, body: '' }); });
    p.on('request', (r) => { if (/\/app\.js/.test(r.url())) appReq++; });
    await p.goto(BASE + '');
    // tunggu muat ulang kedua (dengan batas), lalu jendela singkat untuk membuktikan TIDAK ada putaran ketiga (satu-satunya jeda waktu di tes ini)
    for (let i = 0; i < 200 && appReq < 2; i++) await tunggu(25);
    await p.waitForLoadState('load');
    await tunggu(500);
    cek(kode + ' ' + nm + ' hilang: app.js dimuat tepat 2 kali (satu muat ulang terjadi, tidak berputar)', appReq === 2 && hilang >= 1, 'app.js diminta ' + appReq + 'x, ' + nm + ' ' + hilang + 'x');
    cek(kode.replace(/\d/, (d) => +d + 1) + ' ' + nm + ' hilang: tanpa galat JavaScript tak tertangani', errs2.length === 0, errs2.join(' || '));
    await c2.close();
  }
  await br.close();
  selesai();
})();
