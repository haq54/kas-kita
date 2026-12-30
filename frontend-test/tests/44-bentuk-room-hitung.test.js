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

// Field opsional yang hilang atau null: nilai bawaan pembaca (dipakai tabel di docs/a1/aturan-struktur.md).
const kini = '2026-12';
const r = (cfg, m) => { const h = IU.hitung(cfg, Object.assign({ id: 'a' }, m), [], [], kini); return [h.tagih, h.kurang]; };
const sama = (nama, dapat, harap) => cek('bawaan: ' + nama, JSON.stringify(dapat) === JSON.stringify(harap), JSON.stringify(dapat));
sama('cfg kosong = 10000 per bulan, individu', r({}, { mulai: '2026-11' }), [20000, 20000]);
sama('aktif hilang atau null = aktif', [r({}, { mulai: '2026-12' }), r({}, { mulai: '2026-12', aktif: null })], [[10000, 10000], [10000, 10000]]);
sama('selesai null = ditagih sampai periode berjalan', r({}, { mulai: '2026-11', aktif: true, selesai: null }), [20000, 20000]);
sama('mulai hilang, null, atau string kosong = tidak ada tagihan', [r({}, {}), r({}, { mulai: null }), r({}, { mulai: '' })], [[0, 0], [0, 0], [0, 0]]);
sama('jumlah hilang, null, atau [] di room kelompok = 1 orang', [undefined, null, []].map((j) => r({ tipeAnggota: 'kelompok' }, { mulai: '2026-12', jumlah: j })), [[10000, 10000], [10000, 10000], [10000, 10000]]);
selesai();
