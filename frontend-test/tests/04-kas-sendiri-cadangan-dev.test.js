const { fs, BASE, cek, selesai, tenang, tungguTeks, buka, konteks } = require('../helpers');
const K = 'K1ROOMAA', R = 'groups/' + K + '/', DEV = 'bjA3cKodmmfTmgh7tjWPdQoLmKb2';
(async () => {
  const { br, ctx } = await buka({ acceptDownloads: true });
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
    [R + 'members/m1']: { nama: 'Andi', nim: '3', mulai: '2026-01', aktif: true, ts: 1 },
    [R + 'pay/p1']: { mid: 'mBen', tgl: '2026-11-01', jumlah: 10000, ts: 5 },
    [R + 'akun/uHost']: akun('uHost', 'mHost', '1'), [R + 'tautMid/mHost']: { uid: 'uHost', ts: 1, oleh: 'uHost' },
    [R + 'akun/uBen']: akun('uBen', 'mBen', '2'), [R + 'tautMid/mBen']: { uid: 'uBen', ts: 1, oleh: 'uHost' },
    [R + 'akun/uA']: akun('uA', 'm1', '3'), [R + 'tautMid/m1']: { uid: 'uA', ts: 1, oleh: 'uHost' },
    [R + 'akun/uTunggu']: { uid: 'uTunggu', status: 'menunggu', nim: '9', namaAkun: 'T', email: 't@mail.test', ts: 1 },
    [R + 'klaim/m1']: { mid: 'm1', uid: 'uA', jumlah: 10000, tgl: '2026-12-01', ts: 3, status: 'pending', aid: 'a-m1-seed0001' },
    [R + 'klaim/m1/bukti/foto']: { data: 'data:image/png;base64,' + 'A'.repeat(200), ts: 3 },
    [R + 'klaimArsip/a-m1-old00001']: { mid: 'm1', jumlah: 5000, tgl: '2026-10-01', ts: 1, status: 'ditolak', putus: 2, foto: true, uid: 'uA', oleh: 'uBen' },
    [R + 'klaimArsip/a-m1-old00001/bukti/foto']: { data: 'data:image/png;base64,' + 'A'.repeat(200), ts: 1 },
  };
  seed['groups/K2ROOMBB'] = { nama: 'Room Kedua', dibuat: 1 };
  seed['groups/K2ROOMBB/akses/roles'] = { uHost2: 'host', label: {} };
  seed['groups/K2ROOMBB/cfg/main'] = { base: 10000, naik: [], periode: 'bulan', tipeAnggota: 'individu' };
  await page.addInitScript(({ seed }) => {
    if (!sessionStorage.getItem('__st')) { sessionStorage.setItem('__st', JSON.stringify(seed)); sessionStorage.setItem('__uid', 'uBen'); }
  }, { seed });
  const URL = BASE + '?r=' + K;
  const keys = (pre) => page.evaluate((pre) => Object.keys(window.__store).filter((k) => k.indexOf(pre) === 0), pre);
  const teks = () => page.locator('body').innerText();
  const w = () => tenang(page);

  // ---- A: Bendahara mencatat kas atas namanya sendiri
  await page.goto(URL); await w();
  await page.click('#nav >> text=Catat'); await w();
  cek('A0 form catat kas tampil', (await page.locator('#pm').count()) === 1);
  const optPm = await page.locator('#pm option').allInnerTexts();
  await page.selectOption('#pm', { label: optPm.find((x) => /Bendahara/.test(x)) });
  await page.fill('#pj', '10000');
  const sebelum = (await keys(R + 'pay/')).length;
  await page.click('form:has(#pm) button.btn', { force: true }); await w();
  cek('A1 catat kas untuk diri sendiri ditolak dengan penjelasan', /atas namamu sendiri/.test(await teks()));
  cek('A1 tidak ada dokumen pay baru', (await keys(R + 'pay/')).length === sebelum);
  await page.fill('#pj', '10000');
  await page.selectOption('#pm', { label: optPm.find((x) => /Andi/.test(x)) });
  await page.click('form:has(#pm) button.btn'); await w();
  cek('A2 catat kas untuk anggota lain tetap berhasil', (await keys(R + 'pay/')).length === sebelum + 1);

  // ---- B: Dev: cadangan, hapus, pulihkan
  // room dikelompokkan per pembuat: buka semua grup yang tertutup
  const bukaGrup = async () => { await page.evaluate(() => { let t; while ((t = document.querySelector('.dvgh[aria-expanded="false"]'))) t.click(); }); };
  await page.evaluate((u) => { sessionStorage.setItem('__uid', u); }, DEV);
  await page.goto(BASE + '?r=K2ROOMBB'); await w();
  await page.click('#role'); await w();
  await page.click('[data-go="semua"]'); await w();
  await bukaGrup(); await page.click('[data-a="dvm"][data-id="K1ROOMAA"]'); await w();
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 8000 }).catch(() => null), page.click('[data-a="dvb"][data-id="K1ROOMAA"]')]);
  cek('B1 cadangan terunduh', !!dl);
  let cad = null;
  if (dl) { const p = await dl.path(); cad = JSON.parse(fs.readFileSync(p, 'utf8')); }
  cek('B2 cadangan v4 memuat pembuat dari akses/pembuat', cad && cad.versi === 4 && cad.pembuat === 'uHost', cad && JSON.stringify([cad.versi, cad.pembuat]));
  cek('B2 cadangan memuat 4 akun dan 3 tautMid', cad && cad.akun.length === 4 && cad.tautMid.length === 3, cad && [cad.akun.length, cad.tautMid.length].join());
  const berkasCad = require('path').join(require('fs').mkdtempSync(require('path').join(require('os').tmpdir(), 'kaskita-')), 'cadangan-uji.json');
  cek('B2 cadangan TIDAK memuat klaim, arsip, foto', cad && !('klaim' in cad) && !('klaimArsip' in cad) && !JSON.stringify(cad).includes('base64'));

  /* tombol bisa hilang karena layar digambar ulang di antara pemeriksaan dan klik; klik hanya bila ada */
  if (cad) fs.writeFileSync(berkasCad, JSON.stringify(cad));

  const ev = (sel) => page.evaluate((sel) => { const e = document.querySelector(sel); if (e) e.click(); return !!e; }, sel);
  for (let n = 0; n < 12; n++) {
    if (await page.locator('#dk').count()) break;
    await bukaGrup();
    if (await page.locator('.dvp [data-a="dh"][data-id="K1ROOMAA"]').count()) await ev('.dvp [data-a="dh"][data-id="K1ROOMAA"]');
    else if (await page.locator('[data-a="dvm"][data-id="K1ROOMAA"]').count()) await ev('[data-a="dvm"][data-id="K1ROOMAA"]');
    await w();
  }
  await page.evaluate((K) => { document.querySelector('#dk').value = K; document.querySelector('[data-a="dh2"]').click(); }, K); await w();
  const sisa = (await keys('groups/' + K));
  cek('B3 hapus room: seluruh dokumen room, identitas, klaim, arsip, foto hilang', sisa.length === 0, sisa.join(', '));
  cek('B3 audit Dev tetap ada', (await keys('audit')).length >= 1);

  // pulihkan
  await page.click('#role'); await w();
  await page.click('[data-go="semua"]'); await w();
  await page.setInputFiles('#dvf', berkasCad); await w();
  await ev('[data-a="dvr"]'); await w();
  const root = await page.evaluate((K) => window.__store['groups/' + K], K);
  cek('B4 pulih: dokumen room hanya nama dan dibuat', root && Object.keys(root).sort().join() === 'dibuat,nama', JSON.stringify(root));
  const pb = await page.evaluate((R) => window.__store[R + 'akses/pembuat'], R);
  cek('B4 pulih: akses/pembuat kembali', pb && pb.uid === 'uHost', JSON.stringify(pb));
  cek('B4 pulih: 4 akun', (await keys(R + 'akun/')).length === 4);
  const tm = await page.evaluate((R) => Object.keys(window.__store).filter((k) => k.indexOf(R + 'tautMid/') === 0).map((k) => window.__store[k]), R);
  cek('B4 pulih: 3 tautMid, oleh = UID Dev, uid sesuai', tm.length === 3 && tm.every((t) => t.oleh === DEV && /^u/.test(t.uid)), JSON.stringify(tm));
  cek('B4 pulih: anggota dan kas kembali', (await keys(R + 'members/')).length === 3 && (await keys(R + 'pay/')).length === 2);
  cek('B4 pulih: klaim dan arsip memang tidak ikut', (await keys(R + 'klaim')).length === 0);
  cek('tidak ada galat JavaScript', errs.length === 0, errs.join(' || '));
  await br.close();
  selesai();
})();
