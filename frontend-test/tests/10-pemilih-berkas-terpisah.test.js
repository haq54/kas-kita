/* Tahap B: Pemilih <select> dipindah ke pemilih.js. Menguji perilaku yang terlihat pengguna dan konsistensi rilis. */
const { fs, path, BASE, cek, selesai, tenang, buka } = (() => { const h = require('../helpers'); return Object.assign({ path: require('path') }, h); })();
(async () => {
  const root = path.join(__dirname, '..', '..');
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const sw = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
  const app = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
  // Konsistensi rilis: setiap skrip/gaya lokal di index.html ada di SHELL sw.js dengan ?v= yang sama
  const lokal = [...html.matchAll(/<(?:script|link)[^>]*(?:src|href)="((?!https?:)[^"]+\.(?:js|css)(?:\?v=\d+)?)"/g)].map((m) => m[1]);
  cek('R1 index.html memuat app.js dan pemilih.js', lokal.some((u) => /^app\.js\?v=\d+$/.test(u)) && lokal.some((u) => /^pemilih\.js\?v=\d+$/.test(u)), lokal.join(', '));
  cek('R2 semua berkas .js/.css lokal ada di SHELL dengan versi sama', lokal.every((u) => sw.indexOf("'" + u + "'") >= 0), lokal.filter((u) => sw.indexOf("'" + u + "'") < 0).join(', '));
  const vApp = (html.match(/app\.js\?v=(\d+)/) || [])[1], vPem = (html.match(/pemilih\.js\?v=(\d+)/) || [])[1];
  cek('R3 app.js dan pemilih.js bernomor versi sama', vApp && vApp === vPem, vApp + ' vs ' + vPem);
  cek('R4 pemilih.js dimuat sesudah app.js', html.indexOf('app.js?v=') < html.indexOf('pemilih.js?v='));
  cek('R5 app.js tidak lagi memuat kode Pemilih', !/HTMLSelectElement\.prototype/.test(app) && !/id\s*=\s*'sht'/.test(app));

  const { br, ctx } = await buka();
  const p = await ctx.newPage(); const errs = [], mintaan = [];
  p.on('pageerror', (e) => errs.push(String(e)));
  p.on('response', (r) => { if (/pemilih\.js/.test(r.url())) mintaan.push(r.status()); });
  await p.addInitScript(() => { sessionStorage.setItem('__uid', 'uHost'); });
  await p.goto(BASE + ''); await tenang(p);
  cek('P1 pemilih.js dimuat (200)', mintaan.length >= 1 && mintaan.every((s) => s === 200), mintaan.join(','));
  const info = await p.evaluate(() => { const s = document.querySelector('#rta'); return { ok: !!s, bungkus: !!(s && s.parentNode.classList.contains('selw')), tombol: !!(s && s._btn && s._btn.classList.contains('selbtn')), label: s && s._btn ? s._btn.firstChild.textContent : null, banyak: document.querySelectorAll('select').length, terpasang: document.querySelectorAll('select[data-e]').length }; });
  cek('P2 <select> terbungkus .selw dengan tombol .selbtn', info.ok && info.bungkus && info.tombol, JSON.stringify(info));
  cek('P3 semua <select> terpasang', info.banyak > 0 && info.banyak === info.terpasang, JSON.stringify(info));
  const nilai2 = await p.evaluate(() => { const s = document.querySelector('#rta'); const lain = [...s.options].find((o) => o.value !== s.value); s.value = lain.value; return { v: lain.value, t: s._btn.firstChild.textContent, ex: lain.getAttribute('data-lbl') || lain.text }; });
  cek('P4 mengubah select.value lewat kode menyinkronkan label tombol', nilai2.t === nilai2.ex, JSON.stringify(nilai2));
  await p.evaluate(() => { document.querySelector('#rta')._btn.click(); });
  const buka1 = await p.evaluate(() => ({ jml: document.querySelectorAll('#sht').length, tampil: !document.querySelector('#sht').hidden, opsi: document.querySelectorAll('#sht .sho').length }));
  cek('P5 klik tombol membuka lembar #sht berisi opsi', buka1.jml === 1 && buka1.tampil && buka1.opsi > 1, JSON.stringify(buka1));
  const hasil = await p.evaluate(() => new Promise((res) => {
    const s = document.querySelector('#rta'); let dipicu = 0; s.addEventListener('change', () => dipicu++);
    const sasaran = [...document.querySelectorAll('#sht .sho')].find((b) => b.getAttribute('aria-selected') !== 'true');
    const idx = [...document.querySelectorAll('#sht .sho')].indexOf(sasaran);
    sasaran.click();
    res({ dipicu, tutup: document.querySelector('#sht').hidden, sama: s._btn.firstChild.textContent === (s.options[s.selectedIndex].getAttribute('data-lbl') || s.options[s.selectedIndex].text), idx });
  }));
  cek('P6 memilih opsi memicu change, menutup lembar, label sinkron', hasil.dipicu === 1 && hasil.tutup && hasil.sama, JSON.stringify(hasil));
  await p.evaluate(() => { document.querySelector('#rta')._btn.click(); document.querySelector('#sht [data-x]').click(); });
  cek('P7 tombol Tutup menutup lembar; #sht tidak ganda', await p.evaluate(() => document.querySelector('#sht').hidden && document.querySelectorAll('#sht').length === 1));
  cek('P8 tidak ada galat JavaScript', errs.length === 0, errs.join(' || '));
  await br.close();
  selesai();
})();
