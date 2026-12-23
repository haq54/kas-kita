const { fs, BASE, cek, selesai, tenang, tungguTeks, buka, konteks } = require('../helpers');
const K = 'K1ROOMAA', R = 'groups/' + K + '/';

(async () => {
  const { br, ctx } = await buka();
  const errs = [];
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errs.push(String(e)));
  const seed = {
    ['groups/' + K]: { nama: 'Room Uji', dibuat: 1 },
    [R + 'akses/pembuat']: { uid: 'uHost' },
    [R + 'akses/roles']: { uHost: 'host', label: { uHost: 'Host' } },
    [R + 'members/mHost']: { nama: 'Host', nim: '1', mulai: '2026-01', aktif: true, ts: 1 },
    [R + 'members/m3']: { nama: 'Citra', nim: '555', mulai: '2026-01', aktif: true, ts: 1 },
    [R + 'members/m4']: { nama: 'Dedi', nim: '777', mulai: '2026-01', aktif: true, ts: 1 },
    [R + 'akun/uHost']: { uid: 'uHost', status: 'terverifikasi', nim: '1', namaAkun: 'Host', email: 'uHost@mail.test', ts: 1, mid: 'mHost', oleh: 'uHost' },
    [R + 'tautMid/mHost']: { uid: 'uHost', ts: 1, oleh: 'uHost' },
    [R + 'akun/uNew']: { uid: 'uNew', status: 'menunggu', nim: '555', namaAkun: 'Citra Lestari', email: 'uNew@mail.test', ts: 5 },
    [R + 'akun/uX']: { uid: 'uX', status: 'menunggu', nim: '999', namaAkun: 'Orang Asing', email: 'uX@mail.test', ts: 6 },
  };
  await page.addInitScript(({ seed }) => {
    if (!sessionStorage.getItem('__st')) { sessionStorage.setItem('__st', JSON.stringify(seed)); sessionStorage.setItem('__uid', 'uHost'); }
  }, { seed });
  await page.goto(BASE + '?r=' + K);
  await tenang(page);
  const teks = () => page.locator('body').innerText();
  const st = (k) => page.evaluate((k) => window.__store[k], k);
  const dua = async (sel) => { await page.click(sel); await tenang(page); await page.click(sel); await tenang(page); };

  cek('3a Host masuk tanpa gerbang (pengurus)', /Beranda/.test(await teks()));
  await page.click('#role'); await tenang(page);
  await page.click('[data-go="kelola"]'); await tenang(page);
  let t = await teks();
  cek('3b menu Kelola room menampilkan "Penautan akun" dan jumlah ajuan', /Penautan akun/.test(t) && /2 ajuan menunggu/.test(t), t.replace(/\n/g, ' | ').slice(0, 200));
  await page.click('[data-go="tautan"]'); await tenang(page);
  t = await teks();
  cek('3c daftar ajuan: nama, email, NIM', /Citra Lestari/.test(t) && /uNew@mail.test/.test(t) && /Orang Asing/.test(t));
  cek('3c NIM cocok: tombol "Setujui sebagai Citra"', /Setujui sebagai Citra/.test(t));
  cek('3c NIM tidak cocok: pesan tidak ada anggota dengan kode 999', /Tidak ada anggota dengan Kode Anggota\s+999/.test(t));
  cek('3c tidak ada tombol setujui untuk NIM 999 maupun anggota yang sudah tertaut (Host)', (await page.locator('[data-a="tsetuju"]').count()) === 1);

  await dua('[data-a="tsetuju"]');
  const a1 = await st(R + 'akun/uNew'), tm = await st(R + 'tautMid/m3');
  cek('3d disetujui: akun terverifikasi dengan mid, oleh=Host, identitas tak berubah', a1 && a1.status === 'terverifikasi' && a1.mid === 'm3' && a1.oleh === 'uHost' && a1.nim === '555' && a1.namaAkun === 'Citra Lestari' && a1.email === 'uNew@mail.test' && a1.ts === 5, JSON.stringify(a1));
  cek('3d akun: tepat 8 field yang diizinkan Rules', a1 && Object.keys(a1).sort().join() === 'email,mid,namaAkun,nim,oleh,status,ts,uid');
  cek('3d tautMid/m3 = {uid:uNew, oleh:uHost, ts}', tm && tm.uid === 'uNew' && tm.oleh === 'uHost' && Object.keys(tm).sort().join() === 'oleh,ts,uid');
  const logs = await page.evaluate((R) => Object.keys(window.__store).filter((k) => k.indexOf(R + 'log/') === 0).map((k) => window.__store[k]), R);
  cek('3d riwayat dicatat dengan uid dan tanpa email', logs.length === 1 && logs[0].uid === 'uHost' && !/@/.test(logs[0].ket), JSON.stringify(logs));
  t = await teks();
  cek('3e tampilan: pindah ke "Akun tertaut" dengan nama anggota', /Akun tertaut/.test(t) && /Anggota: Citra/.test(t));

  await dua('[data-a="tcabut"]');
  const a2 = await st(R + 'akun/uNew');
  cek('3f dicabut: perlu-ulang, ada tsPutus, tanpa mid, tautMid terhapus', a2 && a2.status === 'perlu-ulang' && typeof a2.tsPutus === 'number' && !('mid' in a2) && (await st(R + 'tautMid/m3')) === undefined, JSON.stringify(a2));
  cek('3f akun dicabut: tepat 8 field yang diizinkan Rules', a2 && Object.keys(a2).sort().join() === 'email,namaAkun,nim,oleh,status,ts,tsPutus,uid');

  await dua('[data-a="ttolak"]');
  const a3 = await st(R + 'akun/uX');
  cek('3g ditolak: status ditolak, oleh=Host, tanpa mid', a3 && a3.status === 'ditolak' && a3.oleh === 'uHost' && !('mid' in a3) && Object.keys(a3).sort().join() === 'email,namaAkun,nim,oleh,status,ts,uid', JSON.stringify(a3));
  t = await teks();
  cek('3g daftar "Ditolak atau dicabut" tampil', /Ditolak atau dicabut/.test(t));
  await dua('[data-a="thapus"]');
  // urutan daftar menurut nama: "Citra Lestari" (uNew, dicabut) tampil sebelum "Orang Asing" (uX, ditolak)
  cek('3h hapus: akun pertama di daftar (uNew) terhapus, akun lain (uX) tetap', (await st(R + 'akun/uNew')) === undefined && (await st(R + 'akun/uX')) !== undefined);
  await dua('[data-a="thapus"]');
  cek('3h hapus akun kedua (uX) juga terhapus; daftar "Ditolak" hilang', (await st(R + 'akun/uX')) === undefined && !/Ditolak atau dicabut/.test(await teks()));

  // Bendahara/anggota biasa tidak melihat menu
  cek('tidak ada galat JavaScript', errs.length === 0, errs.join(' || '));
  await br.close();
  selesai();
})();
