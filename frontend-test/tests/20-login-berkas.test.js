/* Tahap E1: login.js (bukaLogin, tutupLogin) dipindah dari app.js. Menjaga perilaku lama dan kontrak globalnya. */
const fs = require('fs'), path = require('path');
const { BASE, cek, selesai, tenang, buka } = require('../helpers');
const A = require('../static/analisis');
const ROOT = path.join(__dirname, '..', '..');
(async () => {
  // Statis: login.js tanpa IIFE, hanya dua deklarasi fungsi global, tanpa pernyataan saat-muat dan tanpa "$" global baru.
  const a = A.analisis(fs.readFileSync(path.join(ROOT, 'login.js'), 'utf8'));
  cek('N1 login.js hanya mendeklarasikan bukaLogin dan tutupLogin (global, tanpa IIFE, tanpa "$")',
    !a.iife && [...a.nama].sort().join() === 'bukaLogin,tutupLogin', [...a.nama].join());
  cek('N2 login.js tidak punya pernyataan yang berjalan saat dimuat', a.pernyataan.length === 0, a.pernyataan.join(' | '));
  const app = fs.readFileSync(path.join(ROOT, 'app.js'), 'utf8');
  cek('N3 app.js tidak lagi mendefinisikan bukaLogin/tutupLogin (tidak ada dua sumber kebenaran)', !/function (bukaLogin|tutupLogin)\b/.test(app));

  const { br, ctx } = await buka();
  const p = await ctx.newPage(); const errs = [];
  p.on('pageerror', (e) => errs.push(String(e)));
  await p.addInitScript(() => { sessionStorage.setItem('__uid', 'uHost'); });
  await p.goto(BASE + ''); await tenang(p);
  const g = await p.evaluate(() => ({ b: typeof window.bukaLogin, t: typeof window.tutupLogin, uid: typeof window.$ }));
  cek('N4 bukaLogin dan tutupLogin adalah fungsi global (nama lama), tanpa global "$" baru', g.b === 'function' && g.t === 'function' && g.uid === 'undefined', JSON.stringify(g));
  const r = await p.evaluate(() => {
    const lgn = document.querySelector('#lgn'), err = document.querySelector('#lgErr');
    const awal = lgn.hidden; err.textContent = 'galat contoh';
    window.bukaLogin();
    const buka = { hidden: lgn.hidden, fokus: document.activeElement && document.activeElement.id, err: err.textContent };
    window.tutupLogin();
    return { awal, buka, tutup: { hidden: lgn.hidden, err: err.textContent } };
  });
  cek('N5 bukaLogin: lembar tampil, tombol Google terfokus, pesan galat tidak disentuh', r.awal === true && r.buka.hidden === false && r.buka.fokus === 'lgGoogle' && r.buka.err === 'galat contoh', JSON.stringify(r));
  cek('N6 tutupLogin: lembar tersembunyi dan pesan galat dikosongkan', r.tutup.hidden === true && r.tutup.err === '', JSON.stringify(r));
  // Jalur nyata dari app.js: pemanggil lama (tombol masuk, data-a="in") tetap memakai fungsi yang sama.
  const lewat = await p.evaluate(() => { let n = 0; const asli = window.bukaLogin; window.bukaLogin = function () { n++; return asli.apply(this, arguments); }; const b = document.querySelector('[data-a="in"]'); if (b) b.click(); window.bukaLogin = asli; return { ada: !!b, n, hidden: document.querySelector('#lgn').hidden }; });
  cek('N7 pemanggil di app.js (data-a="in") memanggil bukaLogin global bila tombolnya ada di layar', !lewat.ada || (lewat.n === 1 && lewat.hidden === false), JSON.stringify(lewat));
  cek('N8 tanpa galat JavaScript', errs.length === 0, errs.join(' || '));
  await br.close();
  selesai();
})();
