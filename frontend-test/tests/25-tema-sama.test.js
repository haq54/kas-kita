/* Flat Minimalis, Material You, dan Neumorphism menawarkan 10 tema yang sama, dan tema bertahan saat gaya UI diganti. */
const { BASE, cek, selesai, tenang, buka } = require('../helpers');
const TEMA = ['auto', 'light', 'dark', 'sage-light', 'sage-dark', 'hitam', 'biru', 'mawar', 'eukaliptus', 'nordik'];
const UI = ['flat-minimalis', 'material-you', 'neumorphism'];

(async () => {
  const { br, ctx } = await buka();
  const p = await ctx.newPage(), errs = [];
  p.on('pageerror', (e) => errs.push(String(e)));
  await p.addInitScript(() => { sessionStorage.setItem('__uid', 'uHost'); });
  await p.goto(BASE);
  await tenang(p);
  const keadaan = () => p.evaluate(() => ({ ui: document.documentElement.getAttribute('data-ui'), tema: document.documentElement.getAttribute('data-theme'),
    aksen: getComputedStyle(document.documentElement).getPropertyValue('--accent').trim().toUpperCase(), simpan: localStorage.getItem('kk-tema') }));
  // Pengaturan > Tampilan hanya terbuka bila sudah ada room
  await p.fill('#rn', 'Room Tema'); await p.selectOption('#rp', 'bulan'); await p.selectOption('#rta', 'individu'); await p.fill('#rb', '10000');
  await Promise.all([p.waitForEvent('load'), p.click('button[data-a="br"]')]); await tenang(p);
  const keTampilan = async () => { await p.click('#role'); await tenang(p); await p.click('[data-go="tampilan"]'); await tenang(p); };
  await keTampilan();
  const pilihUi = async (u) => {
    if (!(await p.locator('button[data-ui="' + u + '"]').count())) await p.click('[data-kat="' + (u === 'neumorphism' ? 'modern' : 'fungsional') + '"]');
    await p.click('button[data-ui="' + u + '"]'); await tenang(p);
  };
  for (const u of UI) {
    await pilihUi(u);
    const daftar = await p.locator('.themes button').evaluateAll((b) => b.map((x) => x.getAttribute('data-t')));
    cek('T1 ' + u + ': 10 tema, urutan sama, tidak terkunci', daftar.join() === TEMA.join() && (await p.locator('.themes button:disabled').count()) === 0, daftar.join());
    for (const t of TEMA) {
      await p.click('.themes button[data-t="' + t + '"]'); await tenang(p);
      const k = await keadaan();
      cek('T2 ' + u + ' ' + t + ': terpasang dan tersimpan', k.ui === u && k.simpan === t && k.tema === (t === 'auto' ? null : t) && (await p.getAttribute('.themes button[data-t="' + t + '"]', 'aria-pressed')) === 'true', JSON.stringify(k));
    }
  }
  for (const [t, aksen] of [['sage-light', '#2F6B3A'], ['sage-dark', '#A8D5A0']]) {
    await p.click('.themes button[data-t="' + t + '"]'); await tenang(p);
    for (const u of UI) {
      await pilihUi(u);
      const k = await keadaan();
      cek('T3 pindah ke ' + u + ': ' + t + ' tetap', k.tema === t && k.aksen === aksen, JSON.stringify(k));
      await p.reload(); await tenang(p);
      const r = await keadaan();
      cek('T4 ' + u + ' ' + t + ': bertahan sesudah muat ulang', r.tema === t && r.aksen === aksen, JSON.stringify(r));
      await keTampilan();
    }
  }
  cek('tidak ada galat JavaScript', errs.length === 0, errs.join(' || '));
  await br.close();
  selesai();
})();
