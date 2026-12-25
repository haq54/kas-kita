/* Angka tagihan sesudah impor dan sesudah cadangan dipulihkan, serta peringatan koreksi jumlah orang. */
const { fs, BASE, cek, selesai, tenang, konteks, chromium } = require('../helpers');
const DEV = 'bjA3cKodmmfTmgh7tjWPdQoLmKb2';
const K = 'K1ROOMAA', R = 'groups/' + K + '/';
const SEKARANG = new Date('2026-12-23T12:00:00');   // Rabu; minggu berjalan 21 Des, bulan berjalan Des
const ts16 = new Date('2026-12-16T12:00:00').getTime();

function seed(cfg, isi) {
  const s = {
    ['groups/' + K]: { nama: 'Room Uji', dibuat: 1 },
    [R + 'akses/pembuat']: { uid: 'uHost' },
    [R + 'akses/roles']: { uHost: 'host', label: {} },
    [R + 'cfg/main']: cfg,
    [R + 'akun/uHost']: { uid: 'uHost', status: 'terverifikasi', nim: '', namaAkun: 'Host', email: 'h@mail.test', ts: 1, mid: 'mHost', oleh: 'uHost' },
    [R + 'tautMid/mHost']: { uid: 'uHost', ts: 1, oleh: 'uHost' },
    'groups/K2ROOMBB': { nama: 'Room Kedua', dibuat: 1 },
    'groups/K2ROOMBB/akses/roles': { uHost2: 'host', label: {} },
    'groups/K2ROOMBB/cfg/main': { base: 10000, naik: [], periode: 'bulan', tipeAnggota: 'individu' },
  };
  Object.keys(isi).forEach((k) => { s[R + k] = isi[k]; });
  return s;
}
const MINGGUAN = seed({ base: 5000, naik: [{ dari: '2026-12-14', nominal: 6000 }], periode: 'minggu', tipeAnggota: 'individu' }, {
  'members/mHost': { nama: 'Host', nim: '', mulai: '2026-12', aktif: true, ts: ts16 },   // format lama
  'members/m1': { nama: 'Andi', nim: '3', mulai: '2026-12-07', aktif: true, ts: 1 },
  'pay/p1': { mid: 'mHost', tgl: '2026-12-16', jumlah: 30000, ts: 5 },
  'pay/p2': { mid: 'm1', tgl: '2026-12-08', jumlah: 5000, ts: 6 },
  'exp/x1': { kind: 'masuk', ket: 'Donasi', tgl: '2026-12-09', jumlah: 2000, ts: 7 },
  'exp/x2': { kind: 'keluar', ket: 'Spidol', tgl: '2026-12-15', jumlah: 3000, ts: 8 },
});
const KELOMPOK = seed({ base: 10000, naik: [], periode: 'bulan', tipeAnggota: 'kelompok' }, {
  'members/mHost': { nama: 'Host', nim: '', mulai: '2026-10', aktif: false, selesai: '0000-00', ts: 1 },
  'members/mA': { nama: 'Kelas A', nim: '11', mulai: '2026-10', aktif: true, ts: 1, jumlah: [{ dari: '2026-10', n: 2 }, { dari: '2026-12', n: 3 }] },
  'pay/p1': { mid: 'mA', tgl: '2026-10-05', jumlah: 45000, ts: 5 },
});

(async () => {
  const br = await chromium.launch();
  const errs = [];
  async function buka(data, opsi) {
    const ctx = await konteks(br, opsi), p = await ctx.newPage();
    p.on('pageerror', (e) => errs.push(String(e)));
    await p.clock.setFixedTime(SEKARANG);
    await p.addInitScript(({ data }) => {
      if (!sessionStorage.getItem('__st')) { sessionStorage.setItem('__st', JSON.stringify(data)); sessionStorage.setItem('__uid', 'uHost'); }
      window.__clip = null;
      Object.defineProperty(navigator, 'clipboard', { value: { writeText: (t) => { window.__clip = t; return Promise.resolve(); } }, configurable: true });
    }, { data });
    await p.goto(BASE + '?r=' + K); await tenang(p);
    return { ctx, p };
  }
  const ev = async (p, sel) => { const ada = await p.evaluate((sel) => { const e = document.querySelector(sel); if (e) e.click(); return !!e; }, sel); await tenang(p); return ada; };
  const angka = (p, skrg) => p.evaluate(({ R, skrg }) => {
    const st = window.__store, ambil = (c) => Object.keys(st).filter((k) => k.indexOf(R + c + '/') === 0).map((k) => Object.assign({ id: k.split('/').pop() }, st[k]));
    const I = window.KaskitaIuran, cfg = st[R + 'cfg/main'], o = {};
    ambil('members').forEach((m) => { const h = I.hitung(cfg, m, ambil('pay'), ambil('exp'), skrg); o[m.nama] = { mulai: m.mulai, tagih: h.tagih, kurang: h.kurang, dimuka: h.dimuka, paid: h.paid }; });
    return o;
  }, { R, skrg });
  async function tampilan(p) {
    await p.goto(BASE + '?r=' + K); await tenang(p);
    const beranda = await p.locator('#view').innerText();
    await p.click('#nav >> text=Laporan'); await tenang(p);
    const rekap = await p.locator('.rekap').innerText();
    await ev(p, '[data-a="xs"]');
    const ringkas = await p.evaluate(() => window.__clip);
    return { beranda, rekap, ringkas };
  }

  /* ---- A: cadangan -> hapus -> pulihkan */
  async function putaran(label, data, skrg, harap, saldo) {
    const { ctx, p } = await buka(data, { acceptDownloads: true });
    const a0 = await angka(p, skrg), t0 = await tampilan(p);
    for (const n of Object.keys(harap)) {
      const h = a0[n];
      cek(label + ' angka awal ' + n, h && JSON.stringify([h.tagih, h.kurang, h.dimuka]) === JSON.stringify(harap[n]), JSON.stringify(h));
    }
    cek(label + ' saldo awal tampil', t0.beranda.includes(saldo) && t0.ringkas && t0.ringkas.includes(saldo), t0.ringkas);

    await p.evaluate((u) => sessionStorage.setItem('__uid', u), DEV);
    await p.goto(BASE + '?r=K2ROOMBB'); await tenang(p);
    await p.click('#role'); await tenang(p);
    await ev(p, '[data-go="semua"]');
    await p.locator('.dvgh').first().waitFor(); await p.evaluate(() => { let t; while ((t = document.querySelector('.dvgh[aria-expanded="false"]'))) t.click(); });   // grup per pembuat
    await ev(p, '[data-a="dvm"][data-id="K1ROOMAA"]');
    const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 8000 }), p.click('[data-a="dvb"][data-id="K1ROOMAA"]')]);
    const berkas = require('path').join(fs.mkdtempSync(require('path').join(require('os').tmpdir(), 'kaskita-')), 'cadangan.json');
    await dl.saveAs(berkas); await tenang(p);
    for (let n = 0; n < 12 && !(await p.locator('#dk').count()); n++) {
      if (!(await ev(p, '.dvp [data-a="dh"][data-id="K1ROOMAA"]'))) await ev(p, '[data-a="dvm"][data-id="K1ROOMAA"]');
    }
    await p.evaluate((K) => { document.querySelector('#dk').value = K; document.querySelector('[data-a="dh2"]').click(); }, K); await tenang(p);
    const sisa = await p.evaluate((R) => Object.keys(window.__store).filter((k) => k.indexOf(R) === 0).length, R);
    cek(label + ' room terhapus sebelum dipulihkan', sisa === 0, String(sisa));
    await p.click('#role'); await tenang(p);
    await ev(p, '[data-go="semua"]');
    await p.setInputFiles('#dvf', berkas); await tenang(p);
    await ev(p, '[data-a="dvr"]');

    await p.evaluate(() => sessionStorage.setItem('__uid', 'uHost'));
    await p.goto(BASE + '?r=' + K); await tenang(p);
    const a1 = await angka(p, skrg), t1 = await tampilan(p);
    cek(label + ' angka tiap anggota sama sesudah dipulihkan', JSON.stringify(Object.entries(a0).sort()) === JSON.stringify(Object.entries(a1).sort()), JSON.stringify(a1));
    cek(label + ' Beranda sama', t0.beranda === t1.beranda, t1.beranda.replace(/\n+/g, ' | ').slice(0, 200));
    cek(label + ' Rekap sama', t0.rekap === t1.rekap, t1.rekap.replace(/\n+/g, ' | ').slice(0, 200));
    cek(label + ' ringkasan kas sama', t0.ringkas === t1.ringkas, t1.ringkas);
    await ctx.close();
  }
  await putaran('A mingguan:', MINGGUAN, '2026-12-21', { Host: [12000, 0, 18000], Andi: [17000, 12000, 0] }, 'Rp34.000');
  await putaran('B kelompok:', KELOMPOK, '2026-12', { 'Kelas A': [70000, 25000, 0] }, 'Rp45.000');

  /* ---- C: impor */
  async function impor(label, cfg, baris, mulai, skrg, harap) {
    const { ctx, p } = await buka(seed(cfg, { 'members/mHost': { nama: 'Host', nim: '', mulai: '2026-12', aktif: false, selesai: '0000-00', ts: 1 } }));
    await p.click('#role'); await tenang(p);
    await ev(p, '[data-go="kelola"]'); await ev(p, '[data-go="anggota"]');
    await p.fill('#ib', baris); await p.fill('#im', mulai);
    await ev(p, '[data-a="ipr"]'); await ev(p, '[data-a="iok"]');
    const a = await angka(p, skrg);
    for (const n of Object.keys(harap)) {
      const h = a[n];
      cek(label + ' impor ' + n + ': mulai, tagih, kurang', h && JSON.stringify([h.mulai, h.tagih, h.kurang]) === JSON.stringify(harap[n]), JSON.stringify(a));
    }
    await ctx.close();
  }
  const cfgK = { kodeLabel: 'Kode', kodeTampil: false };
  await impor('C mingguan:', { base: 5000, naik: [], periode: 'minggu', tipeAnggota: 'individu' }, 'Budi\nCici', '2026-12-09', '2026-12-21', { Budi: ['2026-12-07', 15000, 15000], Cici: ['2026-12-07', 15000, 15000] });
  await impor('C bulanan:', { base: 10000, naik: [], periode: 'bulan', tipeAnggota: 'individu' }, 'Budi', '2026-10', '2026-12', { Budi: ['2026-10', 30000, 30000] });
  await impor('C kelompok:', Object.assign({ base: 10000, naik: [], periode: 'bulan', tipeAnggota: 'kelompok' }, cfgK), 'Kelas B, 3', '2026-11', '2026-12', { 'Kelas B': ['2026-11', 60000, 60000] });

  /* ---- D: peringatan koreksi jumlah orang */
  {
    const { ctx, p } = await buka(KELOMPOK);
    await p.click('#nav >> text=Anggota'); await tenang(p);
    await p.locator('#list >> text=Kelas A').first().click(); await tenang(p);
    const jumlah = () => p.evaluate((R) => JSON.stringify(window.__store[R + 'members/mA'].jumlah), R);
    const isi = async (n, dari) => { if (!(await p.locator('#ej').count())) await ev(p, '[data-a="pen"][data-id="mA"]'); await p.fill('#ej', n); await p.fill('#eb', dari); await ev(p, '[data-a="sj"][data-id="mA"]'); };
    const awal = await jumlah();
    await isi('4', '2026-11');
    const pesan = await p.locator('#jmsg').innerText();
    cek('D1 periode lalu: peringatan menyebut tagihan, rekap, dan saldo', /Rp70\.000 menjadi Rp/.test(pesan) && /rekap periode sebelumnya ikut dihitung ulang/.test(pesan) && /saldo tidak berubah/.test(pesan), pesan);
    cek('D2 ketukan pertama belum menyimpan', (await jumlah()) === awal);
    await ev(p, '[data-a="sj"][data-id="mA"]');
    cek('D3 ketukan kedua menyimpan', /"dari":"2026-11","n":4/.test(await jumlah()), await jumlah());
    await isi('5', '2027-02');
    cek('D4 periode depan tersimpan tanpa peringatan', /"dari":"2027-02","n":5/.test(await jumlah()), await jumlah());
    await ctx.close();
  }
  /* ---- E: tambah anggota manual di room mingguan: mulai selalu Senin (termasuk bila memilih hari Minggu) */
  {
    const { ctx, p } = await buka(MINGGUAN);
    await p.click('#role'); await tenang(p);
    await ev(p, '[data-go="kelola"]'); await ev(p, '[data-go="anggota"]');
    for (const [nama, tgl, senin, tagih] of [['Dodi', '2026-12-23', '2026-12-21', 6000], ['Eka', '2026-12-13', '2026-12-07', 17000]]) {
      await p.fill('#an', nama); await p.fill('#am', tgl); await ev(p, '[data-a="aok"]');
      const h = (await angka(p, '2026-12-21'))[nama];
      cek('E tambah manual ' + nama + ' (' + tgl + '): mulai Senin ' + senin, h && h.mulai === senin && h.tagih === tagih, JSON.stringify(h));
    }
    await ctx.close();
  }
  cek('tidak ada galat JavaScript', errs.length === 0, errs.join(' || '));
  await br.close();
  selesai();
})();
