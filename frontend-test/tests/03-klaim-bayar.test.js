const { fs, BASE, cek, selesai, tenang, tungguTeks, buka, konteks } = require('../helpers');
const K = 'K1ROOMAA', R = 'groups/' + K + '/';
const FOTOSEED = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAIAAABLbSncAAAAoUlEQVR4nGNgkLeLrZm96+YPcbPQksmbLn7g1/PN6V51ksEyonza1iufhQwD8vvWnnnNpemR3rb0yGMmhqKJG86/49XxzupccfwZq4pzUuOC/ff+ylgzrD71kkPdLbVl8aGHKKYyPGFWckyon7f3zm8pFFMZZG2iq2buuP5N1CQYxVSGsNIpmy99FND3y+1BMZWhf93ZN9xanhnty46imAoAl+ReAW82GTcAAAAASUVORK5CYII=';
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
    [R + 'cfg/bayar']: { dompet: 'Dana', nomor: '081234567890', an: 'Bendahara', ts: 1 },
    [R + 'members/mHost']: { nama: 'Host', nim: '1', mulai: '2026-01', aktif: true, ts: 1 },
    [R + 'members/mBen']: { nama: 'Bendahara', nim: '2', mulai: '2026-01', aktif: true, ts: 1 },
    [R + 'members/m1']: { nama: 'Andi', nim: '3', mulai: '2026-01', aktif: true, ts: 1 },
    [R + 'akun/uHost']: akun('uHost', 'mHost', '1'), [R + 'tautMid/mHost']: { uid: 'uHost', ts: 1, oleh: 'uHost' },
    [R + 'akun/uBen']: akun('uBen', 'mBen', '2'), [R + 'tautMid/mBen']: { uid: 'uBen', ts: 1, oleh: 'uHost' },
    [R + 'akun/uA']: akun('uA', 'm1', '3'), [R + 'tautMid/m1']: { uid: 'uA', ts: 1, oleh: 'uHost' },
  };
  await page.addInitScript(({ seed }) => {
    if (!sessionStorage.getItem('__st')) { sessionStorage.setItem('__st', JSON.stringify(seed)); sessionStorage.setItem('__uid', 'uA'); }
  }, { seed });
  const URL = BASE + '?r=' + K;
  const st = (k) => page.evaluate((k) => window.__store[k], k);
  const teks = () => page.locator('body').innerText();
  const w = () => tenang(page);

  // ---- A: anggota mengirim klaim
  await page.goto(URL); await w();
  await page.click('[data-a="byb"]'); await w();
  await page.click('[data-a="byn"]'); await w();
  await page.click('[data-a="byn"]'); await w();
  await page.check('#bysetuju'); await page.click('[data-a="byn"]'); await w();
  cek('A1 form klaim tampil untuk anggota tertaut', (await page.locator('#kf').count()) === 1);
  await page.evaluate(async () => {
    const c = document.createElement('canvas'); c.width = 300; c.height = 300;
    const g = c.getContext('2d'); for (let i = 0; i < 400; i++) { g.fillStyle = 'rgb(' + (i * 7 % 255) + ',' + (i * 13 % 255) + ',' + (i * 29 % 255) + ')'; g.fillRect(i % 20 * 15, (i / 20 | 0) * 15, 15, 15); }
    const blob = await new Promise((r) => c.toBlob(r, 'image/png'));
    const dt = new DataTransfer(); dt.items.add(new File([blob], 'bukti.png', { type: 'image/png' }));
    const f = document.querySelector('#kf'); f.files = dt.files; f.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await w();
  await page.fill('#kj', '10000'); await w();
  await page.click('#kkirim'); await w();
  const kl = await st(R + 'klaim/m1');
  cek('A2 klaim: tepat 7 field yang diizinkan Rules', kl && Object.keys(kl).sort().join() === 'aid,jumlah,mid,status,tgl,ts,uid', JSON.stringify(kl && Object.assign({}, kl, { })));
  cek('A2 uid dari sesi, mid dari akun tertaut, status pending', kl && kl.uid === 'uA' && kl.mid === 'm1' && kl.status === 'pending' && kl.jumlah === 10000);
  cek('A2 aid berformat a-{mid}-{4..40 karakter}, total <= 64', kl && /^a-m1-[A-Za-z0-9_-]{4,40}$/.test(kl.aid) && kl.aid.length <= 64, kl && kl.aid);
  const fb = await st(R + 'klaim/m1/bukti/foto');
  cek('A3 bukti foto tersimpan (101..800000 karakter)', fb && typeof fb.data === 'string' && fb.data.length > 100 && fb.data.length <= 800000, fb && fb.data.length);
  const wh = await page.evaluate(() => JSON.parse(sessionStorage.getItem('__w') || '[]'));
  cek('A4 anggota biasa: query klaim difilter uid sendiri', wh.some((x) => x === 'groups/' + K + '/klaim|uid==uA'), JSON.stringify(wh));
  cek('A5 anggota melihat klaimnya menunggu konfirmasi (tidak bisa kirim dobel)', /Menunggu konfirmasi bendahara/.test(await teks()));

  // ---- B: Bendahara menyetujui klaim anggota
  await page.evaluate(() => { sessionStorage.setItem('__uid', 'uBen'); sessionStorage.removeItem('__w'); });
  await page.goto(URL); await w();
  cek('B1 pengurus melihat kartu "Menunggu konfirmasi (1)"', /Menunggu konfirmasi \(1\)/.test(await teks()));
  const wh2 = await page.evaluate(() => JSON.parse(sessionStorage.getItem('__w') || '[]'));
  cek('B2 pengurus: query klaim TANPA filter (boleh membaca semua)', !wh2.some((x) => /klaim\|uid/.test(x)), JSON.stringify(wh2));
  await page.click('[data-a="klb"]'); await w();
  cek('B3 bukti terbuka, tombol Setujui tampil untuk klaim orang lain', (await page.locator('[data-a="kset"]').count()) === 1);
  await page.click('[data-a="kset"]'); await w();
  const aid = kl.aid;
  const ar = await st(R + 'klaimArsip/' + aid);
  cek('B4 klaim dan bukti terhapus', (await st(R + 'klaim/m1')) === undefined && (await st(R + 'klaim/m1/bukti/foto')) === undefined);
  cek('B4 arsip memakai ID = aid, 9 field persis, uid pemilik, oleh = Bendahara', ar && Object.keys(ar).sort().join() === 'foto,jumlah,mid,oleh,putus,status,tgl,ts,uid' && ar.uid === 'uA' && ar.oleh === 'uBen' && ar.status === 'disetujui' && ar.foto === true && ar.ts === kl.ts && ar.jumlah === kl.jumlah, JSON.stringify(ar));
  cek('B4 foto arsip ada', !!(await st(R + 'klaimArsip/' + aid + '/bukti/foto')));
  const lg = await st(R + 'log/' + aid);
  cek('B4 riwayat berID sama dengan aid dan memuat uid pengurus', lg && lg.uid === 'uBen', JSON.stringify(lg));
  const pays = await page.evaluate((R) => Object.keys(window.__store).filter((k) => k.indexOf(R + 'pay/') === 0).map((k) => window.__store[k]), R);
  cek('B4 pembayaran tercatat untuk anggota', pays.length === 1 && pays[0].mid === 'm1' && pays[0].jumlah === 10000 && Object.keys(pays[0]).sort().join() === 'jumlah,mid,tgl,ts', JSON.stringify(pays));

  // ---- C: klaim milik Bendahara sendiri
  await page.evaluate((R) => {
    const s = window.__store;
    s[R + 'klaim/mBen'] = { mid: 'mBen', uid: 'uBen', jumlah: 10000, tgl: '2026-12-14', ts: 2, status: 'pending', aid: 'a-mBen-seed0001' };
    s[R + 'klaim/mBen/bukti/foto'] = { data: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAIAAABLbSncAAAAoUlEQVR4nGNgkLeLrZm96+YPcbPQksmbLn7g1/PN6V51ksEyonza1iufhQwD8vvWnnnNpemR3rb0yGMmhqKJG86/49XxzupccfwZq4pzUuOC/ff+ylgzrD71kkPdLbVl8aGHKKYyPGFWckyon7f3zm8pFFMZZG2iq2buuP5N1CQYxVSGsNIpmy99FND3y+1BMZWhf93ZN9xanhnty46imAoAl+ReAW82GTcAAAAASUVORK5CYII=', ts: 2 };
    sessionStorage.setItem('__st', JSON.stringify(s));
    window.__notify();
  }, R);
  await w();
  await page.click('[data-a="klb"]'); await w();
  const t = await teks();
  cek('C1 klaim sendiri (ada Host lain): tidak ada tombol Setujui/Tolak', (await page.locator('[data-a="kset"]').count()) === 0 && (await page.locator('[data-a="ktol"]').count()) === 0 && /klaimmu sendiri/.test(t));

  // ---- D: Host memutuskan klaim Bendahara
  await page.evaluate(() => { sessionStorage.setItem('__uid', 'uHost'); });
  await page.goto(URL); await w();
  await page.click('[data-a="klb"]'); await w();
  cek('D1 Host melihat tombol Setujui untuk klaim Bendahara', (await page.locator('[data-a="kset"]').count()) === 1);
  await page.click('[data-a="kset"]'); await w();
  const ar2 = await st(R + 'klaimArsip/a-mBen-seed0001');
  cek('D2 keputusan Host atas klaim Bendahara: arsip oleh uHost, uid uBen', ar2 && ar2.oleh === 'uHost' && ar2.uid === 'uBen' && (await st(R + 'klaim/mBen')) === undefined, JSON.stringify(ar2));

  cek('tidak ada galat JavaScript', errs.length === 0, errs.join(' || '));
  await br.close();
  selesai();
})();
