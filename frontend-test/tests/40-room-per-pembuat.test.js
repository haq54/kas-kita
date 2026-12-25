/* Semua room (Dev): dikelompokkan per akun pembuat, grup bisa dibuka/tutup. */
const H = require('../helpers');
const DEV = 'bjA3cKodmmfTmgh7tjWPdQoLmKb2';
const room = (k, nama, pembuat, roles, extra) => Object.assign({ ['groups/' + k]: { nama, dibuat: 1 }, ['groups/' + k + '/akses/roles']: roles, ['groups/' + k + '/cfg/main']: { base: 5000, naik: [], periode: 'minggu' } },
  pembuat ? { ['groups/' + k + '/akses/pembuat']: { uid: pembuat } } : {}, extra || {});
const seed = Object.assign({},
  room('K1ROOMAA', 'Alpha', 'uA', { uA: 'host', label: { uA: 'ani@x.id' } }),
  room('K2ROOMBB', 'Beta', 'uA', { uA: 'host', label: { uA: 'ani@x.id' } }),
  room('K3ROOMCC', 'Gamma', 'uB', { uX: 'host', label: { uX: 'x@x.id' } }, { 'groups/K3ROOMCC/akun/uB': { uid: 'uB', email: 'budi.sangat.panjang.sekali@contoh-domain.sch.id', namaAkun: 'Budi', status: 'terverifikasi' } }),
  room('K4ROOMDD', 'Delta', '', { uC: 'host', label: {} }),
  room('K5ROOMEE', 'Epsilon', 'uHilang123456', { uX: 'host', label: {} }));
(async () => {
  const br = await H.chromium.launch(), errs = [];
  const ctx = await H.konteks(br, { viewport: { width: 320, height: 700 } }), p = await ctx.newPage(); p.on('pageerror', (e) => errs.push(e.message));
  await p.addInitScript(({ seed, DEV }) => { if (!sessionStorage.getItem('__st')) { sessionStorage.setItem('__st', JSON.stringify(seed)); sessionStorage.setItem('__uid', DEV); } }, { seed, DEV });
  await p.goto(H.BASE); await H.tenang(p);
  await p.click('[data-a="sback"]'); await H.tenang(p);
  await p.click('[data-go="semua"]'); await H.tenang(p);
  const grup = () => p.evaluate(() => [...document.querySelectorAll('#dvList .dvg')].map((g) => ({ judul: g.querySelector('b').textContent, n: g.querySelector('small').textContent, buka: g.querySelector('.dvgh').getAttribute('aria-expanded'), room: [...g.querySelectorAll('.dvmain b')].map((b) => b.textContent) })));
  let g = await grup();
  H.cek('1 empat grup: per pembuat, tanpa catatan pembuat di paling bawah', g.length === 4 && g.map((x) => x.judul).join('|') === 'Akun …123456|ani@x.id|budi.sangat.panjang.sekali@contoh-domain.sch.id|Pembuat tidak tercatat' && g[1].n === '2 room', JSON.stringify(g));
  H.cek('2 awalnya semua grup tertutup (tidak ada room yang sedang dibuka)', g.every((x) => x.buka === 'false' && !x.room.length), JSON.stringify(g));
  await p.click('.dvgh[data-id="uA"]'); g = await grup();
  H.cek('3 dibuka: hanya room milik pembuat itu', g[1].buka === 'true' && g[1].room.join() === 'Alpha,Beta' && !g[0].room.length, JSON.stringify(g));
  await p.click('[data-a="dvm"][data-id="K1ROOMAA"]'); await H.tenang(p); g = await grup();
  H.cek('4 panel detail tetap bisa dibuka, grup tidak menutup sendiri', g[1].buka === 'true' && (await p.locator('.dvp').count()) === 1);
  H.cek('5 320px: email panjang tidak meluber', await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth && [...document.querySelectorAll('.dvgh')].every((b) => b.scrollWidth <= b.clientWidth + 1)));
  await p.click('.dvgh[data-id="uA"]'); g = await grup();
  H.cek('6 ditutup lagi', g[1].buka === 'false' && !g[1].room.length);
  await ctx.close();

  /* ---- ada room yang sedang dibuka: grup pembuatnya terbuka sendiri ---- */
  const c2 = await H.konteks(br, { viewport: { width: 320, height: 700 } }), q = await c2.newPage(); q.on('pageerror', (e) => errs.push(e.message));
  await q.addInitScript(({ seed, DEV }) => { if (!sessionStorage.getItem('__st')) { sessionStorage.setItem('__st', JSON.stringify(seed)); sessionStorage.setItem('__uid', DEV); } }, { seed, DEV });
  await q.goto(H.BASE + '?r=K2ROOMBB'); await H.tenang(q);
  const keSemua = async () => { await q.click('#role'); await H.tenang(q); await q.click('[data-go="semua"]'); await H.tenang(q); };
  const lihat = () => q.evaluate(() => [...document.querySelectorAll('#dvList .dvg')].map((g) => ({ id: g.querySelector('.dvgh').getAttribute('data-id'), buka: g.querySelector('.dvgh').getAttribute('aria-expanded'),
    room: [...g.querySelectorAll('.dvmain')].map((b) => b.getAttribute('data-id') + (/sedang dibuka/.test(b.textContent) ? '*' : '')), tampak: [...g.querySelectorAll('.dvmain')].every((b) => b.getClientRects().length > 0) })));
  const ringkas = (d) => d.map((x) => x.id + ':' + x.buka + ':' + x.room.join(',')).join(' ');
  const AWAL = 'uHilang123456:false: uA:true:K1ROOMAA,K2ROOMBB* uB:false: -:false:';
  await keSemua(); g = await lihat();
  H.cek('7 room aktif (Beta): hanya grup pembuatnya yang terbuka, grup lain tertutup', ringkas(g) === AWAL, ringkas(g));
  H.cek('8 room aktif terlihat di grup yang benar dan ditandai "sedang dibuka"', g[1].id === 'uA' && g[1].room.includes('K2ROOMBB*') && g[1].tampak, JSON.stringify(g[1]));
  await q.click('.dvgh[data-id="uB"]'); g = await lihat();
  H.cek('9 membuka grup lain: grup room aktif tetap terbuka', ringkas(g) === 'uHilang123456:false: uA:true:K1ROOMAA,K2ROOMBB* uB:true:K3ROOMCC -:false:', ringkas(g));
  await q.click('.dvgh[data-id="uB"]'); await q.click('.dvgh[data-id="uA"]'); g = await lihat();
  H.cek('10 grup room aktif bisa ditutup manual', g.every((x) => x.buka === 'false' && !x.room.length), ringkas(g));
  await q.click('[data-a="sback"]'); await H.tenang(q); await q.click('[data-go="semua"]'); await H.tenang(q); g = await lihat();
  H.cek('11 kembali ke halaman ini: pilihan menutup tidak ditimpa keadaan awal', g.every((x) => x.buka === 'false'), ringkas(g));
  await q.click('.dvgh[data-id="uA"]'); g = await lihat();
  H.cek('12 dibuka lagi manual: isinya kembali dengan room aktif', ringkas(g) === AWAL, ringkas(g));
  await c2.close();
  H.cek('Z tanpa error halaman', !errs.length, errs.join(' | '));
  await br.close();
  H.selesai();
})();
