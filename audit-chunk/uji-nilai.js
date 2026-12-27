'use strict';
/* Uji penilaian dengan data buatan: hasil sesuai harus lulus semua, hasil menyimpang harus TIDAK atau ambigu. */
const V = require('./nilai');
const { G, deret } = V;
let salah = 0;
function uji(nama, hasil, harap) {   // harap: 'lulus' | 'TIDAK' | 'ambigu'
  const dapat = hasil.some(([, v]) => v === false) ? 'TIDAK' : hasil.every(([, v]) => v === true) ? 'lulus' : 'ambigu';
  if (dapat !== harap) salah++;
  console.log(`${dapat === harap ? 'OK  ' : 'SALAH'} ${nama}: ${dapat} (harap ${harap})`);
}
const data = (pasang, anggota = 100, tambah = {}) => Object.assign({ jml: { members: anggota, akun: pasang, tautMid: pasang, log: 1 }, tersambung: deret(0, pasang), setengah: 0, beda: 0, lebih: 0, audit: 1, hilang: V.belumAda(pasang, anggota === 99 ? [24] : []) }, tambah);
const bData = (n = 106) => ({ paths: deret(0, n).map((i) => G + '/members/x' + i), ok: true, dikirim: true });
const bIdent = (dari, jml, tambah) => Object.assign({ paths: deret(dari, jml).flatMap((i) => [G + '/akun/u_' + i, G + '/tautMid/m_' + i]), ok: true, dikirim: true }, tambah);
const tolak = { ok: false, code: 'permission-denied', pesan: '7 PERMISSION_DENIED: false', dikirim: true };
const bAudit = (tambah) => { const b = bData(); b.paths[b.paths.length - 1] = 'audit/idOtomatis'; return Object.assign(b, tambah); };
const gagal = { layar: V.LAYAR_GAGAL, kelas: 'err' };
const sukses = { layar: V.LAYAR_OK, kelas: 'ok' };
module.exports = { uji, data, bData, bIdent, tolak, gagal, sukses, akhir: () => { console.log(salah ? `${salah} kasus SALAH` : 'penilaian sesuai'); process.exitCode = salah ? 1 : 0; } };

const k = (b2, d = data(0), ui = gagal) => V.kontrol21({ rekam: [bData(), b2], data: d, ...ui });
uji('kontrol21 sesuai ekspektasi', k(bIdent(0, 21, tolak)), 'lulus');
uji('kontrol21 malah berhasil', V.kontrol21({ rekam: [bData(), bIdent(0, 21)], data: data(21), ...sukses }), 'TIDAK');
uji('kontrol21 gagal karena galat lain', k(bIdent(0, 21, { ...tolak, code: 'unavailable' })), 'ambigu');
uji('kontrol21 tambalan tidak berlaku (100 pasang)', k(bIdent(0, 100, tolak)), 'TIDAK');
uji('kontrol21 data tidak sesuai', k(bIdent(0, 21, tolak), data(21)), 'TIDAK');
const gs = { ok: false, code: 'unavailable', pesan: 'SIMULASI: batch tidak dikirim', dikirim: false };
for (const u of [10, 20]) {
  const r = () => [bData(), bIdent(0, u), bIdent(u, u), bIdent(2 * u, u, gs)];
  const s = (rekam, d = data(2 * u), ui = gagal) => V.sementara({ u, rekam, data: d, ...ui });
  uji(`sementara ${u} sesuai ekspektasi`, s(r()), 'lulus');
  uji(`sementara ${u} lanjut sesudah gagal`, s([...r(), bIdent(3 * u, u)]), 'TIDAK');
  uji(`sementara ${u} pesan layar lain`, s(r(), data(2 * u), sukses), 'TIDAK');
  uji(`sementara ${u} jumlah parsial salah`, s(r(), data(u)), 'TIDAK');
  uji(`sementara ${u} ada pasangan setengah`, s(r(), data(2 * u, 100, { setengah: 1 })), 'TIDAK');
  uji(`sementara ${u} batch 4 malah berhasil`, s([bData(), bIdent(0, u), bIdent(u, u), bIdent(2 * u, u)]), 'TIDAK');
}
{
  const file = { members: 99, adaM24: false, akun: 100, tautMid: 100 };
  const r = (b4) => [bData(105), bIdent(0, 10), bIdent(10, 10), bIdent(20, 10, b4)];
  const h = (rekam, o = {}) => V.anggotaHilang({ isiFile: file, pratinjau: '99 anggota Pulihkan', rekam, data: data(20, 99), ...gagal, ...o });
  uji('anggota hilang sesuai ekspektasi', h(r(tolak)), 'lulus');
  uji('anggota hilang: ditolak aplikasi (tidak ada batch)', h([]), 'TIDAK');
  uji('anggota hilang: ditolak di klien, tidak dikirim', h(r({ ...tolak, dikirim: false })), 'ambigu');
  uji('anggota hilang: galat bukan Rules', h(r({ ...tolak, code: 'invalid-argument' })), 'ambigu');
  uji('anggota hilang: file salah disiapkan', h(r(tolak), { isiFile: { ...file, members: 100, adaM24: true } }), 'TIDAK');
  uji('anggota hilang: batch malah berhasil', h(r({})), 'TIDAK');
}
for (const u of [10, 20]) {
  const n = 100 / u, r = [bData(), ...deret(0, n).map((i) => bIdent(i * u, u))];
  uji(`utuh ${u} sesuai`, V.utuh({ u, rekam: r, data: data(100), ...sukses }), 'lulus');
  uji(`utuh ${u} parsial`, V.utuh({ u, rekam: r.slice(0, 2), data: data(u), ...gagal }), 'TIDAK');
  uji(`utuh ${u} ada dokumen hilang`, V.utuh({ u, rekam: r, data: data(100, 100, { hilang: [G + '/members/m_5'] }), ...sukses }), 'TIDAK');
  uji(`ulang ${u} ditolak, data tetap parsial`, V.ulang({ u, rekam: [bAudit(tolak)], data: data(2 * u), ...gagal }), 'TIDAK');
  uji(`ulang ${u} melengkapi`, V.ulang({ u, rekam: [bAudit()], data: data(100, 100, { audit: 2 }), ...sukses }), 'lulus');
}
/* Dokumen dasar yang ikut hilang harus terdeteksi di setiap skenario parsial. */
{
  const skenario = [
    ['kontrol21', 0, [], (d) => k(bIdent(0, 21, tolak), d)],
    ['simulasi 10', 20, [], (d) => V.sementara({ u: 10, rekam: [bData(), bIdent(0, 10), bIdent(10, 10), bIdent(20, 10, gs)], data: d, ...gagal })],
    ['anggota hilang', 20, [24], (d) => V.anggotaHilang({ isiFile: { members: 99, adaM24: false, akun: 100, tautMid: 100 }, pratinjau: '99 anggota Pulihkan', rekam: [bData(105), bIdent(0, 10), bIdent(10, 10), bIdent(20, 10, tolak)], data: d, ...gagal })],
  ];
  for (const [nama, pasang, tanpa, nilai] of skenario) {
    const anggota = 100 - tanpa.length;
    uji(`${nama}: keadaan benar`, nilai(data(pasang, anggota)), 'lulus');
    for (const p of [...V.DASAR, G + '/members/m_5']) uji(`${nama}: hilang ${p.slice(G.length) || ' dokumen room'}`, nilai(data(pasang, anggota, { hilang: [...V.belumAda(pasang, tanpa), p] })), 'TIDAK');
    uji(`${nama}: audit tidak ada`, nilai(data(pasang, anggota, { audit: 0 })), 'TIDAK');
  }
}
/* Dokumen audit: hanya assertion audit yang dinilai, dengan nilai diharapkan vs aktual. */
{
  const ambil = (hasil) => { const c = hasil.filter(([l]) => l.startsWith('dokumen audit')); return c.length === 1 ? c : [['assertion audit tidak tepat satu', false]]; };
  const kasus = (nama, harapNilai, aktual, hasil, harap) => uji(`AUDIT ${nama}: diharapkan=${harapNilai} aktual=${aktual}`, ambil(hasil), harap);
  for (const u of [10, 20]) {
    const n = 100 / u, r = [bData(), ...deret(0, n).map((i) => bIdent(i * u, u))];
    for (const [jml, harap] of [[0, 'TIDAK'], [1, 'lulus'], [2, 'TIDAK']]) {
      kasus(`pertama utuh ${u}`, 1, jml, V.utuh({ u, rekam: r, data: data(100, 100, { audit: jml }), ...sukses }), harap);
      kasus(`pertama parsial ${u}`, 1, jml, V.sementara({ u, rekam: [bData(), bIdent(0, u), bIdent(u, u), bIdent(2 * u, u, gs)], data: data(2 * u, 100, { audit: jml }), ...gagal }), harap);
    }
    const ulang = (rekam, ui, jml) => V.ulang({ u, rekam, data: data(2 * u, 100, { audit: jml }), ...ui });
    for (const [jml, harap] of [[1, 'TIDAK'], [2, 'lulus']]) kasus(`ulang BERHASIL ${u}`, 2, jml, ulang([bAudit()], sukses, jml), harap);
    for (const [nama, rekam, mau] of [['ditolak Rules di batch audit', [bAudit(tolak)], 1], ['batch audit tidak dikirim', [bAudit(gs)], 1], ['gagal sesudah batch audit tersimpan', [bAudit(), bIdent(2 * u, u, tolak)], 2]]) {
      for (const jml of [0, 1, 2, 3]) kasus(`ulang GAGAL ${u}, ${nama}`, mau, jml, ulang(rekam, gagal, jml), jml === mau ? 'lulus' : 'TIDAK');
    }
    for (const [nama, rekam, ui] of [['galat tak pasti (unavailable, sudah dikirim)', [bAudit({ ...tolak, code: 'unavailable' })], gagal], ['tidak ada rekaman batch', [], gagal], ['batch audit tanpa hasil', [bAudit({ ok: undefined })], gagal], ['layar berhasil, batch audit ditolak', [bAudit(tolak)], sukses]]) {
      for (const jml of [1, 2]) kasus(`ulang ${u}, ${nama}`, 'belum pasti', jml, ulang(rekam, ui, jml), 'ambigu');
    }
  }
}
/*LANJUT*/
require('./uji-bersama')().then(module.exports.akhir);
