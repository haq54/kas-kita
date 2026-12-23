/* Anggota Host dibuat dengan 'mulai' sesuai periode room: tanggal Senin (mingguan) atau YYYY-MM (bulanan). */
const { BASE, cek, selesai, tenang, buka, konteks } = require('../helpers');

async function buat(br, periode, jenis) {
  const ctx = await konteks(br), p = await ctx.newPage(), errs = [];
  p.on('pageerror', (e) => errs.push(String(e)));
  await p.addInitScript(() => { sessionStorage.setItem('__uid', 'uHost'); });
  await p.goto(BASE);
  await tenang(p);
  await p.fill('#rn', 'Room Uji'); await p.selectOption('#rp', periode); await p.selectOption('#rta', jenis); await p.fill('#rb', '5000');
  await Promise.all([p.waitForEvent('load'), p.click('button[data-a="br"]')]); await tenang(p);
  const d = await p.evaluate(() => {
    const st = window.__store, k = Object.keys(st).find((x) => /\/members\//.test(x)), t = new Date();
    const dua = (n) => String(n).padStart(2, '0'), iso = (x) => x.getFullYear() + '-' + dua(x.getMonth() + 1) + '-' + dua(x.getDate());
    const hariIni = iso(t), bulan = hariIni.slice(0, 7);
    t.setDate(t.getDate() - (t.getDay() + 6) % 7);
    return { kode: k.split('/')[1], mid: k.split('/')[3], m: st[k], senin: iso(t), hariIni, bulan };
  });
  return { ctx, p, errs, d };
}

(async () => {
  const { br, ctx } = await buka();
  await ctx.close();
  let x = await buat(br, 'minggu', 'individu');
  cek('1 mingguan: mulai Host = Senin minggu berjalan', x.d.m.mulai === x.d.senin, x.d.m.mulai);
  // Host membayar 6 kali nominal: 1 minggu berjalan + 5 minggu di muka
  await x.p.evaluate((d) => {
    const s = JSON.parse(sessionStorage.getItem('__st'));
    s['groups/' + d.kode + '/pay/p1'] = { mid: d.mid, tgl: d.hariIni, jumlah: 30000, ts: 1 };
    sessionStorage.setItem('__st', JSON.stringify(s));
  }, x.d);
  await x.p.reload(); await tenang(x.p);
  const beranda = await x.p.locator('#view').innerText();
  cek('2 Beranda: saldo 30.000, di muka 25.000, Host ditagih minggu ini', /Rp30\.000/.test(beranda) && /di muka\s+Rp25\.000/.test(beranda) && !/Belum ada anggota yang ditagih/.test(beranda), beranda.replace(/\n+/g, ' | ').slice(0, 300));
  await x.p.click('text=Laporan'); await tenang(x.p);
  const lap = await x.p.locator('.rekap').innerText();
  const baris = await x.p.locator('.rekap tr:not(.kepala)').count();
  cek('3 Laporan: enam minggu, tanpa NaN/undefined', baris === 6 && !/NaN|undefined/.test(lap), baris + ' | ' + lap.replace(/\n+/g, ' | ').slice(0, 300));
  cek('4 tanpa galat JavaScript', x.errs.length === 0, x.errs.join(' || '));
  // 7: room lama (mulai tersimpan 'YYYY-MM') dibaca benar tanpa menulis ulang data
  await x.p.evaluate((d) => {
    const s = JSON.parse(sessionStorage.getItem('__st'));
    s['groups/' + d.kode + '/members/' + d.mid].mulai = d.bulan;
    sessionStorage.setItem('__st', JSON.stringify(s));
  }, x.d);
  await x.p.reload(); await tenang(x.p);
  await x.p.click('text=Laporan'); await tenang(x.p);
  const lama = await x.p.locator('.rekap').innerText();
  const simpan = await x.p.evaluate((d) => window.__store['groups/' + d.kode + '/members/' + d.mid].mulai, x.d);
  cek('7 data lama: tanpa NaN, data tersimpan tetap YYYY-MM', !/NaN|undefined/.test(lama) && simpan === x.d.bulan, simpan + ' | ' + lama.replace(/\n+/g, ' | ').slice(0, 200));
  await x.ctx.close();

  x = await buat(br, 'bulan', 'individu');
  cek('5 bulanan: mulai Host tetap YYYY-MM', x.d.m.mulai === x.d.bulan, x.d.m.mulai);
  await x.ctx.close();
  for (const periode of ['minggu', 'bulan']) {
    x = await buat(br, periode, 'kelompok');
    cek('6 kelompok ' + periode + ': Host tetap Pengelola yang tidak ditagih', x.d.m.aktif === false && x.d.m.selesai === '0000-00' && x.d.m.mulai === (periode === 'minggu' ? x.d.senin : x.d.bulan), JSON.stringify(x.d.m));
    await x.ctx.close();
  }
  await br.close();
  selesai();
})();
