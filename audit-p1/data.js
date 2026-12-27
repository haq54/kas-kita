'use strict';
/* Data sintetis bersama. */
const DEV = 'bjA3cKodmmfTmgh7tjWPdQoLmKb2';
const K = 'K1ROOMAA';
/** Isi satu room dengan n anggota tertaut: { path: data }. */
function room(n) {
  const g = 'groups/' + K, isi = {};
  isi[g] = { nama: 'Room Uji', dibuat: 1 };
  isi[g + '/akses/pembuat'] = { uid: 'uHost' };
  isi[g + '/akses/roles'] = { uHost: 'host', label: { uHost: 'Host' } };
  isi[g + '/cfg/main'] = { base: 10000, naik: [] };
  isi[g + '/log/l_0'] = { ts: 1, aksi: 'x', ket: 'y', uid: 'uHost' };
  for (let i = 0; i < n; i++) {
    isi[g + '/members/m_' + i] = { nama: 'Anggota ' + i, nim: String(1000 + i), mulai: '2026-01', aktif: true, ts: 1 };
    isi[g + '/akun/u_' + i] = { uid: 'u_' + i, status: 'terverifikasi', nim: String(1000 + i), namaAkun: 'Akun ' + i, email: 'u_' + i + '@mail.test', ts: 1, mid: 'm_' + i, oleh: 'uHost' };
    isi[g + '/tautMid/m_' + i] = { uid: 'u_' + i, ts: 1, oleh: 'uHost' };
  }
  return isi;
}
module.exports = { DEV, K, room };
