const { chromium, fs, BASE, cek, selesai, tenang, tungguTeks, buka, konteks } = require('../helpers');
const K = 'K1ROOMAA', R = 'groups/' + K + '/';
const akun = (u, mid, nim) => ({ uid: u, status: 'terverifikasi', nim, namaAkun: 'N ' + u, email: u + '@mail.test', ts: 1, mid, oleh: 'uHost' });
function seedBase(cfgExtra) {
  return {
    ['groups/' + K]: { nama: 'Room Uji', dibuat: 1 },
    [R + 'akses/pembuat']: { uid: 'uHost' },
    [R + 'akses/roles']: { uHost: 'host', label: {} },
    [R + 'cfg/main']: Object.assign({ base: 10000, naik: [], periode: 'bulan', tipeAnggota: 'individu', kodeLabel: 'Kode coba', kodeTampil: true, kodeJenis: 'angka', kodeDigit: 4 }, cfgExtra || {}),
    [R + 'members/mHost']: { nama: 'Host', nim: '', mulai: '2026-01', aktif: true, ts: 1 },
    [R + 'members/m1']: { nama: 'Andi', nim: '1234', mulai: '2026-01', aktif: true, ts: 1 },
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

  // ---- 1-4: pratinjau impor, angka 4 digit
  let p = await buka();
  await p.fill('#ib', 'Haha, 1111\nHihi\nHuhu\nHehe, 12\nHoho\nHaka, 1234');
  await ev(p, '[data-a="ipr"]'); await tenang(p);
  let t = await p.locator('#ipv').innerText();
  cek('1a awal: 4 perlu dicek, 1 siap, 1 bermasalah (kode kembar tetap tidak siap)', /1 siap, 4 perlu dicek, 1 bermasalah/.test(t), t.replace(/\n/g, ' | ').slice(0, 200));
  cek('1b tombol Acak kode muncul dengan keterangan 4 digit angka', (await p.locator('[data-a="iacak"]').count()) === 1 && /4 digit angka/.test(t));
  await ev(p, '[data-a="iacak"]'); await tenang(p);
  t = await p.locator('#ipv').innerText();
  cek('2a sesudah acak: 4 siap, 1 perlu dicek (Hehe kode "12" salah format), 1 bermasalah', /4 siap, 1 perlu dicek, 1 bermasalah/.test(t), t.replace(/\n/g, ' | ').slice(0, 220));
  const kodeBaris = await p.locator('#ipv .pv .mono').allInnerTexts();
  cek('2b kode yang diketik tidak berubah (1111, 12, 1234 tetap)', kodeBaris.includes('1111') && kodeBaris.includes('12') && kodeBaris.includes('1234'), kodeBaris.join());
  const acak = kodeBaris.filter((k) => !['1111', '12', '1234'].includes(k));
  cek('2c 3 kode acak: 4 digit angka, unik, tidak sama dengan kode lama', acak.length === 3 && acak.every((k) => /^[0-9]{4}$/.test(k)) && new Set(acak).size === 3 && !acak.includes('1234') && !acak.includes('1111'), acak.join());
  await p.evaluate(() => { const i = document.querySelector('#im'); });
  await p.evaluate(() => { window.__imsg = []; new MutationObserver(() => { const e = document.querySelector('#imsg'); if (e && e.textContent) window.__imsg.push(e.textContent); }).observe(document.querySelector('#view'), { childList: true, subtree: true, characterData: true }); });
  await ev(p, '[data-a="iok"]'); await tenang(p);
  let ms = await memb(p);
  const baru = ms.filter((m) => m.batch);
  cek('3a impor: 5 anggota tersimpan (baris kembar dilewati)', baru.length === 5, baru.map((m) => m.nama + ':' + m.nim).join());
  cek('3b kode acak tersimpan di field nim', baru.filter((m) => /^[0-9]{4}$/.test(m.nim) && !['1111', '1234', '12'].includes(m.nim)).length === 3, baru.map((m) => m.nim).join());
  cek('3c pesan sesudah impor menunjuk kartu Kode anggota (ditangkap saat ditulis)', (await p.evaluate(() => window.__imsg)).some((x) => /Salin daftar kodenya di kartu "Kode anggota"/.test(x)));

  // ---- 5-6: form Tambah
  await ev(p, '[data-a="aacak"]');
  const v = await p.inputValue('#ai');
  cek('5 tombol Acak di form Tambah mengisi kode 4 digit yang belum dipakai', /^[0-9]{4}$/.test(v) && !ms.some((m) => m.nim === v), v);
  await p.fill('#an', 'Tambahan'); await ev(p, '[data-a="aok"]'); await tenang(p);
  ms = await memb(p);
  cek('6 anggota tambahan tersimpan dengan kode acak itu', ms.some((m) => m.nama === 'Tambahan' && m.nim === v));

  // ---- 7-8: Isi kode kosong + salin daftar
  await ev(p, '[data-a="kkosong"]'); await tenang(p);
  cek('7a ketukan pertama hanya meminta konfirmasi (belum menulis)', /Ketuk sekali lagi untuk mengisi 1 /.test(await p.locator('#kmsg2').innerText()) && (await memb(p)).filter((m) => !m.nim).length === 1);
  await ev(p, '[data-a="kkosong"]'); await tenang(p);
  ms = await memb(p);
  const semua = ms.map((m) => m.nim);
  cek('7b ketukan kedua: tidak ada anggota berkode kosong, semua kode unik', semua.every(Boolean) && new Set(semua).size === semua.length, semua.join());
  const host = ms.find((m) => m.id === 'mHost');
  cek('7c anggota Host mendapat kode 4 digit; field lain tidak hilang (update, bukan set)', host && /^[0-9]{4}$/.test(host.nim) && host.nama === 'Host' && host.aktif === true && host.mulai === '2026-01', JSON.stringify(host));
  await ev(p, '[data-a="ksalin"]'); await tenang(p);
  const clip = await p.evaluate(() => window.__clip);
  const baris = (clip || '').split('\n');
  cek('8 daftar kode tersalin: header + "Nama: kode" per anggota, urut nama', baris[0].startsWith('Daftar Kode coba') && baris.length === ms.length + 1 && baris.slice(1).every((l) => /^.+: \S+$/.test(l)) && baris[1].startsWith('Andi'), JSON.stringify(baris.slice(0, 3)));
  cek('9 tidak ada galat JavaScript', p.errs.length === 0, p.errs.join(' || '));
  await p.context().close();

  // ---- 10: ruang kode terlalu kecil (1 digit angka = 10 kemungkinan)
  p = await buka({ kodeDigit: 1 });
  await p.fill('#ib', Array.from({ length: 15 }, (_, i) => 'Orang ' + String.fromCharCode(65 + i)).join('\n'));
  await ev(p, '[data-a="ipr"]'); await ev(p, '[data-a="iacak"]'); await tenang(p);
  t = await p.locator('#imsg').innerText();
  cek('10 ruang kode kurang: pesan jelas, tidak ada kode diisi', /kemungkinan lagi, kurang untuk 15 anggota/.test(t) && !/Acak kode.*siap/.test(await p.locator('#ipv').innerText()) && /0 siap, 15 perlu dicek/.test(await p.locator('#ipv').innerText()), t);
  await p.context().close();

  // ---- 11: jumlah digit kosong -> bawaan 5; huruf-angka, tanpa karakter ambigu; kode pendek yang valid tetap siap
  p = await buka({ kodeJenis: 'huruf-angka', kodeDigit: undefined });
  await p.fill('#ib', 'Aa, A1\nBb\nCc\nDd');
  await ev(p, '[data-a="ipr"]'); await tenang(p);
  t = await p.locator('#ipv').innerText();
  cek('11a kode pendek (2 karakter, A1) valid karena digit tidak ditetapkan: siap, bukan perlu dicek', /1 siap, 3 perlu dicek/.test(t), t.replace(/\n/g, ' | ').slice(0, 160));
  await ev(p, '[data-a="iacak"]'); await tenang(p);
  const kb = await p.locator('#ipv .pv .mono').allInnerTexts();
  const ac2 = kb.filter((k) => k !== 'A1');
  cek('11b bawaan 5 karakter dari huruf besar + angka tanpa I L O 0 1', ac2.length === 3 && ac2.every((k) => /^[A-HJKMNP-Z2-9]{5}$/.test(k)), ac2.join());
  cek('11c kode "A1" yang diketik tetap dan tetap siap', kb.includes('A1') && /4 siap, 0 perlu dicek/.test(await p.locator('#ipv').innerText()));
  await p.context().close();

  // ---- 12: kolom kode disembunyikan
  p = await buka({ kodeTampil: false });
  cek('12 kolom kode disembunyikan: tidak ada tombol Acak dan kartu Kode anggota', (await p.locator('[data-a="aacak"]').count()) === 0 && (await p.locator('[data-a="kkosong"]').count()) === 0);
  await p.context().close();

  await br.close();
  selesai();
})();
