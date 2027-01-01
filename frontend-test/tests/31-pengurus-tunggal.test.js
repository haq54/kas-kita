/* A2: panduan saat Host satu-satunya pengurus, dan perilaku setelah ada pengurus kedua. */
const { BASE, cek, selesai, tenang, konteks, chromium } = require('../helpers');
const K = 'K1ROOMAA', R = 'groups/' + K + '/';
const BEN = 'uBendahara0000000000001';
const akun = (u, mid, nim) => ({ uid: u, status: 'terverifikasi', nim, namaAkun: 'N ' + u, email: u + '@mail.test', ts: 1, mid, oleh: 'uHost' });
function seed({ ben, hostTaut = true, benTaut = true } = {}) {
  const s = {
    ['groups/' + K]: { nama: 'Room Uji', dibuat: 1 },
    [R + 'akses/pembuat']: { uid: 'uHost' },
    [R + 'akses/roles']: Object.assign({ uHost: 'host', label: {} }, ben ? { [BEN]: 'bendahara' } : {}),
    [R + 'cfg/main']: { base: 10000, naik: [], periode: 'bulan', tipeAnggota: 'individu' },
    [R + 'members/mHost']: { nama: 'Host', nim: '1', mulai: '2026-01', aktif: true, ts: 1 },
    [R + 'members/mBen']: { nama: 'Ben', nim: '2', mulai: '2026-01', aktif: true, ts: 1 },
    [R + 'members/m1']: { nama: 'Andi', nim: '3', mulai: '2026-01', aktif: true, ts: 1 },
    [R + 'akun/uA']: akun('uA', 'm1', '3'), [R + 'tautMid/m1']: { uid: 'uA', ts: 1, oleh: 'uHost' },
    [R + 'klaim/m1']: { mid: 'm1', uid: 'uA', jumlah: 10000, tgl: '2026-12-20', ts: 3, status: 'pending', aid: 'a-m1-seed0001' },
    [R + 'klaim/m1/bukti/foto']: { data: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAIAAABLbSncAAAAoUlEQVR4nGNgkLeLrZm96+YPcbPQksmbLn7g1/PN6V51ksEyonza1iufhQwD8vvWnnnNpemR3rb0yGMmhqKJG86/49XxzupccfwZq4pzUuOC/ff+ylgzrD71kkPdLbVl8aGHKKYyPGFWckyon7f3zm8pFFMZZG2iq2buuP5N1CQYxVSGsNIpmy99FND3y+1BMZWhf93ZN9xanhnty46imAoAl+ReAW82GTcAAAAASUVORK5CYII=', ts: 3 },
  };
  if (hostTaut) { s[R + 'akun/uHost'] = akun('uHost', 'mHost', '1'); s[R + 'tautMid/mHost'] = { uid: 'uHost', ts: 1, oleh: 'uHost' }; }
  if (ben && benTaut) { s[R + 'akun/' + BEN] = akun(BEN, 'mBen', '2'); s[R + 'tautMid/mBen'] = { uid: BEN, ts: 1, oleh: 'uHost' }; }
  return s;
}

(async () => {
  const br = await chromium.launch();
  const errs = [];
  async function buka(data, uid) {
    const ctx = await konteks(br), p = await ctx.newPage();
    p.on('pageerror', (e) => errs.push(String(e)));
    await p.addInitScript(({ data, uid }) => {
      if (!sessionStorage.getItem('__st')) { sessionStorage.setItem('__st', JSON.stringify(data)); sessionStorage.setItem('__uid', uid); }
    }, { data, uid: uid || 'uHost' });
    await p.goto(BASE + '?r=' + K); await tenang(p);
    return { ctx, p };
  }
  const ev = async (p, sel) => { const ada = await p.evaluate((sel) => { const e = document.querySelector(sel); if (e) e.click(); return !!e; }, sel); await tenang(p); return ada; };
  const teks = (p) => p.locator('#view').innerText();
  const n = (p, sel) => p.locator(sel).count();
  const ke = async (p, ...langkah) => { await p.click('#role'); await tenang(p); for (const l of langkah) await ev(p, '[data-go="' + l + '"]'); };
  const sebagai = async (p, uid) => { await p.evaluate((u) => sessionStorage.setItem('__uid', u), uid); await p.goto(BASE + '?r=' + K); await tenang(p); };

  /* A: Host tunggal tertaut */
  let x = await buka(seed());
  await ev(x.p, '[data-a="klb"]');
  cek('A1 Host tunggal tertaut: Setujui dan Tolak tersedia', (await n(x.p, '[data-a="kset"]')) === 1 && (await n(x.p, '[data-a="ktol"]')) === 1);
  await ke(x.p, 'kelola', 'pengurus');
  cek('A2 halaman Pengurus menjelaskan posisi satu-satunya pengurus', /satu-satunya pengurus/.test(await teks(x.p)), await teks(x.p));
  await x.ctx.close();

  /* B: Host tunggal belum tertaut: tidak ada tindakan mustahil, ada jalan keluar */
  x = await buka(seed({ hostTaut: false }));
  await ev(x.p, '[data-a="klb"]');
  let t = await teks(x.p);
  cek('B1 klaim: tombol Setujui/Tolak tidak ditampilkan, ada penjelasan', (await n(x.p, '[data-a="kset"], [data-a="ktol"]')) === 0 && /belum tertaut/.test(t), t);
  await ke(x.p, 'akun');
  t = await teks(x.p);
  cek('B2 Akun: dijelaskan tidak ada yang bisa menyetujui; ada tombol Angkat Bendahara', /tidak ada yang bisa menyetujui/.test(t) && (await n(x.p, '#view [data-go="pengurus"]')) === 1, t);
  await x.p.fill('#ajn', 'Host'); await x.p.fill('#aji', '1'); await ev(x.p, '[data-a="ajuan"]');
  t = await teks(x.p);
  cek('B3 sesudah mengajukan: tidak menyuruh menunggu pengurus yang tidak ada', !/menunggu persetujuan pengurus lain/.test(t) && /tidak ada yang bisa menyetujui/.test(t), t);
  await x.p.click('#role'); await tenang(x.p); await ev(x.p, '[data-go="kelola"]'); await ev(x.p, '[data-go="tautan"]');
  cek('B4 Penautan akun: ajuan sendiri disertai jalan keluar', /tidak ada yang bisa menyetujui/.test(await teks(x.p)) && (await n(x.p, '#view [data-go="pengurus"]')) === 1, await teks(x.p));
  await ev(x.p, '#view [data-go="pengurus"]');
  await x.p.fill('#pu', BEN); await x.p.fill('#pn', 'Ben'); await ev(x.p, '[data-a="pad"]');
  await sebagai(x.p, BEN);
  await ke(x.p, 'kelola', 'tautan');
  await ev(x.p, '[data-a="tsetuju"]'); await ev(x.p, '[data-a="tsetuju"]');
  const a = await x.p.evaluate((k) => window.__store[k], R + 'akun/uHost');
  cek('B5 Bendahara menyetujui ajuan Host', a && a.status === 'terverifikasi' && a.mid === 'mHost', JSON.stringify(a));
  await sebagai(x.p, 'uHost'); await ev(x.p, '[data-a="klb"]');
  cek('B6 Host kini tertaut: bisa memutus klaim anggota', (await n(x.p, '[data-a="kset"]')) === 1);
  await x.ctx.close();

  /* C: dua pengurus, klaim milik Host sendiri */
  const milikHost = (s) => { delete s[R + 'klaim/m1']; delete s[R + 'klaim/m1/bukti/foto']; s[R + 'klaim/mHost'] = { mid: 'mHost', uid: 'uHost', jumlah: 10000, tgl: '2026-12-20', ts: 3, status: 'pending', aid: 'a-mHost-seed0001' }; s[R + 'klaim/mHost/bukti/foto'] = { data: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAIAAABLbSncAAAAoUlEQVR4nGNgkLeLrZm96+YPcbPQksmbLn7g1/PN6V51ksEyonza1iufhQwD8vvWnnnNpemR3rb0yGMmhqKJG86/49XxzupccfwZq4pzUuOC/ff+ylgzrD71kkPdLbVl8aGHKKYyPGFWckyon7f3zm8pFFMZZG2iq2buuP5N1CQYxVSGsNIpmy99FND3y+1BMZWhf93ZN9xanhnty46imAoAl+ReAW82GTcAAAAASUVORK5CYII=', ts: 3 }; return s; };
  x = await buka(milikHost(seed({ ben: true })));
  await ev(x.p, '[data-a="klb"]'); t = await teks(x.p);
  cek('C1 ada Bendahara tertaut: Host tidak bisa memutus klaimnya sendiri', (await n(x.p, '[data-a="kset"]')) === 0 && /Pengurus lain yang harus/.test(t) && !/belum ada yang akunnya tertaut/.test(t), t);
  await sebagai(x.p, BEN); await ev(x.p, '[data-a="klb"]');
  cek('C2 Bendahara bisa memutus klaim Host', (await n(x.p, '[data-a="kset"]')) === 1);
  await x.ctx.close();
  x = await buka(milikHost(seed({ ben: true, benTaut: false })));
  await ev(x.p, '[data-a="klb"]'); t = await teks(x.p);
  cek('C3 Bendahara belum tertaut: dijelaskan apa yang harus dilakukan', (await n(x.p, '[data-a="kset"]')) === 0 && /belum ada yang akunnya tertaut/.test(t), t);
  await x.ctx.close();

  cek('tidak ada galat JavaScript', errs.length === 0, errs.join(' || '));
  await br.close();
  selesai();
})().catch((e) => { cek('skenario terhenti: ' + e.message, false); selesai(); process.exit(1); });
