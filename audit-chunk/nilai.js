'use strict';
/* Penilaian hasil, fungsi murni. Tiap fungsi mengembalikan [label, true | false | null]; null = ambigu (BELUM TERVERIFIKASI). */
const N = 100;
const G = 'groups/K1ROOMAA';
const LAYAR_GAGAL = 'Gagal memulihkan. Pastikan aturan Firestore versi terbaru sudah dipublikasikan.';
const LAYAR_OK = 'Room K1ROOMAA dipulihkan (306 dokumen).';   // 106 dokumen data + 100 pasang x 2
const identitas = (rekam) => rekam.filter((r) => r.paths.some((x) => x.includes('/tautMid/')));
const deret = (dari, jml) => Array.from({ length: jml }, (_, i) => dari + i);
const pasangan = (daftar) => daftar.flatMap((i) => [G + '/akun/u_' + i, G + '/tautMid/m_' + i]).sort().join();
const isiBatch = (r, dari, jml) => !!r && [...r.paths].sort().join() === pasangan(deret(dari, jml));
const batchData = (r, jml) => !!r && r.ok === true && r.paths.length === jml && !r.paths.some((x) => /\/(akun|tautMid)\//.test(x));
/* Penolakan yang diharapkan dari Rules: diterima = TIDAK; galat lain atau tanpa hasil = ambigu. */
function ditolakRules(r) {
  if (!r) return null;
  if (r.ok === true) return false;
  if (r.ok !== false) return null;
  return r.code === 'permission-denied' && r.dikirim === true && String(r.pesan).includes('PERMISSION_DENIED') ? true : null;
}
/* Dokumen dasar yang ditulis batch data; harus ada di setiap keadaan sesudah batch itu berhasil. */
const DASAR = [G, G + '/akses/pembuat', G + '/akses/roles', G + '/cfg/main', G + '/log/l_0'];
/* Dokumen sumber yang memang belum boleh ada: pasangan >= pasang, plus anggota yang sengaja dibuang dari file. */
const belumAda = (pasang, tanpaAnggota = []) => [
  ...deret(pasang, N - pasang).flatMap((i) => [G + '/akun/u_' + i, G + '/tautMid/m_' + i]),
  ...tanpaAnggota.map((i) => G + '/members/m_' + i),
];
function dataParsial(d, pasang, tanpaAnggota = []) {
  const anggota = N - tanpaAnggota.length;
  return [
    ...DASAR.map((p) => [`dokumen dasar ada: ${p.slice(G.length + 1) || 'dokumen room'}`, !d.hilang.includes(p)]),
    ['dokumen sumber yang hilang tepat yang belum boleh ada', [...d.hilang].sort().join() === belumAda(pasang, tanpaAnggota).sort().join()],
    [`members = ${anggota}`, d.jml.members === anggota],
    [`akun = ${pasang}`, d.jml.akun === pasang],
    [`tautMid = ${pasang}`, d.jml.tautMid === pasang],
    ['log = 1', d.jml.log === 1],
    [`tersambung tepat pasangan 0..${pasang - 1}`, d.tersambung.join() === deret(0, pasang).join()],
    ['tidak ada pasangan setengah', d.setengah === 0],
    ['isi dokumen sama dengan sumber', d.beda === 0],
    ['tidak ada dokumen di luar sumber pada cakupan yang dibaca', d.lebih === 0],
  ];
}
/* pulihRoom() membuat dokumen audit BARU (ID otomatis) tiap dipanggil, di batch data. Bukan bagian dari file sumber. */
const satuAudit = (d) => ['dokumen audit pemulihan pertama = 1', d.audit === 1];
/* Sesudah pulih ulang: 1 (dari pemulihan pertama) + 1 hanya bila batch audit pulih ulang tersimpan.
 * Berhasil = harus 2. Gagal: ditentukan dari nasib batch yang memuat audit; bila tidak pasti = null. */
function auditUlang(rekam, kelas, d) {
  const b = rekam.filter((r) => r.paths.some((x) => x.startsWith('audit/')));
  const r = b.length === 1 ? b[0] : null;
  let harap = null;
  if (kelas === 'ok') harap = 2;
  else if (kelas === 'err' && r && r.ok === true) harap = 2;                                   // audit tersimpan, gagal di batch sesudahnya
  else if (kelas === 'err' && r && r.ok === false && (r.code === 'permission-denied' || r.dikirim === false)) harap = 1;   // batch ditolak utuh
  if (harap === null) return ['dokumen audit sesudah pulih ulang: nasib batch audit tidak pasti', null];
  if (kelas === 'ok' && !(r && r.ok === true)) return ['dokumen audit sesudah pulih ulang: layar berhasil tetapi batch audit tidak terbukti', null];
  return [`dokumen audit sesudah pulih ulang = ${harap} (pemulihan ulang ${kelas === 'ok' ? 'berhasil' : 'gagal'})`, d.audit === harap];
}

/* Tahap 2: kontrol 21 pasang harus ditolak Rules pada batch identitas pertama. */
function kontrol21({ rekam, layar, kelas, data }) {
  return [
    ['tepat 2 batch dicoba', rekam.length === 2],
    ['batch data (106 dokumen) berhasil', batchData(rekam[0], 106)],
    ['batch ke-2 berisi tepat pasangan 0..20', isiBatch(rekam[1], 0, 21)],
    ['batch 21 pasang DITOLAK Rules (permission-denied)', ditolakRules(rekam[1])],
    ['layar menampilkan pesan gagal', kelas === 'err' && layar === LAYAR_GAGAL],
    ...dataParsial(data, 0),
    satuAudit(data),
  ];
}
/* Tahap 3: SIMULASI DI KLIEN. batch.commit() ke-3 ditolak oleh tes dan tidak pernah dikirim.
 * Ini BUKAN uji gangguan jaringan atau galat sementara Firestore sungguhan. */
function sementara({ u, rekam, layar, kelas, data }) {
  return [
    ['tepat 4 batch dicoba (tidak ada batch sesudah yang gagal)', rekam.length === 4],
    ['tepat 3 batch berhasil', rekam.filter((r) => r.ok === true).length === 3],
    ['tepat 1 batch gagal', rekam.filter((r) => r.ok === false).length === 1],
    ['batch 1 = data (106 dokumen), berhasil', batchData(rekam[0], 106)],
    [`batch 2 = pasangan 0..${u - 1}, berhasil`, isiBatch(rekam[1], 0, u) && rekam[1].ok === true],
    [`batch 3 = pasangan ${u}..${2 * u - 1}, berhasil`, isiBatch(rekam[2], u, u) && rekam[2].ok === true],
    [`batch 4 = pasangan ${2 * u}..${3 * u - 1}, gagal`, isiBatch(rekam[3], 2 * u, u) && rekam[3].ok === false],
    ['kegagalan adalah SIMULASI klien: batch.commit() ditolak tes, tidak dikirim', !!rekam[3] && rekam[3].code === 'unavailable' && rekam[3].dikirim === false && String(rekam[3].pesan).includes('SIMULASI')],
    ['layar menampilkan pesan gagal', kelas === 'err' && layar === LAYAR_GAGAL],
    ...dataParsial(data, 2 * u),
    satuAudit(data),
  ];
}
/* Tahap 4: m_24 tidak ada di file. Batch identitas ke-3 (pasangan 20..29) harus sampai ke server dan ditolak Rules.
 * Pembuktian bahwa anggota hilang itulah sebabnya ada di probe.js (pembanding dengan/tanpa m_24). */
function anggotaHilang({ isiFile, pratinjau, rekam, layar, kelas, data }) {
  return [
    ['persiapan: file berisi 99 anggota, tanpa m_24, 100 akun, 100 tautMid', isiFile.members === 99 && isiFile.adaM24 === false && isiFile.akun === 100 && isiFile.tautMid === 100],
    ['aplikasi menerima file (pratinjau 99 anggota, tombol Pulihkan tampil)', String(pratinjau).includes('99 anggota') && String(pratinjau).includes('Pulihkan')],
    ['tepat 4 batch dicoba', rekam.length === 4],
    ['batch 1 = data (105 dokumen), berhasil', batchData(rekam[0], 105)],
    ['batch 2 = pasangan 0..9, berhasil', isiBatch(rekam[1], 0, 10) && rekam[1].ok === true],
    ['batch 3 = pasangan 10..19, berhasil', isiBatch(rekam[2], 10, 10) && rekam[2].ok === true],
    ['batch 4 berisi pasangan 20..29 (termasuk m_24)', isiBatch(rekam[3], 20, 10)],
    ['penolakan datang dari server Rules (dikirim, permission-denied, PERMISSION_DENIED)', ditolakRules(rekam[3])],
    ['layar menampilkan pesan gagal', kelas === 'err' && layar === LAYAR_GAGAL],
    ...dataParsial(data, 20, [24]),
    satuAudit(data),
  ];
}
const lengkap = (d) => dataParsial(d, N);   // tidak boleh ada satu pun dokumen sumber yang hilang
/* Pemulihan utuh 100 pasang. */
function utuh({ u, rekam, layar, kelas, data }) {
  const n = Math.ceil(N / u);
  return [
    [`jumlah batch = 1 data + ${n} identitas`, rekam.length === n + 1],
    ['batch data (106 dokumen) berhasil', batchData(rekam[0], 106)],
    [`tiap batch identitas berisi pasangan berurutan (maks ${u}) dan berhasil`, rekam.length === n + 1 && deret(0, n).every((i) => isiBatch(rekam[i + 1], i * u, Math.min(u, N - i * u)) && rekam[i + 1].ok === true)],
    ['layar menampilkan berhasil, 306 dokumen', kelas === 'ok' && layar === LAYAR_OK],
    ...lengkap(data),
    satuAudit(data),
  ];
}
/* Pulih ulang file yang sama sesudah parsial. Ekspektasi asli: melengkapi data. Terpisah: data tidak boleh rusak. */
function ulang({ u, rekam, layar, kelas, data }) {
  return [
    ['pulih ulang: layar menampilkan berhasil', kelas === 'ok' && /^Room K1ROOMAA dipulihkan /.test(layar)],
    ['pulih ulang melengkapi data (100 pasang tersambung)', lengkap(data).every(([, v]) => v === true)],
    ['pulih ulang tidak merusak data parsial', data.beda === 0 && data.lebih === 0 && data.setengah === 0 && data.tersambung.length >= 2 * u && data.hilang.every((p) => /\/(akun|tautMid)\//.test(p))],
    auditUlang(rekam, kelas, data),
  ];
}
module.exports = { DASAR, belumAda, utuh, ulang, lengkap, anggotaHilang, sementara, N, G, LAYAR_GAGAL, LAYAR_OK, identitas, deret, isiBatch, batchData, ditolakRules, dataParsial, kontrol21 };
