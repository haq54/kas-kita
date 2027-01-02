/* Foto bukti klaim adalah data dari pengguna lain: tidak boleh pernah ditafsirkan sebagai HTML atau URL luar.
 * Hanya data URL JPEG/PNG/WebP yang ditampilkan. Penanda uji (window.__uji) tidak mengubah data dan tidak mengirim apa pun.
 * Memakai Firebase tiruan: tes ini TIDAK membuktikan apa pun tentang Firestore Rules. */
const { fs, BASE, cek, selesai, tenang, buka } = require('../helpers');
const path = require('path');
const K = 'K1ROOMAA', R = 'groups/' + K + '/', AID = 'a-m1-uji00001';
const LUAR = 'https://gambar.invalid/bukti-' + 'x'.repeat(100) + '.png';
const b64 = (s) => Buffer.from(s, 'latin1').toString('base64');

const DITOLAK = [
  ['penanda keluar dari atribut src', 'x" onerror="window.__uji=1" data-isi="' + 'A'.repeat(100)],
  ['penanda sesudah awalan data URL yang sah', 'data:image/jpeg;base64,/9j/AAAA" onload="window.__uji=1" onerror="window.__uji=1" data-isi="' + 'A'.repeat(100)],
  ['SVG', 'data:image/svg+xml;base64,' + b64('<svg xmlns="http://www.w3.org/2000/svg" onload="window.__uji=1">' + ' '.repeat(100) + '</svg>')],
  ['HTML', 'data:text/html;base64,' + b64('<script>window.__uji=1</script>' + ' '.repeat(100))],
  ['URL luar', LUAR],
  ['awalan PNG tetapi isi bukan gambar', 'data:image/png;base64,' + b64('ini bukan gambar '.repeat(10))],
  ['base64 tidak sah', 'data:image/png;base64,iVBORw0KGgo' + '!'.repeat(120)],
];

const akun = (u, mid, nim) => ({ uid: u, status: 'terverifikasi', nim, namaAkun: 'N ' + u, email: u + '@mail.test', ts: 1, mid, oleh: 'uHost' });
const dasar = {
  ['groups/' + K]: { nama: 'Room Uji', dibuat: 1 },
  [R + 'akses/pembuat']: { uid: 'uHost' },
  [R + 'akses/roles']: { uHost: 'host', uBen: 'bendahara', label: {} },
  [R + 'cfg/main']: { base: 10000, naik: [], periode: 'bulan', tipeAnggota: 'individu' },
  [R + 'members/mHost']: { nama: 'Host', nim: '1', mulai: '2026-01', aktif: true, ts: 1 },
  [R + 'members/mBen']: { nama: 'Bendahara', nim: '2', mulai: '2026-01', aktif: true, ts: 1 },
  [R + 'members/m1']: { nama: 'Andi', nim: '3', mulai: '2026-01', aktif: true, ts: 1 },
  [R + 'akun/uHost']: akun('uHost', 'mHost', '1'), [R + 'tautMid/mHost']: { uid: 'uHost', ts: 1, oleh: 'uHost' },
  [R + 'akun/uBen']: akun('uBen', 'mBen', '2'), [R + 'tautMid/mBen']: { uid: 'uBen', ts: 1, oleh: 'uHost' },
  [R + 'akun/uA']: akun('uA', 'm1', '3'), [R + 'tautMid/m1']: { uid: 'uA', ts: 1, oleh: 'uHost' },
};
const klaim = (bukti) => Object.assign({}, dasar, {
  [R + 'klaim/m1']: { mid: 'm1', uid: 'uA', jumlah: 10000, tgl: '2026-12-14', ts: 2, status: 'pending', aid: AID },
  [R + 'klaim/m1/bukti/foto']: { data: bukti, ts: 2 },
});
const arsip = (bukti) => Object.assign({}, dasar, {
  [R + 'klaimArsip/' + AID]: { mid: 'm1', jumlah: 10000, tgl: '2026-12-14', ts: 2, status: 'ditolak', putus: 3, foto: true, uid: 'uA', oleh: 'uHost' },
  [R + 'klaimArsip/' + AID + '/bukti/foto']: { data: bukti, ts: 3 },
  [R + 'log/' + AID]: { ts: 3, aksi: 'Tolak klaim pembayaran', ket: 'Andi', uid: 'uHost' },
});

/* Gambar sungguhan dibuat browser, lalu dirusak dengan beberapa cara. */
async function contoh(br) {
  const p = await br.newPage();
  const u = await p.evaluate(() => {
    const c = document.createElement('canvas'); c.width = c.height = 120; const g = c.getContext('2d');
    for (let i = 0; i < 144; i++) { g.fillStyle = 'rgb(' + (i * 7 % 255) + ',' + (i * 13 % 255) + ',' + (i * 29 % 255) + ')'; g.fillRect(i % 12 * 10, (i / 12 | 0) * 10, 10, 10); }
    return ['image/jpeg', 'image/png', 'image/webp'].map((t) => c.toDataURL(t));
  });
  await p.close();
  return u;
}
const isi = (url) => Buffer.from(url.split(',')[1], 'base64');
const url = (tipe, buf) => 'data:image/' + tipe + ';base64,' + buf.toString('base64');

(async () => {
  const { br, ctx } = await buka();
  const [JPG, PNG, WEBP] = await contoh(br);
  /* thumbnail EXIF tiruan: segmen APP1 yang memuat FFD8..FFD9 di depan data gambar */
  const app1 = Buffer.concat([Buffer.from([0xFF, 0xE1, 0x00, 0x22]), Buffer.alloc(28, 1), Buffer.from([0xFF, 0xD8, 0xFF, 0xD9])]);
  const jpgExif = Buffer.concat([isi(JPG).subarray(0, 2), app1, isi(JPG).subarray(2)]);
  for (const [tipe, u] of [['jpeg', JPG], ['png', PNG], ['webp', WEBP]]) {
    const b = isi(u);
    DITOLAK.push([tipe + ' terpotong separuh', url(tipe, b.subarray(0, b.length >> 1))], [tipe + ' kurang 2 byte', url(tipe, b.subarray(0, b.length - 2))]);
  }
  DITOLAK.push(['jpeg ber-thumbnail terpotong', url('jpeg', jpgExif.subarray(0, jpgExif.length - 40))]);
  /* lolos pemeriksaan struktur (awal dan akhir benar) tetapi tidak bisa didekode: ditangkap saat dimuat */
  DITOLAK.push(['png utuh di luar, rusak di dalam', url('png', Buffer.concat([isi(PNG).subarray(0, 8), Buffer.alloc(120, 'x'), isi(PNG).subarray(-12)]))]);
  DITOLAK.push(['jpeg utuh di luar, rusak di dalam', url('jpeg', Buffer.concat([Buffer.from([0xFF, 0xD8, 0xFF, 0xDA, 0x00, 0x02]), Buffer.alloc(120, 'x'), Buffer.from([0xFF, 0xD9])]))]);
  const RUSAK_MUAT = DITOLAK.length - 1;
  const errs = [], luar = [];
  await ctx.route(/gambar\.invalid/, (r) => { luar.push(r.request().url()); r.abort(); });

  async function halaman(seed) {
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errs.push(String(e)));
    await page.addInitScript(({ seed }) => { sessionStorage.setItem('__st', JSON.stringify(seed)); sessionStorage.setItem('__uid', 'uHost'); }, { seed });
    await page.goto(BASE + '?r=' + K); await tenang(page);
    return page;
  }
  /* Beri waktu penangan onerror/onload milik gambar (kalau ada) untuk berjalan sebelum diperiksa. */
  const gambarSelesai = (page) => page.evaluate(() => Promise.all([...document.images].map((i) => (i.complete ? null : new Promise((r) => { i.addEventListener('load', r); i.addEventListener('error', r); })))).then(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))));
  const periksa = (page) => page.evaluate(() => {
    const i = document.querySelector('img[alt="Bukti transfer"]');
    return { aktif: !!document.querySelector('[data-a="kset"]:not([disabled])'), jalan: window.__uji === 1, img: !!i, liar: !!document.querySelector('[data-isi]'), setuju: !!document.querySelector('[data-a="kset"]'), tolak: !!document.querySelector('[data-a="ktol"]'), lebar: i ? i.naturalWidth : 0, sumber: i ? i.getAttribute('src') : null };
  });

  // ---- A: kartu klaim menunggu (pengurus menekan "Bukti")
  for (const [nama, nilai] of DITOLAK) {
    const page = await halaman(klaim(nilai));
    await page.click('[data-a="klb"]'); await tenang(page); await gambarSelesai(page);
    const h = await periksa(page);
    cek('A ' + nama + ': tidak ada kode berjalan, atribut liar, atau elemen gambar', !h.jalan && !h.liar && !h.img, JSON.stringify(h).slice(0, 160));
    cek('A ' + nama + ': diberi tahu, Tolak tersedia, Setujui tidak', h.tolak && !h.setuju && /Bukti tidak bisa ditampilkan/.test(await page.locator('#sum').innerText()));
    await page.close();
  }

  // ---- B: gambar asli ketiga format tetap tampil dan bisa disetujui
  const buat = await halaman(dasar);
  const asli = await buat.evaluate(() => ['image/jpeg', 'image/png', 'image/webp'].map((t) => {
    const c = document.createElement('canvas'); c.width = 40; c.height = 30; const g = c.getContext('2d'); g.fillStyle = '#c00'; g.fillRect(0, 0, 40, 30);
    return [t, c.toDataURL(t)];
  }));
  await buat.close();
  const besar = 'data:image/jpeg;base64,' + Buffer.concat([Buffer.from(asli[0][1].split(',')[1], 'base64'), Buffer.alloc(590000)]).toString('base64');
  const asliExif = url('jpeg', jpgExif);
  for (const [tipe, sumber] of asli.concat([['image/jpeg', besar], ['image/jpeg', asliExif]])) {
    const page = await halaman(klaim(sumber));
    await page.click('[data-a="klb"]'); await tenang(page); await gambarSelesai(page);
    const h = await periksa(page);
    cek('B ' + tipe + ' (' + sumber.length + ' karakter): tampil utuh, Setujui dan Tolak tersedia', sumber.indexOf('data:' + tipe) === 0 && h.img && h.sumber === sumber && h.lebar === (sumber === asliExif ? 120 : 40) && h.setuju && h.aktif && h.tolak, JSON.stringify(Object.assign(h, { sumber: String(h.sumber).slice(0, 30) })));
    await page.close();
  }

  // ---- C: klaim berbukti tidak valid tetap bisa ditolak, dan bukti aslinya ikut ke arsip apa adanya
  {
    const page = await halaman(klaim(DITOLAK[4][1]));
    await page.click('[data-a="klb"]'); await tenang(page);
    await page.click('[data-a="ktol"]'); await tenang(page);
    await page.click('[data-a="ktol"]'); await tenang(page);
    const s = await page.evaluate((R) => ({ k: window.__store[R + 'klaim/m1'], f: window.__store[R + 'klaimArsip/a-m1-uji00001/bukti/foto'] }), R);
    cek('C klaim tidak macet: ditolak, arsip menyimpan bukti asli', s.k === undefined && !!s.f && s.f.data === LUAR, JSON.stringify(s).slice(0, 120));
    await page.close();
  }

  // ---- C2: gambar yang baru ketahuan rusak saat dimuat juga tetap bisa ditolak
  {
    const page = await halaman(klaim(DITOLAK[RUSAK_MUAT][1]));
    await page.click('[data-a="klb"]'); await tenang(page); await gambarSelesai(page);
    await page.click('[data-a="ktol"]'); await tenang(page);
    await page.click('[data-a="ktol"]'); await tenang(page);
    cek('C2 gambar gagal dimuat: klaim tetap bisa ditolak', await page.evaluate((R) => window.__store[R + 'klaim/m1'] === undefined, R));
    await page.close();
  }

  // ---- E: dua klaim, masing-masing menampilkan buktinya sendiri (UI membuka satu klaim pada satu waktu)
  {
    const seed = Object.assign(klaim(JPG), {
      [R + 'klaim/mBen']: { mid: 'mBen', uid: 'uBen', jumlah: 20000, tgl: '2026-12-14', ts: 3, status: 'pending', aid: 'a-mBen-uji00002' },
      [R + 'klaim/mBen/bukti/foto']: { data: PNG, ts: 3 },
    });
    const page = await halaman(seed);
    for (const [id, bukti] of [['m1', JPG], ['mBen', PNG], ['m1', JPG]]) {
      await page.click('[data-a="klb"][data-id="' + id + '"]'); await tenang(page); await gambarSelesai(page);
      const h = await page.evaluate(() => [...document.querySelectorAll('img[data-bukti]')].map((i) => [i.dataset.bukti, i.getAttribute('src')]));
      cek('E buka ' + id + ': satu gambar, milik klaim itu', h.length === 1 && h[0][0] === id && h[0][1] === bukti);
    }
    await page.close();
  }

  // ---- F: pasangBukti() dengan beberapa gambar sekaligus (fungsi asli dari app.js, karena UI belum bisa membuka dua klaim)
  {
    const src = fs.readFileSync(path.join(__dirname, '..', '..', 'app.js'), 'utf8').match(/\n  function pasangBukti\(\) \{[\s\S]*?\n  \}\n/)[0];
    const page = await ctx.newPage();
    await page.setContent('<div id="sum">' + ['m1', 'm2', 'm3'].map((id) => '<img data-bukti="' + id + '"><button data-a="kset" data-id="' + id + '" disabled>Setujui</button><button data-a="ktol" data-id="' + id + '">Tolak</button>').join('') + '</div>');
    const data = { m1: JPG, m2: PNG, m3: DITOLAK[RUSAK_MUAT][1] };
    const h = await page.evaluate(async ({ src, data }) => {
      const status = () => ['m1', 'm2', 'm3'].map((id) => { const t = document.querySelector('[data-a="kset"][data-id="' + id + '"]'); return !t ? 'tidak ada' : t.disabled ? 'mati' : 'aktif'; });
      new Function('kBukti', 'BUKTI_RUSAK', '$', src + '\n pasangBukti();')(data, 'rusak', (s) => document.querySelector(s));
      const sebelum = status();
      await Promise.all([...document.images].map((i) => (!i.getAttribute('src') ? null : new Promise((r) => { i.addEventListener('load', r); i.addEventListener('error', r); }))));
      return { sebelum, sesudah: status(), sumber: [...document.images].map((i) => [i.dataset.bukti, i.getAttribute('src')]), tolak: document.querySelectorAll('[data-a="ktol"]').length };
    }, { src, data });
    cek('F Setujui mati sebelum gambar termuat', h.sebelum.join() === 'mati,mati,mati', h.sebelum.join());
    cek('F setiap gambar mendapat sumbernya sendiri', h.sumber.length === 2 && h.sumber[0][0] === 'm1' && h.sumber[0][1] === JPG && h.sumber[1][0] === 'm2' && h.sumber[1][1] === PNG, h.sumber.length + ' gambar');
    cek('F aktif hanya untuk yang termuat; yang rusak dibuang, Tolak tetap ada', h.sesudah.join() === 'aktif,aktif,tidak ada' && h.tolak === 3, h.sesudah.join());
    await page.close();
  }

  // ---- D: pop-up "Lihat bukti" pada arsip
  async function popup(bukti) {
    const page = await halaman(arsip(bukti));
    await page.click('#nav [data-t="laporan"]'); await tenang(page);
    await page.click('[data-a="abk"]'); await tenang(page); await gambarSelesai(page);
    const h = await page.evaluate(() => ({ jalan: window.__uji === 1, pop: !!document.querySelector('#pbk img'), teks: document.body.innerText }));
    await page.close();
    return h;
  }
  for (const [nama, nilai] of DITOLAK) {
    const h = await popup(nilai);
    cek('D ' + nama + ': pop-up tidak memuatnya', !h.jalan && !h.pop && /Bukti tidak bisa ditampilkan/.test(h.teks));
  }
  cek('D gambar asli tetap tampil di pop-up', (await popup(asli[0][1])).pop);

  cek('tidak ada permintaan ke URL luar', luar.length === 0, luar.length + ' permintaan');
  cek('tidak ada galat JavaScript', errs.length === 0, errs.join(' || '));
  await br.close();
  selesai();
})();
