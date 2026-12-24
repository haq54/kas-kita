/* Sub-navigasi Kas / Iuran bersama di 17 gaya UI: warna teks mengikuti posisi indikator, juga saat indikator sedang bergerak. */
const H = require('../helpers');
const K = 'K1ROOMAA', R = 'groups/' + K + '/';
const isi = { ['groups/' + K]: { nama: 'Kas B', dibuat: 1 }, [R + 'akses/pembuat']: { uid: 'uHost' }, [R + 'akses/roles']: { uHost: 'host', label: {} }, [R + 'cfg/main']: { base: 5000, naik: [], periode: 'minggu', tipeAnggota: 'individu' },
  [R + 'cfg/fitur']: { kas: true, iuran: true, ts: 1 }, [R + 'iur/i1']: { nama: 'Toga', per: 50000, ts: 1 } };
const GAYA = ['flat-minimalis', 'material-you', 'glassmorphism', 'liquid-glass', 'aurora-gradient', 'aurora-terang', 'neumorphism', 'skeuomorphism', 'neobrutalism', 'brutalist', 'terminal', 'pixel-art', 'manga', 'y2k-chrome', 'vaporwave', 'bauhaus', 'hand-drawn'];
/* selisih terbesar antara tepi potongan lapisan aktif dan tepi indikator; 999 bila lapisan itu tidak ada */
const ukur = () => { const el = document.querySelector('#modebar'), lens = el.querySelector('.lens'); let maks = 0, kena = 0;
  const n = el.querySelectorAll('.ni-on'); if (!lens || n.length !== 2) return { maks: 999, kena };
  const l = lens.getBoundingClientRect();
  n.forEach((o) => { const q = o.getBoundingClientRect(), v = (o.style.clipPath.split('round')[0].match(/-?[\d.]+px/g) || []).map(parseFloat);
    if (!v.length) { maks = 999; return; } const kiri = v[3] !== undefined ? v[3] : v[1] !== undefined ? v[1] : v[0];
    if (l.right > q.x + 1 && l.x < q.right - 1) { kena++; maks = Math.max(maks, Math.abs(q.x + kiri - l.x)); } });
  return { maks, kena }; };
(async () => {
  const br = await H.chromium.launch(), errs = [];
  for (const g of GAYA) {
    const ctx = await H.konteks(br), p = await ctx.newPage(); p.on('pageerror', (e) => errs.push(g + ' ' + e.message));
    await p.setViewportSize({ width: 320, height: 640 });
    await p.addInitScript(({ seed, g }) => { localStorage.setItem('kk-ui', g); if (!sessionStorage.getItem('__st')) { sessionStorage.setItem('__st', JSON.stringify(seed)); sessionStorage.setItem('__uid', 'uHost'); } }, { seed: isi, g });
    await p.goto(H.BASE + '?r=' + K); await H.tenang(p); await p.waitForTimeout(500);
    const t = await p.evaluate(() => [...document.querySelectorAll('#modebar button')].map((b) => ({ md: b.dataset.md, teks: b.textContent, muat: b.scrollWidth <= b.clientWidth + 1 })));
    H.cek('1 ' + g + ': urutan dan label tetap', t.map((x) => x.md + ':' + x.teks).join() === 'kas:Kas,iuran:Iuran bersama', JSON.stringify(t));
    const a = await p.locator('#modebar [data-md="kas"]').boundingBox(), b = await p.locator('#modebar [data-md="iuran"]').boundingBox();
    await p.mouse.move(a.x + a.width / 2, a.y + a.height / 2); await p.mouse.down(); await p.mouse.move(a.x + a.width / 2 + (b.x - a.x) * 0.5, a.y + a.height / 2, { steps: 5 }); await p.waitForTimeout(350);
    const tengah = await p.evaluate(ukur);
    H.cek('2 ' + g + ': indikator ditarik ke tengah, warna aktif terpotong pas', tengah.kena === 2 && tengah.maks <= 1.5, JSON.stringify(tengah));
    await p.mouse.move(a.x + a.width / 2, a.y + a.height / 2, { steps: 3 }); await p.mouse.up(); await p.waitForTimeout(1100);
    /* ketuk: periksa tiap frame selama animasi */
    const jalan = await p.evaluate(async (src) => { const f = eval(src), el = document.querySelector('#modebar'); el.querySelector('[data-md="iuran"]').click(); let maks = 0, bergerak = 0; const t0 = performance.now();
      await new Promise((res) => (function lagi() { setTimeout(() => { const r = f(); maks = Math.max(maks, r.maks); if (r.kena === 2) bergerak++; if (performance.now() - t0 < 700) requestAnimationFrame(lagi); else res(); }, 0); })());
      return { maks, bergerak }; }, '(' + ukur.toString() + ')');
    H.cek('3 ' + g + ': selama animasi ketuk, potongan selalu menempel pada indikator', jalan.bergerak > 0 && jalan.maks <= 1.5, JSON.stringify(jalan));
    const w = await p.evaluate(() => { const el = document.querySelector('#modebar'); return { mati: [...el.querySelectorAll('button')].map((b) => getComputedStyle(b).color), atas: [...el.querySelectorAll('.ni-on')].map((n) => getComputedStyle(n).color), tekan: el.querySelector('[aria-pressed="true"]').dataset.md }; });
    H.cek('4 ' + g + ': Iuran aktif; warna bawah sama di dua tab, warna atas sama di dua tab', w.tekan === 'iuran' && w.atas.length === 2 && w.mati[0] === w.mati[1] && w.atas[0] === w.atas[1], JSON.stringify(w));
    await ctx.close();
  }
  H.cek('Z tanpa error halaman', !errs.length, errs.join(' | '));
  await br.close();
  H.selesai();
})();
