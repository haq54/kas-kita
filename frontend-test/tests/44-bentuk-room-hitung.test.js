/* Roadmap A1: rumus iuran.js terhadap tiap bentuk room sintetis, dibandingkan dengan angka hitungan tangan.
 * Berjalan di Node tanpa peramban. Data: fixtures/bentuk-room.js. */
const { cek, selesai } = require('../helpers');
const IU = require('../../iuran.js');
const { HARI_INI, BENTUK, HARAPAN } = require('../fixtures/bentuk-room.js');

const senin = (s) => { const d = IU.tglUTC(s); d.setUTCDate(d.getUTCDate() - (d.getUTCDay() + 6) % 7); return IU.strUTC(d); };

Object.keys(BENTUK).forEach((nama) => {
  const isi = BENTUK[nama].isi, cfg = isi['cfg/main'];
  const koleksi = (c) => Object.keys(isi).filter((k) => k.split('/').length === 2 && k.split('/')[0] === c).map((k) => Object.assign({ id: k.split('/')[1] }, isi[k]));
  const M = koleksi('members'), P = koleksi('pay'), X = koleksi('exp');
  const skrg = cfg.periode === 'minggu' ? senin(HARI_INI) : HARI_INI.slice(0, 7);
  const asli = JSON.stringify(isi);
  Object.keys(HARAPAN[nama].anggota).forEach((mid) => {
    const r = IU.hitung(cfg, M.find((m) => m.id === mid), P, X, skrg);
    const dapat = [r.paid, r.tagih, r.kurang, r.dimuka];
    cek(nama + ' ' + mid + ': dibayar/ditagih/kurang/di muka', JSON.stringify(dapat) === JSON.stringify(HARAPAN[nama].anggota[mid]), JSON.stringify(dapat));
  });
  cek(nama + ': hitungan tidak mengubah data masukan', JSON.stringify(isi) === asli);
});
selesai();
