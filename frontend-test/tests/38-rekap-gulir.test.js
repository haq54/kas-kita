/* Rekap Laporan: awalnya periode berjalan (+ yang akan datang), meninggi saat digulir ke periode lama, paling banyak 5 baris. */
const H = require('../helpers');
const K = 'K1ROOMAA', R = 'groups/' + K + '/';
const hari = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
const senin = (n) => { const d = new Date(); return hari(-((d.getDay() + 6) % 7) + 7 * n); };
/* lalu = jumlah minggu lama, depan = jumlah minggu akan datang yang sudah dibayar di muka */
const room = (lalu, depan) => ({ ['groups/' + K]: { nama: 'Kas B', dibuat: 1 }, [R + 'akses/pembuat']: { uid: 'uHost' }, [R + 'akses/roles']: { uHost: 'host', label: {} },
  [R + 'cfg/main']: { base: 5000, naik: [], periode: 'minggu', tipeAnggota: 'individu' },
  [R + 'members/m1']: { nama: 'Andi', nim: '1', mulai: senin(-lalu), aktif: true, ts: 1 },
  ...Object.fromEntries(Array.from({ length: lalu }, (_, i) => [R + 'pay/l' + i, { mid: 'm1', tgl: senin(i - lalu), jumlah: 5000, ts: i + 1 }])),
  [R + 'pay/kini']: { mid: 'm1', tgl: hari(0), jumlah: 5000 * (1 + depan), ts: 999 } });
(async () => {
  const br = await H.chromium.launch(), errs = [];
  async function buka(seed, lebar = 360) {
    const ctx = await H.konteks(br), p = await ctx.newPage(); p.on('pageerror', (e) => errs.push(e.message));
    await p.setViewportSize({ width: lebar, height: 800 });
    await p.addInitScript(({ seed }) => { if (!sessionStorage.getItem('__st')) { sessionStorage.setItem('__st', JSON.stringify(seed)); sessionStorage.setItem('__uid', 'uHost'); } }, { seed });
    await p.goto(H.BASE + '?r=' + K); await H.tenang(p);
    await p.click('#nav [data-t="laporan"]'); await H.tenang(p);
    return { ctx, p };
  }
  /* baris yang terlihat di dalam kotak (lebih dari separuh tingginya), sebagai indeks */
  const lihat = (p) => p.evaluate(() => { const el = document.querySelector('#rep .rk-gulir'), k = el.getBoundingClientRect(), r = [...el.querySelectorAll('tr:not(.kepala)')];
    const atas = k.top + el.querySelector("tr.kepala").offsetHeight; const t = r.map((x, i) => { const q = x.getBoundingClientRect(); return Math.min(q.bottom, k.bottom) - Math.max(q.top, atas) > q.height / 2 ? i : -1; }).filter((i) => i >= 0);
    return { t, kini: r.findIndex((x) => x.classList.contains('kini')), total: r.length, tinggi: el.clientHeight, baris: r[0].getBoundingClientRect().height, rata: new Set(r.map((x) => Math.round(x.getBoundingClientRect().height))).size, kepala: el.querySelector('tr.kepala').offsetHeight }; });
  const geser = async (p, baris) => { await p.evaluate((n) => { const el = document.querySelector('#rep .rk-gulir'); el.scrollTop += n * el.querySelector('tr:not(.kepala)').getBoundingClientRect().height; }, baris); await p.waitForTimeout(150); return lihat(p); };
  const muat = (s, n) => Math.abs(s.tinggi - s.kepala - n * s.baris) <= 2;
  const urut = (a, dari, n) => JSON.stringify(a) === JSON.stringify(Array.from({ length: n }, (_, i) => dari + i));

  let x = await buka(room(0, 0)), s = await lihat(x.p);
  H.cek('1 hanya periode berjalan: satu baris', s.total === 1 && urut(s.t, 0, 1) && muat(s, 1), JSON.stringify(s));
  await x.ctx.close();

  x = await buka(room(2, 0)); s = await lihat(x.p);
  H.cek('2 ada 2 periode lama: awalnya hanya periode berjalan', s.total === 3 && s.kini === 2 && urut(s.t, 2, 1) && muat(s, 1), JSON.stringify(s));
  s = await geser(x.p, -1);
  H.cek('3 digulir satu baris: kotak meninggi jadi 2 baris, periode berjalan tetap terlihat', urut(s.t, 1, 2) && muat(s, 2), JSON.stringify(s));
  s = await geser(x.p, -5);
  H.cek('4 digulir sampai habis: ketiga periode terlihat', urut(s.t, 0, 3) && muat(s, 3), JSON.stringify(s));
  await x.ctx.close();

  x = await buka(room(9, 0)); s = await lihat(x.p);
  H.cek('5 9 periode lama: awalnya 1 baris, tinggi semua baris sama', urut(s.t, 9, 1) && muat(s, 1) && s.rata === 1, JSON.stringify(s));
  s = await geser(x.p, -4);
  H.cek('6 ditarik 4 baris: batas 5 baris', urut(s.t, 5, 5) && muat(s, 5), JSON.stringify(s));
  s = await geser(x.p, -3);
  H.cek('7 lebih jauh: tetap 5 baris, periode lebih lama terlihat', urut(s.t, 2, 5) && muat(s, 5), JSON.stringify(s));
  s = await geser(x.p, -20);
  H.cek('8 sampai periode paling lama', urut(s.t, 0, 5) && muat(s, 5), JSON.stringify(s));
  const d = await x.p.evaluate(() => { const el = document.querySelector('#rep .rk-gulir'); return el.scrollTop; });
  await x.p.evaluate((p) => window.firebase.firestore().doc(p).set({ mid: 'm1', tgl: '2020-01-06', jumlah: 1, ts: 5 }), R + 'pay/baru').catch(() => {}); await H.tenang(x.p);
  s = await lihat(x.p);
  H.cek('9 data masuk saat halaman terbuka: kotak tetap 5 baris, tidak kembali ke awal', muat(s, 5) && s.t[0] < 3, JSON.stringify([d, s]));
  await x.p.click('#nav [data-t="home"]'); await H.tenang(x.p); await x.p.click('#nav [data-t="laporan"]'); await H.tenang(x.p);
  s = await lihat(x.p);
  H.cek('10 buka Laporan lagi: kembali ke periode berjalan', urut(s.t, s.kini, s.total - s.kini) && muat(s, s.total - s.kini), JSON.stringify(s));
  await x.ctx.close();

  x = await buka(room(3, 2)); s = await lihat(x.p);
  H.cek('11 berjalan + 2 akan datang: ketiganya terlihat, periode lama tersembunyi di atas', s.kini === 3 && urut(s.t, 3, 3) && muat(s, 3), JSON.stringify(s));
  s = await geser(x.p, -3);
  H.cek('12 ditarik ke atas: berhenti di 5 baris', urut(s.t, 0, 5) && muat(s, 5), JSON.stringify(s));
  await x.ctx.close();

  x = await buka(room(2, 8)); s = await lihat(x.p);
  H.cek('13 akan datang melebihi batas: 5 baris mulai periode berjalan', s.total === 11 && urut(s.t, 2, 5) && muat(s, 5), JSON.stringify(s));
  s = await geser(x.p, 20);
  H.cek('14 digulir ke bawah: periode yang tersembunyi terlihat, tetap 5 baris', urut(s.t, 6, 5) && muat(s, 5), JSON.stringify(s));
  await x.ctx.close();

  x = await buka(room(9, 1), 900); s = await lihat(x.p);
  H.cek('15 layar lebar (bentuk tabel): judul kolom tetap, aturan sama', s.kepala > 0 && s.t.length === 2 && s.t[0] === s.kini && muat(s, 2), JSON.stringify(s));
  await x.ctx.close();

  const besar = room(9, 2); Object.keys(besar).forEach((k) => { if (k.includes('/pay/')) besar[k].jumlah *= 2500; }); besar[R + 'cfg/main'].base = 12500000;
  for (const lebar of [320, 360]) {
    x = await buka(besar, lebar);
    const u = () => x.p.evaluate(() => { const el = document.querySelector('#rep .rk-gulir'), k = el.getBoundingClientRect();
      return { samping: el.scrollWidth - el.clientWidth, luar: [...el.querySelectorAll('td, .nm > span')].filter((e) => { const q = e.getBoundingClientRect(); return q.width && (q.left < k.left - 1 || q.right > k.right + 1); }).length, tinggi5: 5 * el.querySelector('tr:not(.kepala)').getBoundingClientRect().height }; });
    let m = await u();
    H.cek('16 ' + lebar + 'px, nominal besar: tidak terpotong ke samping', m.samping <= 0 && !m.luar, JSON.stringify(m));
    await x.ctx.close();
  }
  x = await buka(room(9, 0), 360);
  const t5 = await x.p.evaluate(() => 5 * document.querySelector('#rep .rk-gulir tr:not(.kepala)').getBoundingClientRect().height);
  H.cek('17 HP 360px: 5 periode tidak lebih dari 520px', t5 <= 520, t5);
  await x.ctx.close();
  H.cek('Z tanpa error halaman', !errs.length, errs.join(' | '));
  await br.close();
  H.selesai();
})();
