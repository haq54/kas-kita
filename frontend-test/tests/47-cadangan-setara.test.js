/* Tahap B1: cadangan/pemulihan dipindah ke cadangan.js. Acuan di fixtures/cadangan-acuan.json DIREKAM DARI KODE SEBELUM PEMINDAHAN
 * (commit 1356352): isi file cadangan Host dan Dev, pratinjau dan penolakan file, urutan batch pemulihan, dan isi data sesudahnya,
 * untuk 8 bentuk room sintetis dan satu room besar (memaksa potongan 400 dokumen dan 100 pasang identitas).
 * Server tiruan tidak menegakkan Rules: tes ini membuktikan KESETARAAN perilaku, BUKAN keamanan atau kelengkapan pemulihan.
 * Jangan rekam ulang agar tes lulus. Rekam ulang (REKAM_ACUAN=1) hanya bila format atau perilaku memang sengaja diubah. */
const path = require('path'), os = require('os'), crypto = require('crypto');
const { chromium, fs, BASE, cek, selesai, tenang, konteks } = require('../helpers');
const { DEV, BENTUK, peta } = require('../fixtures/bentuk-room.js');
const ACUAN = path.join(__dirname, '..', 'fixtures', 'cadangan-acuan.json');
const hasil = {}, errs = [];
(async () => {
  const br = await chromium.launch();
  async function hal(seed, uid, kode) {
    // zona waktu peramban dipatok: nama berkas cadangan memakai tanggal lokal
    const ctx = await konteks(br, { acceptDownloads: true, serviceWorkers: 'block', timezoneId: 'Asia/Jakarta' }), p = await ctx.newPage();
    p.on('pageerror', (e) => errs.push(String(e)));
    await p.clock.setFixedTime(new Date('2026-12-29T08:00:00+07:00'));
    await p.addInitScript(({ seed, uid }) => { let s = 1; Math.random = () => (s = (s * 16807) % 2147483647) / 2147483647;
      if (!sessionStorage.getItem('__st')) { sessionStorage.setItem('__st', JSON.stringify(seed)); sessionStorage.setItem('__uid', uid); } }, { seed, uid });
    await p.goto(BASE + '?r=' + kode); await tenang(p); return { ctx, p };
  }
  const unduh = async (p, sel) => { const [d] = await Promise.all([p.waitForEvent('download', { timeout: 8000 }), p.click(sel)]); return { nama: d.suggestedFilename(), isi: fs.readFileSync(await d.path(), 'utf8') }; };
  const semua = async (p) => { await p.click('#role'); await tenang(p); await p.click('[data-go="semua"]'); await tenang(p); await p.evaluate(() => { let t; while ((t = document.querySelector('.dvgh[aria-expanded="false"]'))) t.click(); }); };
  const lain = { 'groups/ZZROOMZZ': { nama: 'Lain', dibuat: 1 }, 'groups/ZZROOMZZ/akses/roles': { uX: 'host', label: {} }, 'groups/ZZROOMZZ/cfg/main': { base: 10000, naik: [], periode: 'bulan', tipeAnggota: 'individu' } };
  async function pulih(nama, teks, seed, opsi) {
    const x = await hal(seed, DEV, 'ZZROOMZZ'); await semua(x.p);
    const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'b1-')), 'c.json'); fs.writeFileSync(f, teks);
    await x.p.setInputFiles('#dvf', f); await tenang(x.p); await x.p.waitForFunction(() => document.querySelector('#dvPv').innerHTML !== '');
    hasil[nama + ' pratinjau'] = await x.p.locator('#dvPv').innerHTML();
    if (opsi) await x.p.evaluate((o) => window.__opt(o), opsi);
    if (await x.p.locator('[data-a="dvr"]').count()) {
      await x.p.click('[data-a="dvr"]'); await tenang(x.p, 20000);
      await x.p.waitForFunction(() => !/Memulihkan/.test((document.querySelector('#dvPm') || {}).textContent || ''));
      hasil[nama + ' pesan'] = await x.p.evaluate(() => { const e = document.querySelector('#dvPm'); return e && [e.className, e.textContent]; });
      hasil[nama + ' batch'] = await x.p.evaluate(() => JSON.parse(sessionStorage.getItem('__b') || '[]'));
      hasil[nama + ' store'] = await x.p.evaluate(() => Object.keys(window.__store).sort().map((k) => [k, window.__store[k]]));
    }
    await x.ctx.close();
  }
  for (const n of Object.keys(BENTUK)) {
    const kode = BENTUK[n].kode, seed = peta(n);
    const h = await hal(seed, 'uHost', kode);
    await h.p.click('#role'); await tenang(h.p); await h.p.click('[data-go="kelola"]'); await tenang(h.p); await h.p.click('[data-go="data"]'); await tenang(h.p);
    hasil[n + ' host'] = await unduh(h.p, '[data-a="xj"]'); hasil[n + ' host pesan'] = await h.p.locator('#dmsg').textContent();
    await h.ctx.close();
    const d = await hal(Object.assign({}, seed, lain), DEV, 'ZZROOMZZ'); await semua(d.p);
    await d.p.click('[data-a="dvm"][data-id="' + kode + '"]'); await tenang(d.p);
    hasil[n + ' dev'] = await unduh(d.p, '[data-a="dvb"][data-id="' + kode + '"]'); await tenang(d.p);
    hasil[n + ' dev audit'] = await d.p.evaluate(() => Object.keys(window.__store).filter((k) => /^audit\//.test(k)).map((k) => window.__store[k]));
    await d.ctx.close();
    await pulih(n + ' pulih-kosong', hasil[n + ' dev'].isi, lain);
    await pulih(n + ' pulih-timpa', hasil[n + ' dev'].isi, Object.assign({}, seed, lain));
  }
  // room besar: memaksa pemotongan batch 400 dokumen dan 100 pasang identitas
  const besar = { versi: 4, kode: 'BESARAAA', nama: 'Besar', pembuat: 'uHost', dibuat: 1, akses: { uHost: 'host', label: {} }, cfg: { base: 1 }, bayar: { a: 1 }, fitur: { b: 1 },
    members: [], pay: [], exp: [], log: [], iur: [], ipay: [], iexp: [], akun: [], tautMid: [] };
  for (let i = 0; i < 950; i++) { besar.pay.push({ id: 'p' + i, d: { jumlah: i } }); besar.log.push({ id: 'l' + i, d: { ts: i, srv: i } }); }
  for (let i = 0; i < 230; i++) { besar.members.push({ id: 'm' + i, d: { nama: 'A' + i, mulai: '2026-01', aktif: true, ts: 1 } });
    besar.akun.push({ id: 'u' + i, d: { uid: 'u' + i, mid: 'm' + i, status: 'terverifikasi' } }); besar.tautMid.push({ id: 'm' + i, d: { uid: 'u' + i, ts: 1, oleh: 'uHost' } }); }
  for (let i = 0; i < 450; i++) besar.akun.push({ id: 'w' + i, d: { uid: 'w' + i, status: 'menunggu' } });
  await pulih('besar', JSON.stringify(besar), Object.assign({ 'groups/BESARAAA/log/l3': { ts: 3 } }, lain));
  await pulih('ditolak', JSON.stringify(besar), lain, { tolak: true });
  const dasar = JSON.parse(hasil['baru-bulanan dev'] ? hasil['baru-bulanan dev'].isi : hasil[Object.keys(BENTUK)[0] + ' dev'].isi);
  const rusak = { 'bukan-json': 'x{', 'null': 'null', 'versi2': JSON.stringify(Object.assign({}, dasar, { versi: 2 })), 'versi3': JSON.stringify(Object.assign({}, dasar, { versi: 3 })),
    'kode-salah': JSON.stringify(Object.assign({}, dasar, { kode: 'a/b' })), 'nama-angka': JSON.stringify(Object.assign({}, dasar, { nama: 1 })), 'tanpa-anggota': JSON.stringify(Object.assign({}, dasar, { members: null })) };
  for (const k of Object.keys(rusak)) await pulih('berkas ' + k, rusak[k], lain);
  const sidik = {};
  Object.keys(hasil).sort().forEach((k) => { sidik[k] = crypto.createHash('sha256').update(JSON.stringify(hasil[k]) || 'undefined').digest('hex').slice(0, 16); });
  if (process.env.REKAM_ACUAN) fs.writeFileSync(ACUAN, JSON.stringify(sidik, null, 1) + '\n');
  const acuan = JSON.parse(fs.readFileSync(ACUAN, 'utf8'));
  const titik = Object.keys(Object.assign({}, acuan, sidik));
  const kelompok = [['cadangan Host', / host( pesan)?$/], ['cadangan Dev dan auditnya', / dev( audit)?$/], ['pratinjau dan penolakan file', / pratinjau$/],
    ['pulih: batch, data, pesan', /(pulih-kosong|pulih-timpa|^besar|^ditolak|^berkas [a-z0-9-]+) (batch|store|pesan)$/]];
  kelompok.forEach(([nama, re]) => {
    const k = titik.filter((x) => re.test(x)), beda = k.filter((x) => acuan[x] !== sidik[x]);
    cek(nama + ' sama dengan sebelum pemindahan (' + k.length + ' titik)', k.length > 0 && beda.length === 0, beda.slice(0, 5).join(', '));
  });
  const tercakup = (x) => kelompok.some(([, re]) => re.test(x));
  cek('semua titik acuan masuk salah satu pemeriksaan', titik.every(tercakup), titik.filter((x) => !tercakup(x)).join(', '));
  cek('tidak ada galat JavaScript', errs.length === 0, errs.join(' || '));
  await br.close();
  selesai();
})();
