/* A3: siapa bisa melihat apa, dan penjelasan kode anggota di tiap kondisi identitas. Keamanan sebenarnya diuji di rules-test. */
const { BASE, cek, selesai, tenang, konteks, chromium } = require('../helpers');
const K = 'K1ROOMAA', R = 'groups/' + K + '/';
const akun = (u, mid, nim) => ({ uid: u, status: 'terverifikasi', nim, namaAkun: 'N ' + u, email: u + '@mail.test', ts: 1, mid, oleh: 'uHost' });
const seed = (cfg, extra) => Object.assign({
  ['groups/' + K]: { nama: 'Room Uji', dibuat: 1 },
  [R + 'akses/pembuat']: { uid: 'uHost' },
  [R + 'akses/roles']: { uHost: 'host', uB: 'bendahara', label: {} },
  [R + 'cfg/main']: Object.assign({ base: 10000, naik: [], periode: 'bulan', tipeAnggota: 'individu' }, cfg || {}),
  [R + 'members/mHost']: { nama: 'Hostina', nim: '1001', mulai: '2026-01', aktif: true, ts: 1 },
  [R + 'members/m1']: { nama: 'Andini', nim: '1003', mulai: '2026-01', aktif: true, ts: 1 },
  [R + 'members/m2']: { nama: 'Zulfikar', nim: '', mulai: '2026-01', aktif: true, ts: 1 },
  [R + 'akun/uHost']: akun('uHost', 'mHost', '1001'), [R + 'tautMid/mHost']: { uid: 'uHost', ts: 1, oleh: 'uHost' },
  [R + 'akun/uA']: akun('uA', 'm1', '1003'), [R + 'tautMid/m1']: { uid: 'uA', ts: 1, oleh: 'uHost' },
  [R + 'akun/uP']: { uid: 'uP', status: 'menunggu', nim: '9999', namaAkun: 'Pemohon', email: 'p@mail.test', ts: 2 },
}, extra || {});

(async () => {
  const br = await chromium.launch();
  const errs = [];
  async function buka(uid, data) {
    const ctx = await konteks(br), p = await ctx.newPage();
    p.on('pageerror', (e) => errs.push(String(e)));
    await p.addInitScript(({ data, uid }) => {
      if (!sessionStorage.getItem('__st')) { sessionStorage.setItem('__st', JSON.stringify(data)); sessionStorage.setItem('__uid', uid); }
    }, { data, uid });
    await p.goto(BASE + '?r=' + K); await tenang(p);
    return { ctx, p };
  }
  const ev = async (p, sel) => { await p.evaluate((s) => { const e = document.querySelector(s); if (e) e.click(); }, sel); await tenang(p); };
  const teks = (p) => p.locator('#view').innerText();
  const set = async (p, sub) => { await p.click('#role'); await tenang(p); await ev(p, '[data-a="sback"]'); await ev(p, '[data-go="' + sub + '"]'); };
  const keSub = async (p, sub) => { await p.click('#role'); await tenang(p); await ev(p, '[data-go="kelola"]'); await ev(p, '[data-go="' + sub + '"]'); };
  const bocor = /Andini|Zulfikar|1003|1001/;

  /* A: hanya punya kode room, dan pemohon yang menunggu: tidak ada nama/kode anggota di layar */
  let x = await buka('uBaru', seed({ kodeLabel: 'NIM' }));
  let t = await teks(x.p);
  cek('A1 belum terhubung: tanpa nama atau kode anggota lain', !bocor.test(t), t);
  cek('A2 belum terhubung: diberi tahu minta kode ke pengurus bila belum punya', /belum (punya|tahu)[^]*pengurus/i.test(t), t);
  await x.ctx.close();
  x = await buka('uP', seed());
  t = await teks(x.p);
  cek('A3 menunggu: tanpa nama atau kode anggota lain', /Menunggu persetujuan/.test(t) && !bocor.test(t), t);
  await x.ctx.close();

  /* B: anggota biasa terverifikasi: melihat nama dan kode (transparansi), tidak melihat penautan */
  x = await buka('uA', seed({ kodeLabel: 'NIM' }));
  await x.p.click('[data-t="anggota"]'); await tenang(x.p);
  t = await teks(x.p);
  cek('B1 anggota: melihat nama dan NIM anggota lain', /Zulfikar/.test(t) && /1001/.test(t), t);
  await set(x.p, 'tentang');
  t = await teks(x.p);
  cek('B2 Tentang: tidak mengaku data bisa dilihat siapa saja yang tahu kode room', !/dilihat siapa saja/.test(t), t);
  cek('B3 Tentang: menyebut siapa yang bisa membaca (pengurus, akun tertaut, pengelola aplikasi)', /pengurus/i.test(t) && /tertaut/.test(t) && /pengelola aplikasi/.test(t), t);
  await set(x.p, 'room');
  t = await teks(x.p);
  cek('B4 halaman Room: kode room saja tidak cukup, anggota perlu menautkan akun', !/supaya bisa melihat kas/.test(t) && /tautkan|menautkan/i.test(t), t);
  await x.ctx.close();

  /* C: pengurus: label room dipakai di penautan, bukan "NIM" */
  x = await buka('uHost', seed({ kodeLabel: 'No. Absen' }));
  await keSub(x.p, 'tautan');
  t = await teks(x.p);
  cek('C1 penautan memakai label room', /No\. Absen diajukan/.test(t) && !/NIM/.test(t), t);
  cek('C2 ada anggota tanpa kode: dijelaskan belum bisa menautkan akun', /1 anggota belum punya No\. Absen/.test(t), t);
  await x.ctx.close();
  x = await buka('uB', seed({ kodeLabel: 'No. Absen' }));
  await x.p.click('#role'); await tenang(x.p); await ev(x.p, '[data-go="akun"]');
  t = await teks(x.p);
  cek('C3 pengurus belum tertaut: form memakai label room', /No\. Absen/.test(t) && !/NIM(?! atau)/.test(t) && (await x.p.locator('#aji').getAttribute('placeholder')) === 'No. Absen', t);
  await x.ctx.close();

  /* D: kolom kode disembunyikan */
  x = await buka('uHost', seed({ kodeTampil: false }));
  await keSub(x.p, 'tautan');
  t = await teks(x.p);
  cek('D1 penautan: diberi tahu kolom kode disembunyikan dan cara menyalakannya', /disembunyikan/.test(t) && /Kelola anggota/.test(t), t);
  await keSub(x.p, 'anggota');
  t = await teks(x.p);
  cek('D2 pengaturan label: menjelaskan tanpa kode anggota tidak bisa menautkan akun', /tidak bisa menautkan akun/.test(t), t);
  await x.ctx.close();

  cek('Z tanpa error halaman', !errs.length, errs.join(' | '));
  await br.close();
  selesai();
})();
