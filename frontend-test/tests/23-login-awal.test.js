/* Halaman login pertama: isi, tata letak di layar pendek/panjang, pemulihan sesi, tautan undangan, dan jalan ke halaman Room. */
const { BASE, cek, selesai, tenang, buka } = require('../helpers');
const K = 'K1ROOMAA';

(async () => {
  const { br, ctx } = await buka();
  const errs = [];
  const halaman = async (url, siapkan, arg) => {
    const p = await ctx.newPage();
    p.on('pageerror', (e) => errs.push(String(e)));
    if (siapkan) await p.addInitScript(siapkan, arg);
    await p.goto(url);
    await tenang(p);
    return p;
  };
  const teks = (p) => p.locator('body').innerText();
  const sambut = (p) => p.locator('#sbGoogle').count();

  const p = await halaman(BASE);
  const t = await teks(p);
  cek('L1 pengunjung baru: halaman login dengan tiga manfaat, penjelasan, dan footer', (await sambut(p)) === 1 &&
    /Pantau pemasukan & pengeluaran secara transparan/.test(t) && /kode atau tautan undangan/.test(t) && /Buat dan kelola kas kelompok/.test(t) &&
    /Gunakan akun Google untuk bergabung atau membuat room/.test(t) && /Kaskita • Ziana Labs/.test(t));
  cek('L2 tanpa input kode room dan tanpa kartu anggota; hanya satu tombol', (await p.locator('#rk').count()) === 0 && !/Masuk sebagai/.test(await p.locator('#view').innerText()) && (await p.locator('#view button').count()) === 1);

  for (const [w, h] of [[320, 480], [360, 640], [390, 844], [430, 932], [844, 390]]) {
    await p.setViewportSize({ width: w, height: h });
    const r = await p.evaluate(() => {
      const k = document.querySelector('.sambut-kaki').getBoundingClientRect(), m = document.querySelector('.sambut-masuk').getBoundingClientRect(), d = document.documentElement;
      return { jarak: k.top - m.bottom, bawah: d.scrollHeight - (k.bottom + scrollY), gulir: d.scrollHeight - innerHeight, lebar: d.scrollWidth - innerWidth };
    });
    cek('L3 ' + w + 'x' + h + ': footer di bawah kartu, dekat dasar halaman, tanpa gulir samping', r.jarak >= 0 && r.bawah >= 0 && r.bawah <= 16 && r.lebar <= 0, JSON.stringify(r));
    if (h >= 844) cek('L4 ' + w + 'x' + h + ': muat tanpa gulir', r.gulir <= 0, JSON.stringify(r));
  }

  await p.click('#sbGoogle');
  await tenang(p);
  cek('L5 login berhasil: halaman Room (kode room + buat room)', (await p.locator('#rk').count()) === 1 && (await p.locator('#rn').count()) === 1 && (await sambut(p)) === 0);
  cek('L6 halaman Room tidak memakai kelas sambut', !(await p.evaluate(() => document.body.classList.contains('sambut'))));
  await p.reload();
  await tenang(p);
  cek('L7 muat ulang: sesi pulih, langsung halaman Room', (await p.locator('#rk').count()) === 1 && (await sambut(p)) === 0);

  const simpan = (K) => { sessionStorage.clear(); localStorage.setItem('kk-rooms', JSON.stringify([{ kode: K, nama: 'Room Lama' }])); localStorage.removeItem('kk-room-aktif'); };
  const p2 = await halaman(BASE, simpan, K);
  cek('L8 belum login walau ada room tersimpan: halaman login', (await sambut(p2)) === 1);
  await p2.click('#sbGoogle');
  await tenang(p2);
  cek('L9 sesudah login, room tersimpan tetap terdaftar di halaman Room', /Room Lama/.test(await teks(p2)));

  const undang = (K) => { if (!sessionStorage.getItem('__st')) sessionStorage.setItem('__st', JSON.stringify({ ['groups/' + K]: { nama: 'Room Uji', dibuat: 1 } })); };
  const p3 = await halaman(BASE + '?r=' + K, (K) => { if (!sessionStorage.getItem('__mulai')) { sessionStorage.clear(); localStorage.clear(); sessionStorage.setItem('__mulai', '1'); sessionStorage.setItem('__st', JSON.stringify({ ['groups/' + K]: { nama: 'Room Uji', dibuat: 1 } })); } }, K);
  cek('L10 tautan undangan, belum login: gerbang login room tetap tampil', (await p3.locator('[data-a="lg"]').count()) === 1);
  await p3.click('#rpill');
  await p3.locator('.kmenu, [role="menu"]').getByText(/Kelola|Room/).first().click();
  await tenang(p3);
  cek('L11 tautan undangan, belum login: menuju halaman Room diarahkan ke login', (await sambut(p3)) === 1 && (await p3.locator('#rk').count()) === 0);
  await p3.click('#sbGoogle');
  await tenang(p3);
  cek('L12 sesudah login: kode undangan tidak hilang', (await p3.evaluate(() => localStorage.getItem('kk-room-aktif'))) === K);

  const p4 = await halaman(BASE, () => { if (!sessionStorage.getItem('__mulai')) { sessionStorage.clear(); localStorage.clear(); sessionStorage.setItem('__mulai', '1'); sessionStorage.setItem('__uid', 'uLama'); } });
  cek('L13 pengguna sudah login: tidak pernah melihat halaman login', (await sambut(p4)) === 0 && (await p4.locator('#rk').count()) === 1);
  await p4.evaluate(() => firebase.auth().signOut());
  await tenang(p4);
  cek('L14 sesudah keluar: kembali ke halaman login', (await sambut(p4)) === 1);

  cek('tidak ada galat JavaScript selama uji', errs.length === 0, errs.join(' || '));
  await br.close();
  selesai();
})();
