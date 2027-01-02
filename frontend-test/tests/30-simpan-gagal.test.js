/* R1: klaim bayar, keputusan klaim, dan buat room saat koneksi putus, server menolak, atau balasan hilang.
 * (Lima pencatatan uang sudah diuji di tes 19 dan integrasi-test.) */
const { BASE, cek, selesai, tenang, konteks, chromium } = require('../helpers');
const K = 'K1ROOMAA', R = 'groups/' + K + '/';
const akun = (u, mid, nim) => ({ uid: u, status: 'terverifikasi', nim, namaAkun: 'N ' + u, email: u + '@mail.test', ts: 1, mid, oleh: 'uHost' });
const seed = {
  ['groups/' + K]: { nama: 'Room Uji', dibuat: 1 },
  [R + 'akses/pembuat']: { uid: 'uHost' },
  [R + 'akses/roles']: { uHost: 'host', uBen: 'bendahara', label: {} },
  [R + 'cfg/main']: { base: 10000, naik: [], periode: 'bulan', tipeAnggota: 'individu' },
  [R + 'cfg/bayar']: { dompet: 'Dana', nomor: '081234567890', an: 'Bendahara', ts: 1 },
  [R + 'members/mHost']: { nama: 'Host', nim: '1', mulai: '2026-01', aktif: true, ts: 1 },
  [R + 'members/mBen']: { nama: 'Bendahara', nim: '2', mulai: '2026-01', aktif: true, ts: 1 },
  [R + 'members/m1']: { nama: 'Andi', nim: '3', mulai: '2026-01', aktif: true, ts: 1 },
  [R + 'akun/uHost']: akun('uHost', 'mHost', '1'), [R + 'tautMid/mHost']: { uid: 'uHost', ts: 1, oleh: 'uHost' },
  [R + 'akun/uBen']: akun('uBen', 'mBen', '2'), [R + 'tautMid/mBen']: { uid: 'uBen', ts: 1, oleh: 'uHost' },
  [R + 'akun/uA']: akun('uA', 'm1', '3'), [R + 'tautMid/m1']: { uid: 'uA', ts: 1, oleh: 'uHost' },
};
const klaim = { mid: 'm1', uid: 'uA', jumlah: 10000, tgl: '2026-12-20', ts: 3, status: 'pending', aid: 'a-m1-seed0001' };
const BELUM = /belum terkonfirmasi server/i;

(async () => {
  const br = await chromium.launch();
  const errs = [];
  async function buka(uid, data, url) {
    const ctx = await konteks(br), p = await ctx.newPage();
    p.on('pageerror', (e) => errs.push(String(e)));
    await p.addInitScript(({ data, uid }) => {
      if (!sessionStorage.getItem('__st')) { sessionStorage.setItem('__st', JSON.stringify(data)); sessionStorage.setItem('__uid', uid); }
    }, { data, uid });
    await p.goto(BASE + (url === undefined ? '?r=' + K : url)); await tenang(p);
    return { ctx, p };
  }
  const ev = async (p, sel) => { const ada = await p.evaluate((sel) => { const e = document.querySelector(sel); if (e) e.click(); return !!e; }, sel); await tenang(p); return ada; };
  const teks = (p) => p.locator('body').innerText();
  const srv = (p, pre) => p.evaluate((pre) => Object.keys(window.__srvGet()).filter((k) => k.indexOf(pre) === 0), pre);
  const net = async (p, on) => { await p.evaluate((on) => window.__net(on), on); await tenang(p); };
  const opt = (p, o) => p.evaluate((o) => window.__opt(o), o);
  const muat = async (p) => { await p.reload(); await tenang(p); };
  const spanduk = (p) => p.locator('#stale').innerText().then((t) => t, () => '');
  const tampil = (p, ms) => p.waitForSelector('#stale:not([hidden])', { timeout: ms || 7000 }).then(() => true, () => false);

  async function siapKlaim(p) {
    await ev(p, '[data-a="byb"]'); await ev(p, '[data-a="byn"]'); await ev(p, '[data-a="byn"]');
    await p.check('#bysetuju'); await ev(p, '[data-a="byn"]');
    await p.evaluate(async () => {
      const c = document.createElement('canvas'); c.width = 300; c.height = 300;
      const g = c.getContext('2d'); for (let i = 0; i < 400; i++) { g.fillStyle = 'rgb(' + (i * 7 % 255) + ',' + (i * 13 % 255) + ',' + (i * 29 % 255) + ')'; g.fillRect(i % 20 * 15, (i / 20 | 0) * 15, 15, 15); }
      const blob = await new Promise((r) => c.toBlob(r, 'image/png'));
      const dt = new DataTransfer(); dt.items.add(new File([blob], 'bukti.png', { type: 'image/png' }));
      const f = document.querySelector('#kf'); f.files = dt.files; f.dispatchEvent(new Event('change', { bubbles: true }));
    });
    await p.waitForFunction(() => /Foto terlampir/.test(document.body.innerText)); await p.fill('#kj', '10000'); await tenang(p);
  }

  /* ---- klaim bayar ---- */
  let x = await buka('uA', seed);
  await siapKlaim(x.p); await net(x.p, false); await ev(x.p, '#kkirim');
  let t = await teks(x.p);
  cek('K1 klaim offline: belum terkonfirmasi, tidak menyatakan menunggu bendahara', BELUM.test(t) && !/Menunggu konfirmasi bendahara/.test(t), t.slice(0, 300));
  await muat(x.p); t = await teks(x.p);
  cek('K2 buka ulang saat masih offline: tetap dikenali belum terkonfirmasi', BELUM.test(t) && !/Menunggu konfirmasi bendahara/.test(t));
  await net(x.p, true); t = await teks(x.p);
  cek('K3 tersambung: jadi menunggu konfirmasi, tepat satu klaim di server', /Menunggu konfirmasi bendahara/.test(t) && !BELUM.test(t) && (await srv(x.p, R + 'klaim/')).length === 2);
  await x.ctx.close();

  x = await buka('uA', seed);
  await siapKlaim(x.p); await opt(x.p, { tolak: true }); await ev(x.p, '#kkirim');
  cek('K4 server menolak: pesan gagal, tidak ada klaim', /Gagal/.test(await teks(x.p)) && (await srv(x.p, R + 'klaim/')).length === 0);
  await opt(x.p, { tolak: false }); await muat(x.p); await siapKlaim(x.p);
  await x.p.evaluate(() => { const b = document.querySelector('#kkirim'); b.click(); b.click(); }); await tenang(x.p);
  cek('K5 ulangi, ketuk dua kali: tepat satu klaim dan satu bukti', (await srv(x.p, R + 'klaim/')).length === 2);
  await x.ctx.close();

  x = await buka('uA', seed);
  await siapKlaim(x.p); await opt(x.p, { ackLost: true }); await ev(x.p, '#kkirim');
  t = await teks(x.p);
  cek('K6 balasan hilang: server sudah menyimpan, layar belum menyatakan terkonfirmasi', (await srv(x.p, R + 'klaim/')).length === 2 && BELUM.test(t));
  await opt(x.p, { ackLost: false }); await x.p.evaluate(() => window.__ack()); await tenang(x.p);
  cek('K7 balasan tiba: jadi menunggu konfirmasi', /Menunggu konfirmasi bendahara/.test(await teks(x.p)));
  await x.ctx.close();

  /* ---- keputusan klaim ---- */
  const dgnKlaim = Object.assign({}, seed, { [R + 'klaim/m1']: klaim, [R + 'klaim/m1/bukti/foto']: { data: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAIAAABLbSncAAAAoUlEQVR4nGNgkLeLrZm96+YPcbPQksmbLn7g1/PN6V51ksEyonza1iufhQwD8vvWnnnNpemR3rb0yGMmhqKJG86/49XxzupccfwZq4pzUuOC/ff+ylgzrD71kkPdLbVl8aGHKKYyPGFWckyon7f3zm8pFFMZZG2iq2buuP5N1CQYxVSGsNIpmy99FND3y+1BMZWhf93ZN9xanhnty46imAoAl+ReAW82GTcAAAAASUVORK5CYII=', ts: 3 } });
  x = await buka('uBen', dgnKlaim);
  await ev(x.p, '[data-a="klb"]'); await net(x.p, false); await ev(x.p, '[data-a="kset"]');
  cek('D1 setujui saat offline: spanduk belum terkonfirmasi', (await tampil(x.p)) && BELUM.test(await spanduk(x.p)), await spanduk(x.p));
  await muat(x.p);
  cek('D2 buka ulang saat offline: spanduk tetap ada', (await tampil(x.p)) && BELUM.test(await spanduk(x.p)), await spanduk(x.p));
  await net(x.p, true);
  cek('D3 tersambung: spanduk hilang; satu pembayaran, satu arsip, klaim hilang', (await x.p.locator('#stale').isHidden()) && (await srv(x.p, R + 'pay/')).length === 1 &&
    (await srv(x.p, R + 'klaimArsip/a-m1-seed0001')).length === 2 && (await srv(x.p, R + 'klaim/')).length === 0, JSON.stringify(await srv(x.p, R)));
  await x.ctx.close();

  x = await buka('uBen', dgnKlaim);
  await ev(x.p, '[data-a="klb"]'); await opt(x.p, { tolak: true }); await ev(x.p, '[data-a="kset"]');
  cek('D4 server menolak keputusan: klaim tetap ada, tidak ada pembayaran, ada pesan gagal', (await srv(x.p, R + 'klaim/')).length === 2 && (await srv(x.p, R + 'pay/')).length === 0 && /Gagal/.test(await teks(x.p)));
  await x.ctx.close();

  /* ---- buat room ---- */
  const kosong = { 'cfg/kosong': {} };
  const rooms = async (p) => (await srv(p, 'groups/')).filter((k) => k.split('/').length === 2);
  async function isiRoom(p, nama) {
    await p.fill('#rn', nama || 'Room Baru'); await p.selectOption('#rp', 'bulan'); await p.selectOption('#rta', 'individu'); await p.fill('#rb', '5000');
  }
  const kirimRoom = (p) => ev(p, 'button[data-a="br"]');
  /** Kirim form dan tunggu aplikasi pindah ke room baru (halaman dimuat ulang). */
  const kirimPindah = async (p) => { await Promise.all([p.waitForEvent('load'), p.click('button[data-a="br"]')]); await tenang(p); };
  async function lengkap(p, label) {
    const r = await rooms(p), pre = (r[0] || '') + '/';
    const m = await srv(p, pre + 'members/'), a = await srv(p, pre + 'akun/'), c = await srv(p, pre + 'cfg/main'), l = await srv(p, pre + 'log/');
    cek(label, r.length === 1 && m.length === 1 && a.length === 1 && c.length === 1 && l.length === 1, JSON.stringify({ room: r.length, m: m.length, a: a.length, c: c.length, l: l.length }));
  }
  for (const [kode, path, ket] of [['R1', '/akun/', 'langkah kedua gagal'], ['R2', 'cfg/main', 'langkah ketiga gagal']]) {
    x = await buka('uBaru', kosong, '');
    await isiRoom(x.p); await opt(x.p, { tolakPath: path }); await kirimRoom(x.p);
    cek(kode + 'a ' + ket + ': pesan gagal, tidak pindah room', /Gagal membuat room/.test(await teks(x.p)));
    await opt(x.p, { tolakPath: '' }); await kirimPindah(x.p);
    await lengkap(x.p, kode + 'b ulangi dengan isian sama: tepat satu room lengkap');
    await x.ctx.close();
  }
  x = await buka('uBaru', kosong, '');
  await isiRoom(x.p); await opt(x.p, { ackLost: true }); await kirimRoom(x.p);
  // server sudah menyimpan tetapi balasan tidak pernah sampai; aplikasi ditutup, lalu dibuka lagi
  await x.p.goto(BASE); await tenang(x.p);
  await opt(x.p, { ackLost: false }); await x.p.evaluate(() => window.__ack()); await tenang(x.p);
  await isiRoom(x.p); await kirimPindah(x.p);
  await lengkap(x.p, 'R3 balasan hilang lalu dibuka ulang: tetap satu room lengkap');
  await x.ctx.close();

  x = await buka('uBaru', kosong, '');
  await isiRoom(x.p); await net(x.p, false); await kirimRoom(x.p);
  cek('R4 offline sejak awal: tidak ada room di server', (await rooms(x.p)).length === 0);
  await x.ctx.close();

  x = await buka('uBaru', kosong, '');
  await isiRoom(x.p); await opt(x.p, { tolakPath: '/akun/' }); await kirimRoom(x.p);
  await opt(x.p, { tolakPath: '' }); await isiRoom(x.p, 'Room Lain'); await kirimPindah(x.p);
  cek('R5 isian berbeda = room baru (tidak menimpa percobaan lama)', (await rooms(x.p)).length === 2);
  await x.ctx.close();

  cek('tidak ada galat JavaScript', errs.length === 0, errs.join(' || '));
  await br.close();
  selesai();
})().catch((e) => { cek('skenario terhenti: ' + e.message, false); selesai(); process.exit(1); });
