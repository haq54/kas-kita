const { fs, BASE, cek, selesai, tenang, tungguTeks, buka, konteks } = require('../helpers');
(async () => {
  const { br, ctx } = await buka({ acceptDownloads: true });
  const p = await ctx.newPage(); const errs = [];
  p.on('pageerror', (e) => errs.push(String(e)));
  await p.addInitScript(() => { sessionStorage.setItem('__uid', 'uHost'); window.__clip = null;
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: (t) => { window.__clip = t; return Promise.resolve(); } }, configurable: true }); });
  // Jam tetap: G5 memeriksa label periode berjalan ("Des 2026"), jadi tidak boleh bergantung pada tanggal saat uji dijalankan.
  await p.clock.setFixedTime(new Date('2026-12-15T12:00:00'));
  await p.goto(BASE + ''); await tenang(p);
  await p.fill('#rn', 'Angkatan 26'); await p.selectOption('#rta', 'kelompok'); await p.selectOption('#rp', 'bulan'); await p.fill('#rb', '10000');
  // Membuat room memicu muat ulang oleh aplikasi sendiri (pilihRoom -> muatUlang). Tunggu muat ulang itu, jangan memanggil p.reload() yang berbalapan dengannya (ERR_ABORTED).
  await Promise.all([p.waitForEvent('load'), p.click('button[data-a="br"]')]); await tenang(p);
  const st = () => p.evaluate(() => window.__store);
  let s = await st();
  const rk = Object.keys(s).filter((k) => /^groups\/[A-Z0-9]{8}$/.test(k))[0], R = rk + '/';
  const mems = () => st().then((s) => Object.keys(s).filter((k) => k.indexOf(R + 'members/') === 0).map((k) => Object.assign({ id: k.split('/').pop() }, s[k])));
  let ms = await mems(); const h = ms[0];
  cek('A1 room kelompok: catatan Host nonaktif, selesai sebelum mulai, tanpa jumlah orang', ms.length === 1 && h.aktif === false && h.selesai === '0000-00' && !h.jumlah && h.nim === '', JSON.stringify(h));
  cek('A2 kunci dokumen Host sesuai whitelist Rules', Object.keys(h).filter((k) => k !== 'id').every((k) => ['nama', 'nim', 'mulai', 'aktif', 'selesai', 'batch', 'ts', 'jumlah'].includes(k)));
  const akun = s[R + 'akun/uHost'], taut = s[R + 'tautMid/' + h.id];
  cek('A3 Host tetap tertaut ke catatannya (akun terverifikasi + tautMid)', akun && akun.status === 'terverifikasi' && akun.mid === h.id && taut && taut.uid === 'uHost');

  const go = async (t) => { await p.evaluate((t) => document.querySelector('[data-go="' + t + '"]').click(), t); await tenang(p); };
  await p.click('#role'); await tenang(p);
  await go('kelola'); await go('anggota');
  await p.fill('#ib', 'Kelas A, ,34\nKelas B,,36\nKelas C, 32\nKelas D, K7M2, ,10');
  await p.evaluate(() => document.querySelector('[data-a="ipr"]').click()); await tenang(p);
  await p.evaluate(() => document.querySelector('[data-a="iacak"]').click()); await tenang(p);
  const pr = await p.locator('#ipv').innerText();
  cek('G1 pratinjau: nama tanpa koma, jumlah benar', /Kelas A · 34 orang/.test(pr) && /Kelas B · 36 orang/.test(pr) && !/Kelas [A-D],/.test(pr), pr.replace(/\n/g, ' | ').slice(0, 300));
  await p.evaluate(() => document.querySelector('[data-a="iok"]').click()); await tenang(p);
  ms = await mems();
  const nm = ms.filter((m) => m.nama !== 'Budi Santoso');
  cek('G2 nama tersimpan bersih (Kelas A..D)', nm.map((m) => m.nama).sort().join('|') === 'Kelas A|Kelas B|Kelas C|Kelas D', nm.map((m) => m.nama).join('|'));
  const d = nm.find((m) => m.nama === 'Kelas D');
  cek('G3 kode eksplisit "K7M2" tetap terbaca; yang lain dapat kode acak', d && d.nim === 'K7M2' && nm.filter((m) => m.nim).length === 4 && d.jumlah[0].n === 10, JSON.stringify(d));
  cek('G4 jumlah orang A=34 B=36 C=32', [['Kelas A', 34], ['Kelas B', 36], ['Kelas C', 32]].every(([n, k]) => nm.find((m) => m.nama === n).jumlah[0].n === k));
  await p.evaluate(() => document.querySelector('button[data-t="anggota"]').click()); await tenang(p);
  const t = await p.locator('#list').innerText();
  cek('G5 baris daftar: kode dan periode dipisah " · "', /[A-Z0-9]{3,}\s*·\s*Des 2026: 0\/34/.test(t.replace(/\n/g, ' ')) || /·\s*Des 2026/.test(t), t.replace(/\n/g, ' | ').slice(0, 200));
  cek('G6 tidak ada nama berakhiran koma di daftar', !/Kelas [A-D],/.test(t));
  cek('G7 tidak ada galat JavaScript', errs.length === 0, errs.join(' || '));
  await br.close();
  selesai();
})();
