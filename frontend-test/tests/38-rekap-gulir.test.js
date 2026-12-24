/* Rekap Laporan: awalnya periode berjalan (+ yang akan datang), meninggi saat digulir ke periode lama, paling banyak 3 periode. */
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
    return { t, kini: r.findIndex((x) => x.classList.contains('kini')), total: r.length, tinggi: el.clientHeight, h: r.map((x) => x.getBoundingClientRect().height), kepala: el.querySelector('tr.kepala').offsetHeight }; });
  /* geser k periode dari posisi sekarang, sedikit demi sedikit seperti jari */
  const geser = async (p, k) => {
    const tujuan = await p.evaluate((k) => { const el = document.querySelector('#rep .rk-gulir'), h = [...el.querySelectorAll('tr:not(.kepala)')].map((e) => e.getBoundingClientRect().height);
      let i = 0, a = 0; while (i < h.length - 1 && a + h[i] <= el.scrollTop + 1) a += h[i++];
      const j = Math.max(0, Math.min(h.length - 1, i + k)); return h.slice(0, j).reduce((x, y) => x + y, 0); }, k);
    for (let n = 0; n < 60; n++) {
      const sisa = await p.evaluate((y) => { const el = document.querySelector('#rep .rk-gulir'), d = y - el.scrollTop; el.scrollTop += Math.max(-25, Math.min(25, d)); return Math.abs(y - el.scrollTop); }, tujuan);
      await p.waitForTimeout(30); if (sisa < 1.5) break;
    }
    await p.waitForTimeout(150); return lihat(p);
  };
  /* tinggi kotak = jumlah tinggi asli n periode yang tampil: tidak ada ruang kosong, tidak ada periode ke-4 */
  const muat = (s, n) => s.t.length === n && Math.abs(s.tinggi - s.kepala - s.t.reduce((a, i) => a + s.h[i], 0)) <= 2;
  const urut = (a, dari, n) => JSON.stringify(a) === JSON.stringify(Array.from({ length: n }, (_, i) => dari + i));

  let x = await buka(room(0, 0)), s = await lihat(x.p);
  H.cek('1 hanya periode berjalan: satu periode', s.total === 1 && urut(s.t, 0, 1) && muat(s, 1), JSON.stringify(s));
  await x.ctx.close();

  x = await buka(room(1, 0)); s = await lihat(x.p); let s2 = await geser(x.p, -3);
  H.cek('2 satu periode lama: awal 1, ditarik jadi 2 (tinggi mengikuti jumlah)', urut(s.t, 1, 1) && muat(s, 1) && urut(s2.t, 0, 2) && muat(s2, 2), JSON.stringify([s, s2]));
  await x.ctx.close();

  x = await buka(room(9, 0)); s = await lihat(x.p);
  H.cek('3 9 periode lama: awalnya hanya periode berjalan', urut(s.t, 9, 1) && muat(s, 1), JSON.stringify(s));
  s = await geser(x.p, -1);
  H.cek('4 ditarik satu: 2 periode, periode berjalan tetap terlihat', urut(s.t, 8, 2) && muat(s, 2), JSON.stringify(s));
  s = await geser(x.p, -1);
  H.cek('5 ditarik lagi: 3 periode', urut(s.t, 7, 3) && muat(s, 3), JSON.stringify(s));
  s = await geser(x.p, -2);
  H.cek('6 lebih jauh: tetap 3, isinya yang bergulir', urut(s.t, 5, 3) && muat(s, 3), JSON.stringify(s));

  /* ---- pembaruan data real-time ---- */
  const tulis = async (path, data) => { await x.p.evaluate(([p, d]) => window.firebase.firestore().doc(p).set(d), [path, data]); await H.tenang(x.p); await x.p.waitForTimeout(150); };
  const atasRekap = () => x.p.evaluate(() => { const el = document.querySelector('#rep .rk-gulir'), k = el.getBoundingClientRect().top;
    const r = [...el.querySelectorAll('tr:not(.kepala)')].find((e) => e.getBoundingClientRect().bottom > k + 1); return r.querySelector('td.per').textContent + ' @' + Math.round((r.getBoundingClientRect().top - k)); });
  await x.p.evaluate(() => { const el = document.querySelector('#rep .rk-gulir'); el.scrollTop += 40; el.dataset.tanda = '1'; window.scrollTo(0, 120); }); await x.p.waitForTimeout(150);
  const sama = () => x.p.evaluate(() => ({ simpul: document.querySelector('#rep .rk-gulir').dataset.tanda === '1', halaman: Math.round(scrollY), kotak: document.querySelectorAll('#rep .rk-gulir').length, kartu: document.querySelectorAll('#rep > .card').length }));
  let posisi = await atasRekap();
  await tulis(R + 'log/z1', { ts: Date.now(), aksi: 'bayar', teks: 'uji', oleh: 'uHost' });
  let kini = await atasRekap(), m = await sama();
  H.cek('7 data masuk tanpa mengubah rekap: posisi, kotak gulir, dan gulir halaman tidak berubah', kini === posisi && m.simpul && m.halaman === 120 && m.kotak === 1 && m.kartu === 3, JSON.stringify([posisi, kini, m]));
  await tulis(R + 'pay/baru', { mid: 'm1', tgl: senin(-12), jumlah: 5000, ts: 1000 });
  s = await lihat(x.p); kini = await atasRekap(); m = await sama();
  const dekat = (a, b) => a.split(' @')[0] === b.split(' @')[0] && Math.abs(a.split(' @')[1] - b.split(' @')[1]) <= 3;   // tinggi baris boleh berubah sedikit
  H.cek('8 periode lama baru masuk: periode yang sedang dilihat tetap di tempatnya', dekat(kini, posisi) && muat(s, 3) && m.simpul && m.halaman === 120, JSON.stringify([posisi, kini, s, m]));
  await x.p.evaluate(() => { const el = document.querySelector('#rep .rk-gulir'); el.scrollTop -= 60; });
  posisi = await atasRekap();   // tanpa menunggu kejadian scroll
  await x.p.evaluate(([p, d]) => window.firebase.firestore().doc(p).set(d), [R + 'pay/baru2', { mid: 'm1', tgl: senin(-13), jumlah: 5000, ts: 1001 }]); await H.tenang(x.p);
  kini = await atasRekap();
  H.cek('9 data masuk tepat setelah menggulir: posisi terakhir yang dipakai', dekat(kini, posisi), JSON.stringify([posisi, kini]));
  await x.p.click('#nav [data-t="home"]'); await H.tenang(x.p); await x.p.click('#nav [data-t="laporan"]'); await H.tenang(x.p);
  s = await lihat(x.p);
  H.cek('10 buka Laporan lagi: kembali ke periode berjalan', s.t[0] === s.kini && muat(s, Math.min(3, s.total - s.kini)), JSON.stringify(s));
  await x.ctx.close();

  x = await buka(room(3, 1)); s = await lihat(x.p);
  H.cek('11 berjalan + 1 akan datang: keduanya terlihat', urut(s.t, 3, 2) && muat(s, 2), JSON.stringify(s));
  s = await geser(x.p, -5);
  H.cek('12 ditarik ke atas: berhenti di 3', urut(s.t, 0, 3) && muat(s, 3), JSON.stringify(s));
  await x.ctx.close();

  x = await buka(room(2, 4)); s = await lihat(x.p);
  H.cek('12b periode akan datang ringkas: tinggi asli, tanpa ruang kosong', muat(s, 3) && urut(s.t, 2, 3) && s.h[3] < s.h[2] * 0.75 && s.tinggi < 3 * s.h[2] - 50, JSON.stringify(s));
  s = await geser(x.p, 2);
  H.cek('12c digulir ke 3 periode mendatang: kotak ikut memendek', urut(s.t, 4, 3) && muat(s, 3), JSON.stringify(s));
  s = await geser(x.p, -4);
  H.cek('12d digulir kembali ke periode lama: kotak meninggi lagi', urut(s.t, 0, 3) && muat(s, 3), JSON.stringify(s));
  await x.ctx.close();

  x = await buka(room(2, 8)); s = await lihat(x.p);
  H.cek('13 akan datang melebihi batas: 3 periode mulai dari yang berjalan', s.total === 11 && urut(s.t, 2, 3) && muat(s, 3), JSON.stringify(s));
  s = await geser(x.p, 20); s = await geser(x.p, 20);
  H.cek('14 digulir ke bawah: periode tersembunyi terlihat, tetap 3', urut(s.t, 8, 3) && muat(s, 3), JSON.stringify(s));
  s = await geser(x.p, -20);
  H.cek('15 digulir ke atas sampai periode lama: tetap 3', urut(s.t, 0, 3) && muat(s, 3), JSON.stringify(s));
  await x.ctx.close();

  x = await buka(room(9, 1), 900); s = await lihat(x.p);
  H.cek('16 layar lebar (bentuk tabel): judul kolom tetap, aturan sama', s.kepala > 0 && s.t.length === 2 && s.t[0] === s.kini && muat(s, 2), JSON.stringify(s));
  await x.ctx.close();

  const besar = room(9, 2); Object.keys(besar).forEach((k) => { if (k.includes('/pay/')) besar[k].jumlah *= 2500; }); besar[R + 'cfg/main'].base = 12500000;
  for (const lebar of [320, 360, 390]) {
    x = await buka(besar, lebar);
    await geser(x.p, -3);
    const u = await x.p.evaluate(() => { const el = document.querySelector('#rep .rk-gulir'), k = el.getBoundingClientRect(), r = el.querySelector('tr.kini'), y = [...r.querySelectorAll('td[data-l]')].map((e) => Math.round(e.getBoundingClientRect().top));
      return { samping: el.scrollWidth - el.clientWidth, halaman: document.documentElement.scrollWidth - innerWidth, luar: [...el.querySelectorAll('td, .nm > span')].filter((e) => { const q = e.getBoundingClientRect(); return q.width && (q.left < k.left - 1 || q.right > k.right + 1); }).length,
        tegak: y.length === 3 && y[0] < y[1] && y[1] < y[2], isi: [...el.querySelectorAll('tr:not(.kepala)')].filter((e) => e.scrollHeight > e.clientHeight + 1).length, tinggi: el.clientHeight }; });
    H.cek('17 ' + lebar + 'px: Masuk/Keluar/Saldo vertikal, tidak terpotong', u.samping <= 0 && u.halaman <= 0 && !u.luar && u.tegak && !u.isi, JSON.stringify(u));
    await x.ctx.close();
  }

  /* ---- gulir bersarang dengan sentuhan: di ujung kotak, geseran diteruskan ke halaman ---- */
  {
    const ctx = await H.konteks(br, { viewport: { width: 360, height: 700 }, hasTouch: true, isMobile: true }), p = await ctx.newPage(); p.on('pageerror', (e) => errs.push(e.message));
    await p.addInitScript(({ seed }) => { sessionStorage.setItem('__st', JSON.stringify(seed)); sessionStorage.setItem('__uid', 'uHost'); }, { seed: room(9, 0) });
    await p.goto(H.BASE + '?r=' + K); await H.tenang(p); await p.click('#nav [data-t="laporan"]'); await H.tenang(p);
    const cdp = await ctx.newCDPSession(p);
    const usap = async (dy) => {   // geseran jari sungguhan (touchstart/move/end) di atas kotak rekap
      const k = await p.evaluate(() => { const q = document.querySelector('#rep .rk-gulir').getBoundingClientRect(); return { x: q.x + q.width / 2, y: q.y + q.height / 2 }; });
      const sentuh = (type, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: k.x, y }] });
      await sentuh('touchStart', k.y);
      for (let i = 1; i <= 8; i++) { await sentuh('touchMove', k.y + dy * i / 8); await p.waitForTimeout(16); }
      await sentuh('touchEnd'); await p.waitForTimeout(700);
    };
    const ukur = () => p.evaluate(() => ({ h: document.querySelector('#rep .rk-gulir').clientHeight, y: Math.round(scrollY), t: Math.round(document.querySelector('#rep .rk-gulir').scrollTop) }));
    const a0 = await ukur(); await usap(-200); const a1 = await ukur();
    H.cek('18 usap ke atas saat kotak di ujung bawah: halaman yang bergulir', a1.y > a0.y && a1.h === a0.h, JSON.stringify([a0, a1]));
    await p.evaluate(() => window.scrollTo(0, 0)); await p.waitForTimeout(200);
    const b0 = await ukur(); await usap(120); const b1 = await ukur();
    H.cek('19 usap ke bawah: periode lama muncul dan kotak meninggi', b1.h > b0.h && b1.t < b0.t, JSON.stringify([b0, b1]));
    await ctx.close();
  }
  H.cek('Z tanpa error halaman', !errs.length, errs.join(' | '));
  await br.close();
  H.selesai();
})();
