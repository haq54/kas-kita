const { chromium, fs, BASE, cek, selesai, tenang, tungguTeks, buka, konteks } = require('../helpers');
const K = 'K1ROOMAA', R = 'groups/' + K + '/';
const akun = (u, mid, nim) => ({ uid: u, status: 'terverifikasi', nim, namaAkun: 'N ' + u, email: u + '@mail.test', ts: 1, mid, oleh: 'uHost' });
function seedBase(cfgExtra) {
  return {
    ['groups/' + K]: { nama: 'Room Uji', dibuat: 1 },
    [R + 'akses/pembuat']: { uid: 'uHost' },
    [R + 'akses/roles']: { uHost: 'host', label: {} },
    [R + 'cfg/main']: Object.assign({ base: 10000, naik: [], periode: 'bulan', tipeAnggota: 'individu', kodeLabel: 'Kode coba', kodeTampil: true, kodeJenis: 'angka', kodeDigit: 4 }, cfgExtra || {}),
    [R + 'members/mHost']: Object.assign({ nama: 'Host', nim: '', mulai: '2026-01', aktif: true, ts: 1 }, cfgExtra && cfgExtra.tipeAnggota === 'kelompok' ? { jumlah: [{ dari: '2026-01', n: 1 }] } : {}),
    [R + 'members/m1']: Object.assign({ nama: 'Andi', nim: '1234', mulai: '2026-01', aktif: true, ts: 1 }, cfgExtra && cfgExtra.tipeAnggota === 'kelompok' ? { jumlah: [{ dari: '2026-01', n: 2 }] } : {}),
    [R + 'akun/uHost']: akun('uHost', 'mHost', ''), [R + 'tautMid/mHost']: { uid: 'uHost', ts: 1, oleh: 'uHost' },
  };
}
(async () => {
  const br = await chromium.launch();
  async function buka(cfgExtra) {
    const ctx = await konteks(br, );
    const page = await ctx.newPage();
    page.errs = [];
    page.on('pageerror', (e) => page.errs.push(String(e)));
    await page.addInitScript(({ seed }) => {
      sessionStorage.setItem('__st', JSON.stringify(seed)); sessionStorage.setItem('__uid', 'uHost');
      window.__clip = null;
      Object.defineProperty(navigator, 'clipboard', { value: { writeText: (t) => { window.__clip = t; return Promise.resolve(); } }, configurable: true });
    }, { seed: seedBase(cfgExtra) });
    await page.goto(BASE + '?r=' + K); await tenang(page);
    await page.click('#role'); await tenang(page);
    await page.evaluate(() => document.querySelector('[data-go="kelola"]').click()); await tenang(page);
    await page.evaluate(() => document.querySelector('[data-go="anggota"]').click()); await tenang(page);
    return page;
  }
  const ev = (p, sel) => p.evaluate((sel) => document.querySelector(sel).click(), sel);
  const memb = (p) => p.evaluate((R) => Object.keys(window.__store).filter((k) => k.indexOf(R + 'members/') === 0).map((k) => Object.assign({ id: k.split('/').pop() }, window.__store[k])), R);

  const baris = async (p) => p.locator('#ipv .pv').evaluateAll((els) => els.map((e) => [...e.querySelectorAll('span')].map((x) => x.textContent.trim()).join('|')));

  // ---- A: individu, huruf-angka tanpa digit (perbaikan pengurai)
  let p = await buka({ kodeJenis: 'huruf-angka', kodeDigit: undefined });
  await p.fill('#ib', 'Aa, AB\nBb, K7M2X\nCc\tA1\nDd\nAhmad Putra\nEe; KMPQR');
  await ev(p, '[data-a="ipr"]'); await tenang(p);
  let b = await baris(p);
  const kode = (n) => (b.find((x) => x.split('|')[1] === n) || '').split('|')[2];
  cek('A1 kode huruf tanpa digit dikenali bila dipisah koma/titik koma (AB, KMPQR); kode ber-digit tetap', kode('Aa') === 'AB' && kode('Ee') === 'KMPQR' && kode('Bb') === 'K7M2X' && kode('Cc') === 'A1', JSON.stringify(b));
  cek('A2 nama tanpa pemisah tidak diambil sebagai kode (Ahmad Putra, Dd kosong)', kode('Ahmad Putra') === '' && kode('Dd') === '', JSON.stringify(b));
  cek('A3 kode sah berstatus siap; yang kosong perlu dicek', /4 siap, 2 perlu dicek/.test(await p.locator('#ipv').innerText()), (await p.locator('#ipv').innerText()).slice(0, 80));
  await p.context().close();

  // ---- A2: jenis angka tidak berubah (regresi)
  p = await buka({ kodeJenis: 'angka', kodeDigit: 4 });
  await p.fill('#ib', 'Aa, 1111\nBb 2222\nCc3333\nDd, Putra');
  await ev(p, '[data-a="ipr"]'); await tenang(p);
  b = await baris(p);
  cek('A4 jenis angka: pengurai lama tetap (1111, 2222, 3333; "Putra" bukan kode)', ['Aa:1111', 'Bb:2222', 'Cc:3333'].every((x) => { const [n, k] = x.split(':'); return (b.find((y) => y.split('|')[1] === n) || '').split('|')[2] === k; }) && b.some((y) => /Dd, Putra|Dd Putra/.test(y.split('|')[1])), JSON.stringify(b));
  await p.context().close();

  // ---- B: kelompok memakai kode seperti individu
  p = await buka({ tipeAnggota: 'kelompok', kodeJenis: 'huruf-angka', kodeDigit: undefined });
  await p.fill('#ib', 'Kelas A, K7M2, 30\nKelas B, 25\nKelas C, 1234, 12\nKelas D, ABCD, 5\nKelas E');
  await ev(p, '[data-a="ipr"]'); await tenang(p);
  b = await baris(p);
  const f = (n) => (b.find((x) => x.split('|')[1].startsWith(n)) || '').split('|');
  cek('B1 "Nama, Kode, Jumlah" terbaca: kode dan jumlah orang masing-masing benar', f('Kelas A')[2] === 'K7M2' && /30 orang/.test(f('Kelas A')[1]) && f('Kelas C')[2] === '1234' && /12 orang/.test(f('Kelas C')[1]) && f('Kelas D')[2] === 'ABCD' && /5 orang/.test(f('Kelas D')[1]), JSON.stringify(b));
  cek('B2 "Nama, Jumlah" (tanpa kode) tetap terbaca; kode kosong perlu dicek', f('Kelas B')[2] === '' && /25 orang/.test(f('Kelas B')[1]) && f('Kelas B')[0] === 'cek', JSON.stringify(f('Kelas B')));
  cek('B3 baris tanpa jumlah orang tetap bermasalah (aturan lama)', f('Kelas E')[0] === 'salah', JSON.stringify(f('Kelas E')));
  cek('B4 tombol Acak kode muncul untuk kelompok', (await p.locator('[data-a="iacak"]').count()) === 1);
  await ev(p, '[data-a="iacak"]'); await tenang(p);
  b = await baris(p);
  const kb = f('Kelas B');
  cek('B5 sesudah acak: Kelas B mendapat kode 5 karakter huruf-angka dan siap; kode yang diketik tidak berubah', /^[A-HJKMNP-Z2-9]{5}$/.test(kb[2]) && kb[0] === 'siap' && f('Kelas A')[2] === 'K7M2' && f('Kelas C')[2] === '1234', JSON.stringify(b));
  await ev(p, '[data-a="iok"]'); await tenang(p);
  const ms = await memb(p);
  const kA = ms.find((m) => m.nama === 'Kelas A'), kB = ms.find((m) => m.nama === 'Kelas B');
  cek('B6 impor: anggota kelompok tersimpan dengan nim dan jumlah orang', kA && kA.nim === 'K7M2' && kA.jumlah && kA.jumlah[0].n === 30 && kB && /^[A-HJKMNP-Z2-9]{5}$/.test(kB.nim) && kB.jumlah[0].n === 25, JSON.stringify([kA, kB]));
  cek('B7 Kelas E (tanpa jumlah) dilewati', !ms.some((m) => m.nama === 'Kelas E'));
  await ev(p, '[data-a="kkosong"]'); await tenang(p); await ev(p, '[data-a="kkosong"]'); await tenang(p);
  const ms2 = await memb(p);
  cek('B8 Isi kode kosong untuk kelompok: anggota biasa terisi; seed Host lama (aktif, bukan pengelola) tetap terisi dan jumlah orangnya tidak hilang', ms2.every((m) => m.nim) && ms2.find((m) => m.id === 'mHost').jumlah[0].n === 1, JSON.stringify(ms2.find((m) => m.id === 'mHost')));
  cek('B9 tidak ada galat JavaScript', p.errs.length === 0, p.errs.join(' || '));
  await p.context().close();

  // ---- C: kelompok, kolom kode disembunyikan: format lama "Nama, Jumlah" tidak berubah
  p = await buka({ tipeAnggota: 'kelompok', kodeTampil: false });
  await p.fill('#ib', 'Kelas A, 30\nKelas B, 25');
  await ev(p, '[data-a="ipr"]'); await tenang(p);
  b = await baris(p);
  cek('C1 kode disembunyikan: format lama tetap (nama + jumlah, tanpa kode, siap, tanpa tombol Acak)', b.length === 2 && b.every((x) => x.split('|')[0] === 'siap' && x.split('|')[2] === '') && (await p.locator('[data-a="iacak"]').count()) === 0, JSON.stringify(b));
  await p.context().close();

  await br.close();
  selesai();
})();
