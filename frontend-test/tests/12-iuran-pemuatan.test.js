/* Tahap C: app.js bergantung pada iuran.js. Uji dua jalur: normal, dan iuran.js tidak termuat (index.html lama + app.js baru saat pembaruan). */
const { BASE, cek, selesai, tenang, buka } = require('../helpers');
(async () => {
  const { br, ctx } = await buka();
  // Jalur normal
  let p = await ctx.newPage(); const errs = [];
  p.on('pageerror', (e) => errs.push(String(e)));
  await p.addInitScript(() => { sessionStorage.setItem('__uid', 'uHost'); });
  await p.goto(BASE + ''); await tenang(p);
  const n = await p.evaluate(() => ({ iu: typeof window.KaskitaIuran, flag: sessionStorage.getItem('__iu'), nav: !!document.querySelector('#view') }));
  cek('L1 jalur normal: KaskitaIuran ada, penanda muat-ulang bersih, aplikasi tampil', n.iu === 'object' && n.flag === null && n.nav, JSON.stringify(n));
  cek('L2 jalur normal: tanpa galat JavaScript', errs.length === 0, errs.join(' || '));
  await p.close();

  // iuran.js gagal dimuat: muat ulang tepat satu kali, tidak berputar tanpa henti, tidak ada galat
  p = await ctx.newPage(); const errs2 = []; let appReq = 0, iuReq = 0;
  p.on('pageerror', (e) => errs2.push(String(e)));
  await p.route(/iuran\.js/, (r) => { iuReq++; r.fulfill({ status: 404, body: '' }); });
  p.on('request', (r) => { if (/\/app\.js/.test(r.url())) appReq++; });
  await p.goto(BASE + '');
  // tunggu muat ulang kedua (dengan batas), lalu beri jendela singkat untuk membuktikan TIDAK ada putaran ketiga (satu-satunya jeda waktu di tes ini)
  const tunggu = (ms) => new Promise((r) => setTimeout(r, ms));
  for (let i = 0; i < 200 && appReq < 2; i++) await tunggu(25);
  await p.waitForLoadState('load');
  await tunggu(500);
  cek('L3 iuran.js hilang: app.js dimuat paling banyak 2 kali (satu muat ulang), tidak berputar', appReq >= 1 && appReq <= 2, 'app.js diminta ' + appReq + 'x, iuran.js ' + iuReq + 'x');
  cek('L4 iuran.js hilang: tanpa galat JavaScript tak tertangani', errs2.length === 0, errs2.join(' || '));
  await br.close();
  selesai();
})();
