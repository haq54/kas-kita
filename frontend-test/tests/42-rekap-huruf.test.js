/* Rekap Laporan di 320px: huruf web yang selesai dimuat SETELAH baris diukur tidak boleh membuat isi meluber, menggeser posisi, atau mengganggu data real-time. */
const H = require('../helpers');
const K = 'K1ROOMAA', R = 'groups/' + K + '/';
const hari = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
const senin = (n) => { const d = new Date(); return hari(-((d.getDay() + 6) % 7) + 7 * n); };
const seed = { ['groups/' + K]: { nama: 'Kas B', dibuat: 1 }, [R + 'akses/pembuat']: { uid: 'uHost' }, [R + 'akses/roles']: { uHost: 'host', label: {} },
  [R + 'cfg/main']: { base: 12500000, naik: [], periode: 'minggu', tipeAnggota: 'individu' },
  [R + 'members/m1']: { nama: 'Andi', nim: '1', mulai: senin(-9), aktif: true, ts: 1 },
  ...Object.fromEntries(Array.from({ length: 9 }, (_, i) => [R + 'pay/l' + i, { mid: 'm1', tgl: senin(i - 9), jumlah: 12500000, ts: i + 1 }])),
  [R + 'pay/kini']: { mid: 'm1', tgl: hari(0), jumlah: 37500000, ts: 999 } };
/* berkas huruf apa saja dari sistem; size-adjust membuat ukurannya pasti berbeda dari huruf sementara */
function cariHuruf(dir) {
  for (const e of H.fs.readdirSync(dir, { withFileTypes: true })) {
    const p = dir + '/' + e.name;
    if (e.isDirectory()) { const q = cariHuruf(p); if (q) return q; } else if (/\.ttf$/i.test(e.name)) return p;
  }
  return null;
}
(async () => {
  const br = await H.chromium.launch(), errs = [], huruf = H.fs.readFileSync(cariHuruf('/usr/share/fonts'));
  /* buka Laporan di 320px dengan huruf web yang tertahan sampai lepas() dipanggil.
   * Gaya UI ditetapkan, tidak mengikuti bawaan: kasus 1-6 butuh huruf web yang mengubah tinggi baris (Flat Minimalis); di Material You huruf yang
   * datang belakangan hampir tidak mengubah tinggi, sehingga diperiksa terpisah (kasus 7) untuk tata letaknya saja. */
  async function buka(gaya = 'flat-minimalis') {
    const ctx = await H.konteks(br, { viewport: { width: 320, height: 780 } }), p = await ctx.newPage(); p.on('pageerror', (e) => errs.push(e.message));
    let lepas; const tahan = new Promise((r) => { lepas = r; });
    await p.route(/fonts\.gstatic\.com/, async (r) => { await tahan; await r.fulfill({ body: huruf, contentType: 'font/ttf', headers: { 'access-control-allow-origin': '*' } }); });
    await p.route(/fonts\.googleapis\.com/, (r) => r.fulfill({ contentType: 'text/css', body: new URL(r.request().url()).searchParams.getAll('family').map((f) => `@font-face{font-family:'${f.split(':')[0]}';src:url(https://fonts.gstatic.com/x.ttf);size-adjust:135%;font-display:swap}`).join('') }));
    await p.addInitScript(({ seed, gaya }) => { sessionStorage.setItem('__st', JSON.stringify(seed)); sessionStorage.setItem('__uid', 'uHost'); localStorage.setItem('kk-ui', gaya); }, { seed, gaya });
    await p.goto(H.BASE + '?r=' + K, { waitUntil: 'commit' });
    await p.click('#nav [data-t="laporan"]'); await p.waitForSelector('#rep .rk-gulir tr.kini'); await p.waitForTimeout(600);
    const muat = async () => { lepas(); await p.waitForFunction(() => document.fonts.status === 'loaded'); await p.waitForTimeout(400); };
    return { ctx, p, muat };
  }
  const ukur = (p) => p.evaluate(() => {
    const el = document.querySelector('#rep .rk-gulir'), k = el.getBoundingClientRect(), kepala = el.querySelector('tr.kepala').offsetHeight, r = [...el.querySelectorAll('tr:not(.kepala)')];
    const tampil = r.filter((x) => { const q = x.getBoundingClientRect(); return Math.min(q.bottom, k.bottom) - Math.max(q.top, k.top + kepala) > q.height / 2; });
    const atas = r.find((x) => x.getBoundingClientRect().bottom > k.top + 1), q = atas.getBoundingClientRect();
    return { luber: r.filter((x) => x.scrollHeight > x.clientHeight).length, sisa: Math.abs(el.clientHeight - kepala - tampil.reduce((a, x) => a + x.getBoundingClientRect().height, 0)),
      n: tampil.length, atas: atas.querySelector('td.per').textContent, bagian: +((k.top - q.top) / q.height).toFixed(2), total: r.reduce((a, x) => a + x.getBoundingClientRect().height, 0),
      halaman: Math.round(scrollY), samping: el.scrollWidth - el.clientWidth, simpul: el.dataset.tanda || '', huruf: document.fonts.status };
  });
  const pas = (s) => !s.luber && s.samping <= 0;
  /* tinggi kotak hanya bisa dicocokkan dengan baris utuh saat posisinya tepat di awal periode */
  const utuh = (s) => pas(s) && s.bagian === 0 && s.sisa <= 1;
  const tetap = (a, b) => a.atas === b.atas && Math.abs(a.bagian - b.bagian) <= 0.03 && a.n === b.n && Math.abs(a.halaman - b.halaman) <= 2 &&   /* 2px HANYA untuk gulir halaman (font mengubah tinggi seluruh halaman). Luber dan tinggi kotak tidak dilonggarkan. */
     b.simpul === '1';
  const tulis = async (p, path, data) => { await p.evaluate(([x, d]) => window.firebase.firestore().doc(x).set(d), [path, data]); await H.tenang(p); await p.waitForTimeout(200); };

  /* posisi awal */
  let x = await buka(), a = await ukur(x.p);
  H.cek('1 sebelum huruf termuat: rekap sudah tampil, huruf masih dimuat', a.huruf === 'loading' && utuh(a) && a.n === 3, JSON.stringify(a));
  await x.muat(); let b = await ukur(x.p);
  H.cek('2 huruf terlambat (320px): tidak meluber, tinggi kotak diukur ulang', b.total > a.total + 5 && utuh(b) && b.n === 3 && b.atas === a.atas, JSON.stringify([a, b]));
  await x.ctx.close();

  /* sudah digulir ke periode lama, lalu huruf datang */
  x = await buka();
  await x.p.evaluate(() => { const el = document.querySelector('#rep .rk-gulir'); el.dataset.tanda = '1'; el.scrollTop -= 2.5 * el.querySelector('tr.kini').offsetHeight; });
  await x.p.waitForTimeout(200);
  await x.p.evaluate(() => window.scrollTo(0, 120)); await x.p.waitForTimeout(150);
  a = await ukur(x.p); await x.muat(); b = await ukur(x.p);
  H.cek('3 posisi gulir rekap dan halaman bertahan saat huruf datang', b.total > a.total + 5 && pas(b) && tetap(a, b), JSON.stringify([a, b]));
  await tulis(x.p, R + 'log/z1', { ts: Date.now(), aksi: 'bayar', teks: 'uji', oleh: 'uHost' });
  let c = await ukur(x.p);
  H.cek('4 data real-time sesudahnya (rekap tidak berubah): posisi tidak bergeser', pas(c) && tetap(b, c), JSON.stringify([b, c]));
  await tulis(x.p, R + 'pay/baru', { mid: 'm1', tgl: senin(-12), jumlah: 12500000, ts: 1000 });
  let d = await ukur(x.p);
  H.cek('5 data real-time sesudahnya (periode lama bertambah): periode yang dilihat tetap', pas(d) && tetap(c, d) && d.total > c.total, JSON.stringify([c, d]));
  await x.ctx.close();

  /* data masuk dulu selagi huruf masih dimuat */
  x = await buka();
  await x.p.evaluate(() => { const el = document.querySelector('#rep .rk-gulir'); el.dataset.tanda = '1'; el.scrollTop -= 1.5 * el.querySelector('tr.kini').offsetHeight; });
  await x.p.waitForTimeout(200); a = await ukur(x.p);
  await tulis(x.p, R + 'pay/baru', { mid: 'm1', tgl: senin(-12), jumlah: 12500000, ts: 1000 });
  b = await ukur(x.p); await x.muat(); c = await ukur(x.p);
  H.cek('6 data masuk selagi huruf dimuat, lalu huruf datang: posisi tetap dan tidak meluber', tetap(a, b) && tetap(b, c) && pas(c), JSON.stringify([a, b, c]));
  await x.ctx.close();

  x = await buka('material-you'); a = await ukur(x.p); await x.muat(); b = await ukur(x.p);
  const gaya = await x.p.evaluate(() => document.documentElement.getAttribute('data-ui'));
  H.cek('7 Material You (320px): huruf terlambat tidak membuat meluber atau menggeser periode', gaya === 'material-you' && utuh(a) && utuh(b) && b.n === 3 && b.atas === a.atas, JSON.stringify([gaya, a, b]));
  await x.ctx.close();

  H.cek('Z tanpa error halaman', !errs.length, errs.join(' | '));
  await br.close();
  H.selesai();
})();
