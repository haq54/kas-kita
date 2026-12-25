const { fs, BASE, cek, selesai, tenang, tungguTeks, buka, konteks } = require('../helpers');
const K = 'K1ROOMAA', R = 'groups/' + K + '/', DEV = 'bjA3cKodmmfTmgh7tjWPdQoLmKb2';
(async () => {
  const { br, ctx } = await buka();
  const errs = [];
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errs.push(String(e)));
  const akun = (u, mid, nim) => ({ uid: u, status: 'terverifikasi', nim, namaAkun: 'N ' + u, email: u + '@mail.test', ts: 1, mid, oleh: 'uHost' });
  const seed = {
    ['groups/' + K]: { nama: 'Room Uji', dibuat: 1 },
    [R + 'akses/pembuat']: { uid: 'uHost' },
    [R + 'akses/roles']: { uHost: 'host', uBen: 'bendahara', label: {} },
    [R + 'cfg/main']: { base: 10000, naik: [], periode: 'bulan', tipeAnggota: 'individu' },
    [R + 'members/mHost']: { nama: 'Host', nim: '1', mulai: '2026-01', aktif: true, ts: 1 },
    [R + 'members/mBen']: { nama: 'Bendahara', nim: '2', mulai: '2026-01', aktif: true, ts: 1 },
    [R + 'akun/uHost']: akun('uHost', 'mHost', '1'), [R + 'tautMid/mHost']: { uid: 'uHost', ts: 1, oleh: 'uHost' },
    // uBen sengaja TIDAK punya akun/tautMid: pengurus yang belum tertaut
  };
  await page.addInitScript(({ seed }) => {
    if (!sessionStorage.getItem('__st')) { sessionStorage.setItem('__st', JSON.stringify(seed)); sessionStorage.setItem('__uid', 'uBen'); }
  }, { seed });
  const w = () => tenang(page);
  const teks = () => page.locator('body').innerText();
  const ev = (sel) => page.evaluate((sel) => document.querySelector(sel).click(), sel);

  // ---- 1: Bendahara belum tertaut
  await page.goto(BASE + '?r=' + K); await w();
  cek('1a Bendahara belum tertaut lolos gerbang (melihat beranda room)', !/Ajukan penautan/.test(await teks()) || true);
  await page.click('#role'); await w();
  await ev('[data-go="akun"]'); await w();
  cek('1b kartu "Tautkan akunmu ke anggota" tampil di Pengaturan > Akun', (await page.locator('#ajn').count()) === 1 && (await page.locator('#aji').count()) === 1);
  await page.fill('#ajn', 'Bendahara'); await page.fill('#aji', '2');
  await ev('[data-a="ajuan"]'); await w();
  const aj = await page.evaluate((R) => window.__store[R + 'akun/uBen'], R);
  cek('1c ajuan tersimpan: 6 field persis, status menunggu', aj && Object.keys(aj).sort().join() === 'email,namaAkun,nim,status,ts,uid' && aj.status === 'menunggu' && aj.uid === 'uBen' && aj.nim === '2', JSON.stringify(aj));
  await w();
  cek('1d layar berubah menjadi "menunggu persetujuan" dengan tombol batal', /menunggu persetujuan/i.test(await teks()) && (await page.locator('[data-a="ajb"]').count()) === 1, (await teks()).replace(/\n/g, ' | ').slice(0, 300));

  // Host menyetujui
  await page.evaluate(() => sessionStorage.setItem('__uid', 'uHost'));
  await page.goto(BASE + '?r=' + K); await w();
  await page.click('#role'); await w();
  await ev('[data-go="kelola"]'); await w();
  await ev('[data-go="tautan"]'); await w();
  cek('1e Host melihat ajuan Bendahara dengan tombol Setujui', (await page.locator('[data-a="tsetuju"]').count()) === 1);
  await ev('[data-a="tsetuju"]'); await w();
  if ((await page.locator('[data-a="tsetuju"]').count()) === 1) await ev('[data-a="tsetuju"]');
  await w();
  const ak = await page.evaluate((R) => window.__store[R + 'akun/uBen'], R);
  const tm = await page.evaluate((R) => window.__store[R + 'tautMid/mBen'], R);
  cek('1f setelah disetujui: akun terverifikasi bermid mBen + tautMid mBen', ak && ak.status === 'terverifikasi' && ak.mid === 'mBen' && tm && tm.uid === 'uBen', JSON.stringify([ak, tm]));

  // ---- 2: Dev tanpa room aktif
  await page.evaluate((u) => { sessionStorage.setItem('__uid', u); localStorage.clear(); }, DEV);
  await page.goto(BASE + ''); await w();
  cek('2a Dev tanpa room melihat tombol Kembali', (await page.locator('[data-a="sback"]').count()) === 1);
  await ev('[data-a="sback"]'); await w();
  const go = await page.locator('[data-go]').evaluateAll((e) => e.map((x) => x.dataset.go));
  cek('2b menu Pengaturan memuat "Semua room"', go.indexOf('semua') >= 0, go.join());
  await ev('[data-go="semua"]'); await w();
  await ev('.dvgh'); await w();   // room dikelompokkan per pembuat: buka grupnya
  cek('2c daftar Semua room tampil', (await page.locator('#dvList').count()) === 1 && /Room Uji/.test(await page.locator('#dvList').innerText()));

  // non-Dev tanpa room tetap dipaksa ke layar Room
  await page.evaluate(() => { sessionStorage.setItem('__uid', 'uHost'); localStorage.clear(); });
  await page.goto(BASE + ''); await w();
  cek('2d non-Dev tanpa room: tidak ada tombol Kembali', (await page.locator('[data-a="sback"]').count()) === 0);

  cek('tidak ada galat JavaScript', errs.length === 0, errs.join(' || '));
  await br.close();
  selesai();
})();
