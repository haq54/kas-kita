/* Riwayat tagihan di detail anggota: periode paling lama di atas, terbaru di bawah (searah tabel Laporan). Hanya urutan; angka tetap dari iuran.js. */
const H = require('../helpers');
const IU = require('../../iuran.js');
const BLN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
const iso = (y, m, d) => y + '-' + IU.pad2(BLN.indexOf(m) + 1) + (d ? '-' + IU.pad2(+d) : '');
/* tanggal awal periode dari label layar: "Des 2026", "14–20 Des 2026", "30 Nov–6 Des 2026", "28 Des 2026–3 Jan 2027" */
const awal = (s) => { let m;
  if ((m = s.match(/^([A-Z][a-z]{2}) (\d{4})/))) return iso(m[2], m[1]);
  if ((m = s.match(/^(\d+) ([A-Z][a-z]{2}) (\d{4})–/))) return iso(m[3], m[2], m[1]);
  if ((m = s.match(/^(\d+) ([A-Z][a-z]{2})–\d+ [A-Z][a-z]{2} (\d{4})/))) return iso(m[3], m[2], m[1]);
  if ((m = s.match(/^(\d+)–\d+ ([A-Z][a-z]{2}) (\d{4})/))) return iso(m[3], m[2], m[1]);
  return '?' + s; };
const naik = (a) => a.every((x, i) => !i || a[i - 1] < x);
const K = 'K1ROOMAA', R = 'groups/' + K + '/';
const room = (periode, members, pays) => { const o = { ['groups/' + K]: { nama: 'Kas B', dibuat: 1 }, [R + 'akses/pembuat']: { uid: 'uHost' }, [R + 'akses/roles']: { uHost: 'host', label: {} },
  [R + 'cfg/main']: { base: 5000, naik: [], periode, tipeAnggota: 'individu' } };
  members.forEach((m) => { o[R + 'members/' + m.id] = Object.assign({ aktif: true, nim: '1' }, m); delete o[R + 'members/' + m.id].id; });
  pays.forEach((p, i) => { o[R + 'pay/p' + i] = p; }); return o; };
const MINGGUAN = { members: [
    { id: 'w1', nama: 'Citra', mulai: '2026-11-30', ts: 1 },                                                   /* lintas bulan; bayar di muka sampai 2027 */
    { id: 'w2', nama: 'Andi', mulai: '2026-11', ts: new Date('2026-11-18T10:00:00').getTime() },               /* room mingguan lama: mulai berformat bulan */
    { id: 'w3', nama: 'Budi', mulai: '2026-10-26', aktif: false, selesai: '2026-11-09', ts: 1 }],
  pays: [{ mid: 'w1', tgl: '2026-12-01', jumlah: 5000, ts: 1 }, { mid: 'w1', tgl: '2026-12-08', jumlah: 62000, ts: 2 }, { mid: 'w2', tgl: '2026-11-20', jumlah: 7000, ts: 3 }] };
const BULANAN = { members: [{ id: 'b1', nama: 'Dewi', mulai: '2025-11', ts: 1 }], pays: [{ mid: 'b1', tgl: '2025-11-05', jumlah: 90000, ts: 1 }] };
(async () => {
  const br = await H.chromium.launch(), errs = [];
  async function buka(seed) {
    const ctx = await H.konteks(br), p = await ctx.newPage(); p.on('pageerror', (e) => errs.push(e.message));
    await p.addInitScript(({ seed }) => { if (!sessionStorage.getItem('__st')) { sessionStorage.setItem('__st', JSON.stringify(seed)); sessionStorage.setItem('__uid', 'uHost'); } }, { seed });
    await p.goto(H.BASE + '?r=' + K); await H.tenang(p);
    await p.click('#nav [data-t="anggota"]'); await H.tenang(p);
    return { ctx, p };
  }
  const baris = async (p, id) => { await p.click('#list [data-s="' + id + '"]'); await H.tenang(p);
    const t = await p.evaluate(() => [...document.querySelectorAll('#list .det table tr')].slice(1).map((tr) => [...tr.cells].map((c) => c.innerText)));
    await p.click('#list [data-s="' + id + '"]'); await H.tenang(p); return t; };
  const rp = (s) => +s.split('\n')[0].replace(/\D/g, '');
  const periksa = async (x, nama, periode, data, id) => {
    const m = data.members.find((z) => z.id === id), t = await baris(x.p, id), mulai = t.map((r) => awal(r[0]));
    /* periode berjalan menurut jam mesin; harapan dihitung rumus yang sama dengan aplikasi */
    const skrg = await x.p.evaluate((mg) => { const d = new Date(); if (mg) d.setDate(d.getDate() - (d.getDay() + 6) % 7); const s = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'); return mg ? s + '-' + String(d.getDate()).padStart(2, '0') : s; }, periode === 'minggu');
    const h = IU.hitung({ base: 5000, naik: [], periode, tipeAnggota: 'individu' }, Object.assign({ aktif: true }, m), data.pays, [], skrg);
    H.cek(nama + ': urut lama ke baru', t.length > 1 && naik(mulai), JSON.stringify(mulai));
    H.cek(nama + ': periode, tagihan, terbayar, dan bayar di muka sama dengan rumus', JSON.stringify(t.map((r, i) => [mulai[i], rp(r[1]), rp(r[2]), /di muka/.test(r[3])])) ===
      JSON.stringify(h.rows.map((r) => [r.b, r.n, r.c, r.tg.some((d) => (periode === 'minggu' ? IU.strUTC(new Date(IU.tglUTC(d) - ((IU.tglUTC(d).getUTCDay() + 6) % 7) * 864e5)) : d.slice(0, 7)) < r.b)])), JSON.stringify(t));
    return { t, mulai };
  };
  let x = await buka(room('minggu', MINGGUAN.members, MINGGUAN.pays));
  const daftar = () => x.p.evaluate(() => [...document.querySelectorAll('#list .m b')].map((e) => e.textContent).join());
  const sebelumBuka = await daftar();
  const a = await periksa(x, '1 mingguan, bayar di muka', 'minggu', MINGGUAN, 'w1');
  H.cek('2 mingguan: paling atas awal mulai; melewati pergantian bulan dan tahun', a.mulai[0] === '2026-11-30' && a.mulai.some((s) => s.startsWith('2027-')) && a.mulai.some((s) => s.startsWith('2026-12')), JSON.stringify(a.mulai));
  const b = await periksa(x, '3 mingguan lama (mulai format bulan)', 'minggu', MINGGUAN, 'w2');
  H.cek('4 mingguan lama: baris pertama Senin minggu anggota dibuat', b.mulai[0] === '2026-11-16', b.mulai[0]);
  await periksa(x, '5 anggota nonaktif', 'minggu', MINGGUAN, 'w3');
  H.cek('6 urutan daftar anggota tidak berubah', (await daftar()) === sebelumBuka, sebelumBuka);
  await x.p.click('#nav [data-t="laporan"]'); await H.tenang(x.p);
  const lap = await x.p.evaluate(() => [...document.querySelectorAll('#view table.rekap td.per')].map((e) => e.innerText.split('\n')[0]));
  H.cek('7 tabel Laporan searah: lama ke baru', lap.length > 1 && naik(lap.map(awal)), JSON.stringify(lap));
  await x.ctx.close();
  /* pembayaran baru menambah periode: muncul di bawah, baris lama tetap */
  const tambah = MINGGUAN.pays.concat({ mid: 'w1', tgl: '2026-12-15', jumlah: 10000, ts: 9 });
  x = await buka(room('minggu', MINGGUAN.members, tambah));
  const c = await periksa(x, '8 setelah pembayaran tambahan', 'minggu', { members: MINGGUAN.members, pays: tambah }, 'w1');
  H.cek('9 periode baru ada di paling bawah', c.mulai.length === a.mulai.length + 2 && JSON.stringify(c.mulai.slice(0, a.mulai.length)) === JSON.stringify(a.mulai), JSON.stringify(c.mulai.slice(-3)));
  await x.ctx.close();
  x = await buka(room('bulan', BULANAN.members, BULANAN.pays));
  const d = await periksa(x, '10 bulanan', 'bulan', BULANAN, 'b1');
  H.cek('11 bulanan: Des 2025 tepat sebelum Jan 2026', d.mulai[0] === '2025-11' && d.mulai.indexOf('2026-01') === d.mulai.indexOf('2025-12') + 1, JSON.stringify(d.mulai.slice(0, 4)));
  await x.ctx.close();
  H.cek('Z tanpa error halaman', !errs.length, errs.join(' | '));
  await br.close();
  H.selesai();
})();
