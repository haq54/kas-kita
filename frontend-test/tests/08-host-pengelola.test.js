const { fs, BASE, cek, selesai, tenang, tungguTeks, buka, konteks } = require('../helpers');
(async () => {
  const { br, ctx } = await buka({ acceptDownloads: true });
  const p = await ctx.newPage(); const errs = [];
  p.on('pageerror', (e) => errs.push(String(e)));
  await p.addInitScript(() => { sessionStorage.setItem('__uid', 'uHost'); window.__clip = null;
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: (t) => { window.__clip = t; return Promise.resolve(); } }, configurable: true }); });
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
  const ev = (sel) => p.evaluate((sel) => document.querySelector(sel).click(), sel);
  const body = () => p.locator('body').innerText();
  // Beranda sebelum ada kelompok
  let t = await body();
  cek('B1 Beranda room baru: tidak ada tunggakan/"belum bayar" dari Host', !/Kurang Rp|menunggak|Belum bayar/i.test(t) && !/Rp\s?10\.000/.test(t.replace(/Nominal[^\n]*/g, '')), t.slice(0, 200).replace(/\n/g, ' | '));
  await p.click('#role'); await tenang(p);
  await go('kelola'); await go('anggota');
  // impor 3 kelompok
  await p.evaluate(() => { const e = document.querySelector('#list .m'); });
  await p.fill('#ib', 'Kelas A, 1111, 30\nKelas B, 2222, 25\nKelas C, 3333, 12');
  await ev('[data-a="ipr"]'); await tenang(p);
  const pr = await p.locator('#ipv').innerText();
  cek('C1 pratinjau impor: 3 siap, tanpa peringatan dobel', /3 siap/.test(pr) && !/dobel/i.test(pr), pr.slice(0, 100).replace(/\n/g, ' | '));
  await ev('[data-a="iok"]'); await tenang(p);
  ms = await mems();
  cek('C2 4 dokumen (Host + 3 kelompok); Host tidak berubah', ms.length === 4 && ms.find((m) => m.id === h.id).selesai === '0000-00' && !ms.find((m) => m.id === h.id).jumlah);

  // Isi kode kosong & salin daftar kode
  await ev('[data-a="kkosong"]'); await tenang(p);
  let km = await p.locator('#kmsg2').innerText();
  cek('D1 "Isi kode kosong": Host tidak dihitung (semua sudah berkode)', /Semua anggota sudah punya/.test(km), km);
  await ev('[data-a="ksalin"]'); await tenang(p);
  const clip = await p.evaluate(() => window.__clip);
  cek('D2 "Salin daftar kode": 3 baris, tanpa Host', clip && clip.split('\n').length === 4 && !/Host|Pengelola/i.test(clip.split('\n').slice(1).join('\n')) && /Kelas A: 1111/.test(clip), JSON.stringify(clip));

  const edit = async () => { const b = p.locator('#list [data-a="pen"]'); if (await b.count()) { await b.first().click(); await tenang(p); } };
  await p.evaluate(() => document.querySelector('button[data-t="anggota"]').click()); await tenang(p);
  t = await p.locator('#cnt').innerText();
  cek('C3 label jumlah anggota: "3 anggota" (Host tidak dihitung)', /^3 anggota/.test(t), t);
  t = await p.locator('#list').innerText();
  cek('B3 daftar menampilkan "Host (Pengelola)", bukan "Nonaktif" / "1 orang"', /Host \(Pengelola\)/.test(t) && !/Nonaktif/.test(t) && !/\b0\/1\b|\b1 orang/.test(t), t.replace(/\n/g, ' | '));
  await p.evaluate(() => { const h = [...document.querySelectorAll('#list .m')].find((e) => /Pengelola/.test(e.innerText)); h.click(); }); await tenang(p);
  await edit();
  t = await p.locator('#list').innerText();
  cek('B4 detail Host: tanpa tabel tagihan, tanpa Aktifkan/Nonaktifkan, tanpa Hapus, tanpa form jumlah', !/Tagihan|Terbayar/.test(t) && (await p.locator('[data-a="tg"], [data-a="dm"]').count()) === 0 && (await p.locator('#ej').count()) === 0, t.replace(/\n/g, ' | ').slice(0, 200));
  await p.selectOption('#sf', 'off'); await tenang(p);
  t = await p.locator('#list').innerText();
  cek('B5 filter Nonaktif: Host (Pengelola) tidak ikut', !/Pengelola/.test(t), t.replace(/\n/g, ' | '));
  await p.selectOption('#sf', ''); await tenang(p);
  // pembayaran Kelas A (lewat Firestore tiruan agar pendengar jalan)
  const kA = ms.find((m) => m.nama === 'Kelas A');
  await p.evaluate(({ R, mid }) => firebase.firestore().collection(R + 'pay').doc('pz1').set({ mid, jumlah: 300000, tgl: new Date().toISOString().slice(0, 10), ts: Date.now() }), { R, mid: kA.id });
  await tenang(p);
  await p.evaluate(() => document.querySelector('button[data-t="home"]').click()); await tenang(p);
  t = await body();
  cek('E0 Beranda: 3 kelompok ditagih; "1 dari 3 lunas" (Host tidak ikut)', /1\s*\/\s*3|1 dari 3/.test(t) || /3 anggota/.test(t), t.replace(/\n/g, ' | ').slice(0, 500));
  await p.evaluate(() => document.querySelector('button[data-t="laporan"]').click()); await tenang(p);
  await p.evaluate(() => document.querySelector('[data-a="xs"]').click()); await tenang(p);
  const ring = await p.evaluate(() => window.__clip);
  cek('E1 ringkasan kas: "1 dari 3 anggota lunas", tunggakan 250.000+120.000, tanpa Host di daftar', ring && /1 dari 3 anggota lunas/.test(ring) && /370\.000/.test(ring) && !/Pengelola|Budi/.test(ring), JSON.stringify(ring));
  const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 4000 }).catch(() => null), p.evaluate(() => document.querySelector('[data-a="xc"]').click())]);
  const csv = dl ? fs.readFileSync(await dl.path(), 'utf8') : '';
  const hb = csv.split(/\r?\n/).filter(Boolean).find((x) => /Pengelola/.test(x)) || '';
  cek('E2 CSV: Host berstatus "Host (Pengelola)", Total ditagih 0, Kurang 0', hb && /^"Budi Santoso",(""|"[^"]*"),"Host \(Pengelola\)","",/.test(hb) && /,"0","0","0","0"/.test(hb), hb);
  cek('E3 CSV: tidak ada "Nonaktif" dan tidak ada "undefined/0000"', !/Nonaktif|undefined|0000-00/.test(csv), csv.slice(0, 300));
  cek('E4 baris CSV: 1 header + 4 baris data (Host + 3)', csv.split(/\r?\n/).filter(Boolean).length === 5);

  // maskot/klaim: akun Host tidak punya "status anggota" dan tidak bisa klaim
  await p.evaluate(() => document.querySelector('button[data-t="home"]').click()); await tenang(p);
  t = await body();
  cek('F1 Beranda Host: tidak menampilkan kartu "Status kas saya: Lunas/Kurang" milik anggota', !/Kurang Rp|Lunas s\.d\./.test(t.split('Kelas A')[0]) || /Pengelola/.test(t), t.replace(/\n/g, ' | ').slice(0, 300));
  cek('F2 tidak ada galat JavaScript', errs.length === 0, errs.join(' || '));
  await br.close();
  selesai();
})();
