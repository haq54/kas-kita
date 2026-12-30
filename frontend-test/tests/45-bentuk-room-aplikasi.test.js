/* Roadmap A1: aplikasi sungguhan (Chromium + Firebase TIRUAN) membuka tiap bentuk room sintetis, lalu cadangan dan pemulihan.
 * Tiruan TIDAK menegakkan Firestore Rules: hasil di sini hanya perilaku aplikasi, bukan bukti izin (lihat rules-test/a1-*.test.js).
 * Beberapa pemeriksaan merekam perilaku SAAT INI yang belum diinginkan (ditandai [KINI]); bila perilaku itu sengaja diubah
 * pada tahap A2/A3, perbarui di PR tahap itu, bukan diam-diam. */
const os = require('os'), path = require('path');
const { fs, BASE, cek, selesai, tenang, buka, konteks } = require('../helpers');
const { DEV, BENTUK, HARAPAN, peta } = require('../fixtures/bentuk-room.js');

const rp = (n) => 'Rp' + n.toLocaleString('id-ID');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'kaskita-a1-'));
const acuanBerkas = path.join(__dirname, '..', 'fixtures', 'bentuk-room-acuan.json');
const hasilAcuan = {};

async function halaman(br, seed, uid, kode) {
  const ctx = await konteks(br, { acceptDownloads: true, timezoneId: 'Asia/Jakarta' });
  const p = await ctx.newPage(), errs = [];
  p.on('pageerror', (e) => errs.push(String(e)));
  await p.clock.setFixedTime(new Date('2026-12-29T05:00:00Z'));
  await p.addInitScript(({ seed, uid }) => {
    if (!sessionStorage.getItem('__st')) { sessionStorage.setItem('__st', JSON.stringify(seed)); sessionStorage.setItem('__uid', uid); }
  }, { seed, uid });
  await p.goto(BASE + '?r=' + kode);
  await tenang(p);
  return { ctx, p, errs };
}
async function unduh(p, klik) {
  const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 6000 }).catch(() => null), klik()]);
  return dl ? fs.readFileSync(await dl.path(), 'utf8') : null;
}
const klikData = (p, sel) => p.evaluate((sel) => { const e = document.querySelector(sel); if (e) e.click(); return !!e; }, sel);
const toko = (p) => p.evaluate(() => JSON.parse(JSON.stringify(window.__store)));
const urut = (o) => JSON.stringify(o, (k, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.keys(v).sort().reduce((a, x) => { a[x] = v[x]; return a; }, {}) : v));

async function devSemuaRoom(p) {
  await p.click('#role'); await tenang(p);
  await p.click('[data-go="semua"]'); await tenang(p);
  await p.evaluate(() => { let t; while ((t = document.querySelector('.dvgh[aria-expanded="false"]'))) t.click(); });
}

/** Pulihkan berkas cadangan sebagai Dev ke server tiruan yang hanya berisi room lain. */
async function pulihkan(br, berkas) {
  const lain = { 'groups/LAINROOM': { nama: 'Lain', dibuat: 1 }, 'groups/LAINROOM/akses/roles': { uX: 'host', label: {} }, 'groups/LAINROOM/cfg/main': { base: 1000, naik: [] } };
  const x = await halaman(br, lain, DEV, 'LAINROOM');
  await devSemuaRoom(x.p);
  await x.p.setInputFiles('#dvf', berkas); await tenang(x.p);
  const pratinjau = await x.p.locator('#dvPv').innerText();
  const bisa = await klikData(x.p, '[data-a="dvr"]'); await tenang(x.p);
  const st = await toko(x.p);
  await x.ctx.close();
  return { bisa, pratinjau, st, errs: x.errs, lain };
}

(async () => {
  const { br, ctx } = await buka();
  await ctx.close();

  for (const nama of Object.keys(BENTUK)) {
    const { kode } = BENTUK[nama], seed = peta(nama), R = 'groups/' + kode + '/', h = HARAPAN[nama];

    // ---- 1. Bendahara membuka room: angka benar, tidak ada yang ditulis
    const x = await halaman(br, seed, 'uBen', kode), p = x.p;
    const beranda = (await p.locator('#view').innerText()).replace(/\s+/g, ' ');
    cek(nama + ' 1 Beranda memuat saldo ' + rp(h.saldo), beranda.includes(rp(h.saldo)) && !/NaN|undefined/.test(beranda), beranda.slice(0, 200));
    await p.click('#nav >> text=Laporan'); await tenang(p);
    const lap = await p.locator('#view').innerText();
    cek(nama + ' 2 Laporan tanpa NaN/undefined', !/NaN|undefined/.test(lap));
    const csv = await unduh(p, () => klikData(p, '[data-a="xc"]'));
    cek(nama + ' 3 rekap CSV terunduh', !!csv);
    hasilAcuan[nama] = { csv: csv ? csv.split('\r\n') : null };
    cek(nama + ' 4 membuka room dan Laporan tidak menulis apa pun', urut(await toko(p)) === urut(seed) && (await p.evaluate(() => (sessionStorage.getItem('__b') || '[]'))) === '[]');
    cek(nama + ' 5 tanpa galat JavaScript', x.errs.length === 0, x.errs.join(' || '));
    await x.ctx.close();

    // ---- 6. Cadangan Dev (v4) lalu pulih ke server kosong
    const d = await halaman(br, seed, DEV, kode);
    await devSemuaRoom(d.p);
    await klikData(d.p, '[data-a="dvm"][data-id="' + kode + '"]'); await tenang(d.p);
    const v4 = await unduh(d.p, () => klikData(d.p, '[data-a="dvb"][data-id="' + kode + '"]'));
    await d.ctx.close();
    cek(nama + ' 6 cadangan Dev versi 4 terunduh', !!v4 && JSON.parse(v4).versi === 4);
    if (!v4) continue;
    const berkas = path.join(tmp, nama + '-v4.json'); fs.writeFileSync(berkas, v4);
    const r = await pulihkan(br, berkas);
    const hilang = [], beda = [];
    Object.keys(seed).forEach((k) => {
      if (r.st[k] === undefined) hilang.push(k.slice(k.startsWith(R) ? R.length : 0));
      else if (urut(r.st[k]) !== urut(seed[k])) beda.push(k.slice(k.startsWith(R) ? R.length : 0));
    });
    const golongan = (a) => Array.from(new Set(a.map((k) => k.split('/')[0] + (/\/bukti\//.test(k) ? '/bukti' : '')))).sort();
    hasilAcuan[nama].pulihV4 = { hilang: hilang.sort(), berubah: beda.sort() };
    cek(nama + ' 7 [KINI] yang hilang setelah pulih hanya klaim, arsip, foto, atribusi',
      golongan(hilang).every((g) => ['klaim', 'klaim/bukti', 'klaimArsip', 'klaimArsip/bukti', 'logPelaku'].includes(g)), golongan(hilang).join(', '));
    cek(nama + ' 8 [KINI] yang berubah hanya log.srv dan tautMid.oleh',
      beda.every((k) => {
        const a = Object.assign({}, seed[R + k]), b = Object.assign({}, r.st[R + k]);
        if (k.startsWith('log/')) delete a.srv; else if (k.startsWith('tautMid/')) { delete a.oleh; delete b.oleh; } else return false;
        return urut(a) === urut(b);
      }), beda.join(', '));
    // Selain data lama room lain yang harus utuh, tidak boleh ada dokumen BARU di luar isi room yang dipulihkan (kecuali jejak audit Dev).
    const asing = Object.keys(r.st).filter((k) => !(k in r.lain) && !(k in seed) && !k.startsWith('audit/'));
    cek(nama + ' 9 pemulihan tidak mengubah room lain dan tidak menambah dokumen asing',
      Object.keys(r.lain).every((k) => urut(r.st[k]) === urut(r.lain[k])) && asing.length === 0, asing.join(', '));
    cek(nama + ' 10 tanpa galat JavaScript saat pulih', r.errs.length === 0, r.errs.join(' || '));
  }

  // ---- V: versi cadangan lain
  const kode = BENTUK['baru-bulanan'].kode, seed = peta('baru-bulanan');
  const host = await halaman(br, seed, 'uHost', kode);
  await host.p.click('#role'); await tenang(host.p);
  await klikData(host.p, '[data-go="kelola"]'); await tenang(host.p);
  await klikData(host.p, '[data-go="data"]'); await tenang(host.p);
  const v2 = await unduh(host.p, () => klikData(host.p, '[data-a="xj"]'));
  await host.ctx.close();
  cek('V1 cadangan Host terunduh, versi 2', !!v2 && JSON.parse(v2).versi === 2);
  if (v2) {
    const o = JSON.parse(v2);
    cek('V2 [KINI] cadangan Host tanpa akun, tautMid, akses, pembuat', ['akun', 'tautMid', 'akses', 'pembuat'].every((k) => !(k in o)), Object.keys(o).join());
    const f = path.join(tmp, 'host-v2.json'); fs.writeFileSync(f, v2);
    const r = await pulihkan(br, f);
    cek('V3 [KINI] cadangan Host DITOLAK pemulihan', !r.bisa && /bukan cadangan room Kaskita yang sah/.test(r.pratinjau) && !r.st['groups/' + kode], r.pratinjau);
  }
  const v4 = JSON.parse(fs.readFileSync(path.join(tmp, 'baru-bulanan-v4.json'), 'utf8'));
  const v3 = Object.assign({}, v4, { versi: 3 }); delete v3.pembuat;
  const f3 = path.join(tmp, 'v3.json'); fs.writeFileSync(f3, JSON.stringify(v3));
  const r3 = await pulihkan(br, f3);
  cek('V4 cadangan versi 3 (tanpa pembuat) bisa dipulihkan', r3.bisa && !!r3.st['groups/' + kode + '/members/m1'] && !r3.st['groups/' + kode + '/akses/pembuat']);

  // ---- acuan: rekaman perilaku main 6349c8f. Tulis hanya dengan REKAM_ACUAN=1.
  if (process.env.REKAM_ACUAN === '1') fs.writeFileSync(acuanBerkas, JSON.stringify(hasilAcuan, null, 1) + '\n');
  const acuan = JSON.parse(fs.readFileSync(acuanBerkas, 'utf8'));
  Object.keys(BENTUK).forEach((n) => cek(n + ' A rekap CSV dan hasil pulih sama dengan rekaman acuan', urut(acuan[n]) === urut(hasilAcuan[n])));

  await br.close();
  selesai();
})();
