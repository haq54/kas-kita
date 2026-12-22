/* Form "Buat room baru": periode, jenis anggota, dan nominal wajib dipilih/diisi sendiri. */
const { BASE, cek, selesai, tenang, buka } = require('../helpers');

(async () => {
  const { br, ctx } = await buka();
  const p = await ctx.newPage(), errs = [];
  p.on('pageerror', (e) => errs.push(String(e)));
  await p.addInitScript(() => { if (!sessionStorage.getItem('__mulai')) { sessionStorage.setItem('__mulai', '1'); sessionStorage.setItem('__uid', 'uHost'); } });
  await p.goto(BASE);
  await tenang(p);
  const merah = () => p.evaluate(() => [...document.querySelectorAll('#view .salah')].map((e) => e.id).join());
  const pesan = () => p.locator('#bmsg').innerText();
  const jumlahRoom = () => p.evaluate(() => Object.keys(window.__store).filter((k) => /^groups\/[A-Z0-9]+$/.test(k)).length);

  cek('F1 awal: belum ada pilihan bawaan dan belum merah', (await p.inputValue('#rp')) === '' && (await p.inputValue('#rta')) === '' && (await p.inputValue('#rb')) === '' && (await merah()) === '');
  await p.click('button[data-a="br"]');
  await tenang(p);
  cek('F2 langsung tekan Buat room: empat isian merah dan room tidak dibuat', (await merah()) === 'rn,rp,rta,rb' && (await jumlahRoom()) === 0, await merah());
  cek('F3 pesan menyebut yang kurang', /nama room.*periode kas.*jenis anggota.*nominal kas/.test(await pesan()), await pesan());
  const warna = await p.evaluate(() => getComputedStyle(document.querySelector('#rp')._btn).borderTopColor !== getComputedStyle(document.querySelector('#rk')).borderTopColor);
  cek('F4 bingkai merah terlihat pada tombol pemilih', warna);

  await p.fill('#rn', 'Kas Uji');
  await p.evaluate(() => document.querySelector('#rp')._btn.click());
  cek('F5 lembar pilihan tidak menawarkan teks "Pilih ..."', (await p.locator('#sht .sho').count()) === 2);
  await p.locator('#sht .sho').nth(1).click();
  cek('F6 merah hilang pada isian yang sudah diisi', (await merah()) === 'rta,rb', await merah());
  await p.selectOption('#rta', 'kelompok');
  cek('F7 kelompok: label menyebut "per orang"', await p.locator('.per-orang').isVisible());
  await p.fill('#rb', '0');
  await p.click('button[data-a="br"]');
  cek('F8 nominal 0 ditolak', (await merah()) === 'rb' && (await jumlahRoom()) === 0, await merah());
  await p.fill('#rb', '7000');
  cek('F9 semua terisi: pesan hilang', (await merah()) === '' && (await pesan()) === '');
  await Promise.all([p.waitForEvent('load'), p.click('button[data-a="br"]')]);
  await tenang(p);
  const cfg = await p.evaluate(() => { const s = window.__store; return s[Object.keys(s).find((k) => /\/cfg\/main$/.test(k))]; });
  cek('F10 room tersimpan sesuai pilihan', cfg && cfg.base === 7000 && cfg.periode === 'minggu' && cfg.tipeAnggota === 'kelompok', JSON.stringify(cfg));
  cek('tidak ada galat JavaScript', errs.length === 0, errs.join(' || '));
  await br.close();
  selesai();
})();
