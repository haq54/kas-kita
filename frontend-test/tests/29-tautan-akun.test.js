/* A1: penautan akun ke anggota yang sudah ada, termasuk akun Dev, koneksi putus, dan kode yang tidak cocok. */
const { BASE, cek, selesai, tenang, konteks, chromium } = require('../helpers');
const DEV = 'bjA3cKodmmfTmgh7tjWPdQoLmKb2';
const K = 'K1ROOMAA', R = 'groups/' + K + '/';
const akun = (u, mid, nim) => ({ uid: u, status: 'terverifikasi', nim, namaAkun: 'N ' + u, email: u + '@mail.test', ts: 1, mid, oleh: 'uHost' });
const seed = (roles) => ({
  ['groups/' + K]: { nama: 'Room Uji', dibuat: 1 },
  [R + 'akses/pembuat']: { uid: 'uHost' },
  [R + 'akses/roles']: Object.assign({ uHost: 'host', label: {} }, roles || {}),
  [R + 'cfg/main']: { base: 10000, naik: [], periode: 'bulan', tipeAnggota: 'individu' },
  [R + 'members/mHost']: { nama: 'Host', nim: '1', mulai: '2026-01', aktif: true, ts: 1 },
  [R + 'members/m1']: { nama: 'Andi', nim: '3', mulai: '2026-01', aktif: true, ts: 1 },
  [R + 'members/m2']: { nama: 'Haqi', nim: '7', mulai: '2026-01', aktif: true, ts: 1 },
  [R + 'akun/uHost']: akun('uHost', 'mHost', '1'), [R + 'tautMid/mHost']: { uid: 'uHost', ts: 1, oleh: 'uHost' },
  [R + 'akun/uA']: akun('uA', 'm1', '3'), [R + 'tautMid/m1']: { uid: 'uA', ts: 1, oleh: 'uHost' },
});

(async () => {
  const br = await chromium.launch();
  const errs = [];
  async function buka(uid, data) {
    const ctx = await konteks(br), p = await ctx.newPage();
    p.on('pageerror', (e) => errs.push(String(e)));
    p.on('dialog', (d) => d.accept());
    await p.addInitScript(({ data, uid }) => {
      if (!sessionStorage.getItem('__st')) { sessionStorage.setItem('__st', JSON.stringify(data)); sessionStorage.setItem('__uid', uid); }
    }, { data, uid });
    await p.goto(BASE + '?r=' + K); await tenang(p);
    return { ctx, p };
  }
  const ev = async (p, sel) => { const ada = await p.evaluate((sel) => { const e = document.querySelector(sel); if (e) e.click(); return !!e; }, sel); await tenang(p); return ada; };
  const teks = (p) => p.locator('#view').innerText();
  const jumlah = (p, c) => p.evaluate((pre) => Object.keys(window.__store).filter((k) => k.indexOf(pre) === 0).length, R + c + '/');
  const kirim = async (p, nama, kode) => { await p.fill('#ajn', nama); await p.fill('#aji', kode); await ev(p, '[data-a="ajuan"]'); };
  const keAkun = async (p) => { await p.click('#role'); await tenang(p); await ev(p, '[data-go="akun"]'); };

  /* A: pengguna biasa, online */
  let x = await buka('uBaru', seed());
  await kirim(x.p, 'Haqi', '7');
  cek('A1 online: status menunggu dan menyatakan sudah terkirim', /Menunggu persetujuan/.test(await teks(x.p)) && /sudah terkirim/.test(await teks(x.p)), await teks(x.p));
  cek('A2 layar menunggu menjelaskan kode tidak cocok atau sudah dipakai', /tidak cocok|sudah dipakai/.test(await teks(x.p)), await teks(x.p));
  await x.p.reload(); await tenang(x.p);
  cek('A3 buka ulang: tetap menunggu, satu dokumen akun, anggota tidak bertambah', /Menunggu persetujuan/.test(await teks(x.p)) && (await jumlah(x.p, 'akun')) === 3 && (await jumlah(x.p, 'members')) === 3);
  await x.ctx.close();

  /* B: offline: tidak boleh mengaku terkirim */
  x = await buka('uBaru', seed());
  await x.p.evaluate(() => window.__net(false));
  await kirim(x.p, 'Haqi', '7');
  let t = await teks(x.p);
  cek('B1 offline: belum terkirim, tidak mengaku terkirim', /Belum terkirim/.test(t) && !/sudah terkirim/.test(t), t);
  await x.p.evaluate(() => window.__net(true)); await tenang(x.p);
  t = await teks(x.p);
  cek('B2 tersambung lagi: berubah menjadi terkirim tanpa muat ulang', /sudah terkirim/.test(t) && !/Belum terkirim/.test(t), t);
  cek('B3 tetap satu dokumen akun', (await jumlah(x.p, 'akun')) === 3);
  await x.ctx.close();

  /* C: akun Dev */
  x = await buka(DEV, seed({ [DEV]: 'bendahara' }));
  await keAkun(x.p);
  cek('C1 Dev pengurus belum tertaut: ada form penautan di Akun', (await x.p.locator('#aji').count()) === 1, await teks(x.p));
  cek('C2 teks Dev tidak mengklaim "belum bisa mencatat"', !/belum bisa mencatat/.test(await teks(x.p)));
  if (await x.p.locator('#aji').count()) await kirim(x.p, 'Haqi', '7');
  const a = await x.p.evaluate((k) => window.__store[k], R + 'akun/' + DEV);
  cek('C3 ajuan Dev tersimpan menunggu', a && a.status === 'menunggu' && a.nim === '7', JSON.stringify(a));
  await x.p.evaluate(() => sessionStorage.setItem('__uid', 'uHost'));
  await x.p.reload(); await tenang(x.p);
  await x.p.click('#role'); await tenang(x.p); await ev(x.p, '[data-go="kelola"]'); await ev(x.p, '[data-go="tautan"]');
  await ev(x.p, '[data-a="tsetuju"]'); await ev(x.p, '[data-a="tsetuju"]');
  const b = await x.p.evaluate((k) => window.__store[k], R + 'akun/' + DEV);
  cek('C4 pengurus lain menyetujui: Dev tertaut ke anggota yang sudah ada', b && b.status === 'terverifikasi' && b.mid === 'm2' && (await jumlah(x.p, 'members')) === 3, JSON.stringify(b));
  await x.p.evaluate((u) => sessionStorage.setItem('__uid', u), DEV);
  await x.p.reload(); await tenang(x.p); await keAkun(x.p);
  cek('C5 sesudah tertaut: form hilang', (await x.p.locator('#aji').count()) === 0);
  await x.ctx.close();
  x = await buka(DEV, seed());
  await keAkun(x.p);
  cek('C6 Dev tanpa peran di room orang lain: tidak ada form penautan', (await x.p.locator('#aji').count()) === 0);
  await x.ctx.close();

  /* D: sisi pengurus: kode tidak ditemukan vs sudah tertaut; titik masuk */
  const s = seed({ uBen: 'bendahara' });
  s[R + 'akun/u9'] = { uid: 'u9', status: 'menunggu', nim: '999', namaAkun: 'Tak Ada', email: 'u9@mail.test', ts: 2 };
  s[R + 'akun/u3'] = { uid: 'u3', status: 'menunggu', nim: '3', namaAkun: 'Dipakai', email: 'u3@mail.test', ts: 3 };
  x = await buka('uBen', s);
  await x.p.click('#role'); await tenang(x.p); await ev(x.p, '[data-go="kelola"]'); await ev(x.p, '[data-go="tautan"]');
  t = await teks(x.p);
  cek('D1 kode tidak ditemukan dibedakan', /Tidak ada anggota dengan Kode Anggota 999/.test(t), t);
  cek('D2 kode sudah tertaut dibedakan', /dengan Kode Anggota 3 sudah tertaut ke akun lain/.test(t), t);
  cek('D3 pengurus belum tertaut diarahkan ke form dari halaman Penautan', (await ev(x.p, '#view [data-go="akun"]')) && (await x.p.locator('#aji').count()) === 1);
  await x.ctx.close();

  cek('tidak ada galat JavaScript', errs.length === 0, errs.join(' || '));
  await br.close();
  selesai();
})();
