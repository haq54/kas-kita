/* Tahap 5: label peran, kode anggota, pencarian, dan langkah awal room baru. */
const { BASE, cek, selesai, tenang, konteks, chromium } = require('../helpers');
const K = 'K1ROOMAA', R = 'groups/' + K + '/';
const akun = (u, mid) => ({ uid: u, status: 'terverifikasi', nim: '1', namaAkun: 'N', email: u + '@mail.test', ts: 1, mid, oleh: 'uHost' });
const awal = { ['groups/' + K]: { nama: 'Room Uji', dibuat: 1 }, [R + 'akses/pembuat']: { uid: 'uHost' }, [R + 'akses/roles']: { uHost: 'host', label: {} },
  [R + 'cfg/main']: { base: 5000, naik: [], periode: 'bulan', tipeAnggota: 'individu' },
  [R + 'members/mHost']: { nama: 'Hana', nim: '1', mulai: '2026-12', aktif: true, ts: 1 }, [R + 'akun/uHost']: akun('uHost', 'mHost'), [R + 'tautMid/mHost']: { uid: 'uHost', ts: 1, oleh: 'uHost' } };
const isi = Object.assign({}, awal, { [R + 'members/m1']: { nama: 'Andi', nim: '2', mulai: '2026-12', aktif: true, ts: 1 }, [R + 'akun/uA']: akun('uA', 'm1'), [R + 'tautMid/m1']: { uid: 'uA', ts: 1, oleh: 'uHost' } });

(async () => {
  const br = await chromium.launch();
  const errs = [];
  async function buka(uid, data) {
    const ctx = await konteks(br), p = await ctx.newPage();
    p.on('pageerror', (e) => errs.push(String(e)));
    await p.addInitScript(({ data, uid }) => { if (!sessionStorage.getItem('__st')) { sessionStorage.setItem('__st', JSON.stringify(data)); sessionStorage.setItem('__uid', uid); } }, { data, uid });
    await p.goto(BASE + '?r=' + K); await tenang(p);
    return { ctx, p };
  }
  const ev = async (p, sel) => { await p.evaluate((s) => document.querySelector(s).click(), sel); await tenang(p); };
  const teks = (p) => p.locator('#view').innerText();
  const peran = (p) => p.locator('#role').innerText();

  let x = await buka('uHost', awal);
  let t = await teks(x.p);
  cek('1 room baru: ada langkah awal dengan kode room', /Langkah awal/.test(t) && t.indexOf(K) > -1 && /Penautan akun/.test(t), t);
  await ev(x.p, '.c-awal [data-a="kel"]');
  cek('2 tombol "Tambah anggota" membuka Kelola anggota', (await x.p.locator('#an').count()) === 1);
  await x.ctx.close();
  x = await buka('uHost', awal);
  await ev(x.p, '.c-bayar [data-a="kby"]');
  cek('3 metode pembayaran belum diatur: tombol membuka pengaturannya', (await x.p.locator('#bd').count()) === 1);
  await x.ctx.close();

  x = await buka('uHost', isi);
  cek('4 sudah ada anggota lain: langkah awal hilang', !/Langkah awal/.test(await teks(x.p)) && (await peran(x.p)) === 'Host');
  await x.p.click('[data-t="anggota"]'); await tenang(x.p);
  t = await teks(x.p);
  cek('5 daftar anggota: kode diberi nama label', /Kode Anggota 2/.test(t), t);
  cek('6 kotak cari tidak terpotong oleh label panjang', (await x.p.locator('#q').getAttribute('placeholder')) === 'Cari nama / kode');
  await x.ctx.close();

  x = await buka('uA', isi);
  cek('7 anggota tertaut berlabel "Anggota", bukan "Tamu"', (await peran(x.p)) === 'Anggota' && !/Langkah awal/.test(await teks(x.p)), await peran(x.p));
  await x.ctx.close();
  x = await buka('uBaru', isi);
  cek('8 belum tertaut tetap "Tamu"', (await peran(x.p)) === 'Tamu', await peran(x.p));
  await x.ctx.close();

  /* header: kapsul hanya pin | peran */
  const panjang = Object.assign({}, isi, { ['groups/' + K]: { nama: 'Kas Angkatan Fisika Dua Ribu Dua Puluh Enam', dibuat: 1 } });
  for (const lebar of [320, 390]) {
    x = await buka('uA', panjang);
    await x.p.setViewportSize({ width: lebar, height: 800 }); await tenang(x.p);
    const h = await x.p.evaluate(() => ({ pin: document.querySelector('#rpill').innerText.trim(), ikon: document.querySelector('#rpill svg').getBoundingClientRect().width,
      garis: getComputedStyle(document.querySelector('#role')).borderLeftStyle, peran: document.querySelector('#role').innerText,
      potong: (() => { const e = document.querySelector('#role'), g = document.createRange(); g.selectNodeContents(e); return g.getBoundingClientRect().right > e.getBoundingClientRect().right + 0.5 || e.getBoundingClientRect().right > document.querySelector('.hero-r').getBoundingClientRect().right + 0.5; })(), lebarKapsul: document.querySelector('.hero-r').getBoundingClientRect().width }));
    cek('9 ' + lebar + 'px: kapsul berisi pin | peran, tanpa nama room', h.pin === '' && h.ikon > 0 && h.garis === 'solid' && h.peran === 'Anggota' && !h.potong && h.lebarKapsul < 130, JSON.stringify(h));
    /* area sentuh: diukur dari titik yang benar-benar mengenai tombol */
    const sentuh = await x.p.evaluate(() => ['#hedit', '#rpill', '#role'].map((q) => { const b = document.querySelector(q), r = b.getBoundingClientRect(), cx = r.x + r.width / 2, cy = r.y + r.height / 2;
      const kena = (x, y) => { const e = document.elementFromPoint(x, y); return !!e && (e === b || b.contains(e)); };
      const jauh = (dx, dy) => { let n = 0; while (n < 90 && kena(cx + dx * (n + 1), cy + dy * (n + 1))) n++; return n; };
      return [q, jauh(-1, 0) + jauh(1, 0) + 1, jauh(0, -1) + jauh(0, 1) + 1]; }));
    cek('9b ' + lebar + 'px: area sentuh pensil, pin, dan status minimal 44px', sentuh.every((s) => s[1] >= 43 && s[2] >= 43), JSON.stringify(sentuh));
    await x.p.click('#rpill'); await tenang(x.p);
    const menu = await x.p.locator('.kmenu[role="menu"]').innerText();
    cek('10 ' + lebar + 'px: ketuk pin menampilkan nama room dan pilihan room', /Kas Angkatan Fisika/.test(menu) && /Kelola room/.test(menu) && /Tambah room/.test(menu), menu);
    await x.ctx.close();
  }

  /* "Terakhir diubah" dihitung dari waktu simpan (milidetik) */
  const bayar = (ts) => Object.assign({}, isi, { [R + 'cfg/bayar']: { dompet: 'BCA', nomor: '1234567890', an: '', ts } });
  x = await buka('uA', bayar(Date.now() - 13 * 864e5));
  t = await x.p.locator('.c-bayar').innerText();
  cek('11 diubah 13 hari yang lalu tampil "13 hari lalu"', /Terakhir diubah 13 hari lalu/.test(t), t);
  await x.ctx.close();
  x = await buka('uHost', isi);
  await x.p.click('#role'); await tenang(x.p);
  for (let i = 0; i < 3 && !(await x.p.locator('#view [data-go="kelola"]').count()); i++) await ev(x.p, '[data-a="sback"]');
  await ev(x.p, '#view [data-go="kelola"]'); await ev(x.p, '#view [data-go="bayar"]');
  await x.p.fill('#bd', 'BCA'); await x.p.fill('#bn', '1234567890'); await ev(x.p, '[data-a="bsim"]');
  for (let i = 0; i < 3 && !(await x.p.locator('#nav').isVisible()); i++) await ev(x.p, '[data-a="sback"]');
  if (await x.p.locator('[data-t="home"]').isVisible()) await x.p.click('[data-t="home"]');
  await tenang(x.p);
  t = await x.p.locator('.c-bayar').innerText();
  cek('12 baru disimpan lewat pengaturan tampil "baru saja"', /Terakhir diubah baru saja/.test(t), t);
  await x.ctx.close();

  cek('Z tanpa error halaman', !errs.length, errs.join(' | '));
  await br.close();
  selesai();
})();
