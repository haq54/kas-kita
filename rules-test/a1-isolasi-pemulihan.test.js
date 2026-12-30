'use strict';
/**
 * Roadmap A1: isolasi antar-room, bentuk data lama, dan kemampuan menulis ulang data, di bawah firestore.rules SAAT INI.
 * Data sintetis. Berkas terpisah memakai projectId sendiri (demo-kaskita-a1) karena node --test menjalankan berkas secara
 * paralel dan clearFirestore() bersifat per project.
 * Hasil run terakhir di Firebase Emulator dicatat di docs/a1/checkpoint.md. Berlaku untuk operasi yang diuji dan
 * firestore.rules pada commit yang diuji.
 * Bila kelak ada yang gagal, periksa dulu apakah harapan atau Rules yang keliru; jangan mengubah harapan hanya agar lulus.
 */
const { initializeTestEnvironment, assertSucceeds, assertFails } = require('@firebase/rules-unit-testing');
const { readFileSync } = require('node:fs');
const { test, before, after, beforeEach } = require('node:test');

const DEV = 'bjA3cKodmmfTmgh7tjWPdQoLmKb2';
const A = 'K1ROOMAA', B = 'K2ROOMBB';
const R = (k, s) => `groups/${k}` + (s ? '/' + s : '');
let env;

before(async () => {
  env = await initializeTestEnvironment({ projectId: 'demo-kaskita-a1', firestore: { rules: readFileSync(__dirname + '/../firestore.rules', 'utf8') } });
});
after(async () => { await env.cleanup(); });

const em = (u) => u + '@mail.test';
const ctx = (u) => env.authenticatedContext(u, { email: em(u), email_verified: true }).firestore();
const seed = (fn) => env.withSecurityRulesDisabled(async (c) => { await fn(c.firestore()); });
const FOTO = { data: 'x'.repeat(200), ts: 1 };
const akun = (u, mid) => ({ uid: u, status: 'terverifikasi', nim: '1', namaAkun: 'N', email: em(u), ts: 1, mid, oleh: 'x' });
const member = () => ({ nama: 'Anggota', nim: '1', mulai: '2026-01', aktif: true, ts: 1 });

/** Isi satu room. p = awalan UID supaya tiap room punya orang berbeda. */
async function isiRoom(db, k, p) {
  await db.doc(R(k)).set({ nama: 'Room ' + p, dibuat: 1 });
  await db.doc(R(k, 'akses/pembuat')).set({ uid: p + 'Host' });
  await db.doc(R(k, 'akses/roles')).set({ [p + 'Host']: 'host', [p + 'Ben']: 'bendahara', label: {} });
  for (const [mid, u] of [['mHost', p + 'Host'], ['mBen', p + 'Ben'], ['m1', p + 'Ang']]) {
    await db.doc(R(k, 'members/' + mid)).set(member());
    await db.doc(R(k, 'akun/' + u)).set(akun(u, mid));
    await db.doc(R(k, 'tautMid/' + mid)).set({ uid: u, ts: 1, oleh: p + 'Host' });
  }
  await db.doc(R(k, 'members/m2')).set(member());
  await db.doc(R(k, 'akun/' + p + 'Tunggu')).set({ uid: p + 'Tunggu', status: 'menunggu', nim: '1', namaAkun: 'N', email: em(p + 'Tunggu'), ts: 1 });
  await db.doc(R(k, 'cfg/main')).set({ base: 10000, naik: [] });
  await db.doc(R(k, 'cfg/bayar')).set({ dompet: 'Bank', nomor: '123456', ts: 1 });
  await db.doc(R(k, 'cfg/fitur')).set({ kas: true, iuran: true, ts: 1 });
  await db.doc(R(k, 'pay/p1')).set({ mid: 'm1', tgl: '2026-12-01', jumlah: 1000, ts: 1 });
  await db.doc(R(k, 'exp/x1')).set({ tgl: '2026-12-01', ket: 'x', jumlah: 1000, kind: 'keluar', ts: 1 });
  await db.doc(R(k, 'iur/i1')).set({ nama: 'Iuran', per: 1000, ts: 1 });
  await db.doc(R(k, 'ipay/q1')).set({ iid: 'i1', mid: 'm1', tgl: '2026-12-01', jumlah: 1000, ts: 1 });
  await db.doc(R(k, 'iexp/y1')).set({ iid: 'i1', tgl: '2026-12-01', ket: 'x', jumlah: 500, ts: 1 });
  await db.doc(R(k, 'log/l1')).set({ ts: 1, aksi: 'x', ket: 'y', uid: p + 'Host' });
  await db.doc(R(k, 'logPelaku/l1')).set({ uid: p + 'Host', peran: 'host', srv: 1 });
  await db.doc(R(k, 'klaim/m1')).set({ mid: 'm1', uid: p + 'Ang', jumlah: 1000, tgl: '2026-12-01', ts: 1, status: 'pending', aid: 'a-m1-k0001' });
  await db.doc(R(k, 'klaim/m1/bukti/foto')).set(FOTO);
  await db.doc(R(k, 'klaimArsip/a-m1-lama01')).set({ mid: 'm1', jumlah: 1000, tgl: '2026-10-01', ts: 1, status: 'ditolak', putus: 1, foto: true, uid: p + 'Ang', oleh: p + 'Host' });
  await db.doc(R(k, 'klaimArsip/a-m1-lama01/bukti/foto')).set(FOTO);
}

beforeEach(async () => {
  await env.clearFirestore();
  await seed(async (db) => { await isiRoom(db, A, 'a'); await isiRoom(db, B, 'b'); });
});

// ---------------------------------------------------------------- 1. Isolasi baca antar-room
const PELAKU_A = ['aHost', 'aBen', 'aAng', 'aTunggu', 'aLuar'];
const BACA_DOK = ['akses/roles', 'akses/pembuat', 'members/m1', 'akun/bAng', 'tautMid/m1', 'cfg/main', 'cfg/bayar', 'cfg/fitur', 'pay/p1', 'exp/x1', 'iur/i1', 'ipay/q1',
  'iexp/y1', 'log/l1', 'logPelaku/l1', 'klaim/m1', 'klaim/m1/bukti/foto', 'klaimArsip/a-m1-lama01', 'klaimArsip/a-m1-lama01/bukti/foto'];
const BACA_KOL = ['members', 'akun', 'tautMid', 'cfg', 'pay', 'exp', 'iur', 'ipay', 'iexp', 'log', 'logPelaku', 'klaim', 'klaimArsip'];

for (const uid of PELAKU_A) {
  test(`isolasi baca: ${uid} (room A) tidak bisa membaca data room B`, async () => {
    const db = ctx(uid);
    for (const d of BACA_DOK) await assertFails(db.doc(R(B, d)).get());
    for (const c of BACA_KOL) await assertFails(db.collection(R(B, c)).get());
  });
}
test('kontrol: Host room B membaca semua yang diuji di atas', async () => {
  const db = ctx('bHost');
  for (const d of BACA_DOK) await assertSucceeds(db.doc(R(B, d)).get());
  for (const c of BACA_KOL) await assertSucceeds(db.collection(R(B, c)).get());
});
test('disengaja: pengguna login mana pun membaca dokumen room (nama, dibuat) tetapi tidak bisa mendaftar semua room', async () => {
  await assertSucceeds(ctx('aLuar').doc(R(B)).get());
  await assertFails(ctx('aHost').collection('groups').get());
});

// ---------------------------------------------------------------- 2. Isolasi tulis antar-room (tiap operasi punya kontrol positif)
const uang = { jumlah: 1000, tgl: '2026-12-02', ts: 2 };
const TULIS = [
  ['ubah nama room', (db) => db.doc(R(B)).set({ nama: 'Diganti', dibuat: 1 })],
  ['ubah akses/roles', (db) => db.doc(R(B, 'akses/roles')).update({ label: { bHost: 'x' } })],
  ['buat anggota', (db) => db.doc(R(B, 'members/mBaru')).set(member())],
  ['ubah anggota', (db) => db.doc(R(B, 'members/m2')).set(member())],
  ['hapus anggota', (db) => db.doc(R(B, 'members/m2')).delete()],
  ['cfg/main', (db) => db.doc(R(B, 'cfg/main')).set({ base: 20000, naik: [] })],
  ['cfg/bayar', (db) => db.doc(R(B, 'cfg/bayar')).set({ dompet: 'Lain', nomor: '999999', ts: 2 })],
  ['cfg/fitur', (db) => db.doc(R(B, 'cfg/fitur')).set({ kas: true, iuran: false, ts: 2 })],
  ['buat pay', (db) => db.doc(R(B, 'pay/p2')).set({ mid: 'm1', ...uang })],
  ['hapus pay', (db) => db.doc(R(B, 'pay/p1')).delete()],
  ['buat exp', (db) => db.doc(R(B, 'exp/x2')).set({ ket: 'x', kind: 'keluar', ...uang })],
  ['hapus exp', (db) => db.doc(R(B, 'exp/x1')).delete()],
  ['buat iur', (db) => db.doc(R(B, 'iur/i2')).set({ nama: 'Baru', per: 1000, ts: 2 })],
  ['buat ipay', (db) => db.doc(R(B, 'ipay/q2')).set({ iid: 'i1', mid: 'm1', ...uang })],
  ['buat iexp', (db) => db.doc(R(B, 'iexp/y2')).set({ iid: 'i1', ket: 'x', ...uang })],
  ['buat log', (db, u) => db.doc(R(B, 'log/l2')).set({ ts: 2, aksi: 'x', ket: 'y', uid: u })]
];
for (const [nama, op] of TULIS) {
  test('isolasi tulis: ' + nama + ' di room B ditolak untuk pelaku room A, berhasil untuk Host B', async () => {
    for (const uid of PELAKU_A) await assertFails(op(ctx(uid), uid));
    await assertSucceeds(op(ctx('bHost'), 'bHost'));
  });
}
test('isolasi tulis: akun, tautMid, klaim, arsip, dan atribusi room B tidak bisa diubah atau dihapus dari room A', async () => {
  for (const uid of PELAKU_A) {
    const db = ctx(uid);
    await assertFails(db.doc(R(B, 'akun/bTunggu')).delete());
    await assertFails(db.doc(R(B, 'akun/bAng')).update({ status: 'perlu-ulang' }));
    await assertFails(db.doc(R(B, 'tautMid/m1')).delete());
    await assertFails(db.doc(R(B, 'klaim/m1')).delete());
    await assertFails(db.doc(R(B, 'klaim/m1/bukti/foto')).delete());
    await assertFails(db.doc(R(B, 'klaimArsip/a-m1-lama01')).delete());
    await assertFails(db.doc(R(B, 'klaimArsip/a-m1-lama01/bukti/foto')).delete());
    await assertFails(db.doc(R(B, 'logPelaku/l1')).delete());
  }
});

test('isolasi tulis: anggota room A tidak bisa mengirim klaim di room B; anggota B bisa', async () => {
  await seed(async (db) => { await db.doc(R(B, 'klaim/m1/bukti/foto')).delete(); await db.doc(R(B, 'klaim/m1')).delete(); });
  const kirim = (u) => {
    const db = ctx(u), b = db.batch();
    b.set(db.doc(R(B, 'klaim/m1')), { mid: 'm1', uid: u, jumlah: 1000, tgl: '2026-12-02', ts: 2, status: 'pending', aid: 'a-m1-k0002' });
    b.set(db.doc(R(B, 'klaim/m1/bukti/foto')), FOTO);
    return b.commit();
  };
  await assertFails(kirim('aAng'));
  await assertSucceeds(kirim('bAng'));
});

// Penolakan hanya membuktikan isolasi bila operasi yang SAMA berhasil untuk pihak yang berhak. Di tes di atas, sebagian operasi
// identitas ditolak untuk siapa pun (klaim tanpa arsip, tautMid tanpa cabut akun), jadi di sini dipakai bentuk yang sah.
const putusB = (u) => {
  const db = ctx(u), b = db.batch();
  b.set(db.doc(R(B, 'klaimArsip/a-m1-k0001')), { mid: 'm1', uid: 'bAng', jumlah: 1000, tgl: '2026-12-01', ts: 1, status: 'ditolak', putus: 2, foto: false, oleh: u });
  b.delete(db.doc(R(B, 'klaim/m1/bukti/foto')));
  b.delete(db.doc(R(B, 'klaim/m1')));
  return b.commit();
};
const cabutB = (u) => {
  const db = ctx(u), b = db.batch();
  b.set(db.doc(R(B, 'akun/bAng')), { uid: 'bAng', status: 'perlu-ulang', nim: '1', namaAkun: 'N', email: em('bAng'), ts: 1, oleh: u, tsPutus: 2 });
  b.delete(db.doc(R(B, 'tautMid/m1')));
  return b.commit();
};
const IDENTITAS = [
  ['putuskan klaim', putusB],
  ['cabut tautan akun', cabutB],
  ['hapus akun yang menunggu', (u) => ctx(u).doc(R(B, 'akun/bTunggu')).delete()],
  ['hapus foto arsip lama', (u) => ctx(u).doc(R(B, 'klaimArsip/a-m1-lama01/bukti/foto')).delete()],
  ['hapus arsip', (u) => ctx(u).doc(R(B, 'klaimArsip/a-m1-lama01')).delete()]
];
for (const [nama, op] of IDENTITAS) {
  test('isolasi identitas: ' + nama + ' di room B ditolak untuk pelaku room A, berhasil untuk Host B', async () => {
    for (const uid of PELAKU_A) await assertFails(op(uid));
    await assertSucceeds(op('bHost'));
  });
}
test('isolasi identitas: atribusi room B tidak bisa dihapus pelaku room A; hanya Dev', async () => {
  for (const uid of PELAKU_A) await assertFails(ctx(uid).doc(R(B, 'logPelaku/l1')).delete());
  await assertSucceeds(ctx(DEV).doc(R(B, 'logPelaku/l1')).delete());
});
const LAIN = [
  ['menambah pengurus', (u) => ctx(u).doc(R(B, 'akses/roles')).update({ [u === 'bHost' ? 'bBaru' : u]: 'bendahara' })],
  ['ubah pay', (u) => ctx(u).doc(R(B, 'pay/p1')).update({ jumlah: 2000 })],
  ['ubah exp', (u) => ctx(u).doc(R(B, 'exp/x1')).update({ jumlah: 2000 })],
  ['hapus ipay', (u) => ctx(u).doc(R(B, 'ipay/q1')).delete()],
  ['hapus iexp', (u) => ctx(u).doc(R(B, 'iexp/y1')).delete()],
  ['hapus iur', (u) => ctx(u).doc(R(B, 'iur/i1')).delete()],
  ['hapus cfg/bayar', (u) => ctx(u).doc(R(B, 'cfg/bayar')).delete()]
];
for (const [nama, op] of LAIN) {
  test('isolasi tulis: ' + nama + ' di room B ditolak untuk pelaku room A, berhasil untuk Host B', async () => {
    for (const uid of PELAKU_A) await assertFails(op(uid));
    await assertSucceeds(op('bHost'));
  });
}
test('tanpa login: tidak bisa membaca atau menulis data room mana pun', async () => {
  const db = env.unauthenticatedContext().firestore();
  for (const k of [A, B]) {
    await assertFails(db.doc(R(k)).get());
    for (const d of BACA_DOK) await assertFails(db.doc(R(k, d)).get());
    for (const c of BACA_KOL) await assertFails(db.collection(R(k, c)).get());
    await assertFails(db.doc(R(k, 'pay/pAnon')).set({ mid: 'm1', jumlah: 1000, tgl: '2026-12-02', ts: 2 }));
    await assertFails(db.doc(R(k, 'pay/p1')).delete());
  }
});

// ---------------------------------------------------------------- 3. Bentuk data lama
test('lama: kode 6 karakter, tanpa akses/pembuat, log tanpa uid: tetap terbaca dan bisa dicatat', async () => {
  await seed(async (db) => {
    await isiRoom(db, 'KELAS1', 'k');
    await db.doc(R('KELAS1', 'akses/pembuat')).delete();
    await db.doc(R('KELAS1', 'log/l1')).set({ ts: 1, aksi: 'x', ket: 'y' });
  });
  const db = ctx('kHost');
  await assertSucceeds(db.collection(R('KELAS1', 'members')).get());
  await assertSucceeds(db.collection(R('KELAS1', 'log')).get());
  await assertSucceeds(db.doc(R('KELAS1', 'pay/p2')).set({ mid: 'm1', ...uang }));
  await assertSucceeds(db.doc(R('KELAS1', 'cfg/main')).set({ base: 20000, naik: [] }));
});
test('lama: anggota tanpa nim dan tanpa aktif bisa diubah pengurus', async () => {
  await seed(async (db) => { await db.doc(R(A, 'members/mLama')).set({ nama: 'Lama', mulai: '2026-01' }); });
  await assertSucceeds(ctx('aHost').doc(R(A, 'members/mLama')).update({ nama: 'Lama Diganti' }));
});
/** Batch keputusan "ditolak" tanpa foto, seperti aplikasi. */
const putuskan = (aid) => {
  const db = ctx('aHost'), b = db.batch();
  b.set(db.doc(R(A, 'klaimArsip/' + aid)), { mid: 'm1', uid: 'aAng', jumlah: 1000, tgl: '2026-12-01', ts: 1, status: 'ditolak', putus: 2, foto: false, oleh: 'aHost' });
  b.delete(db.doc(R(A, 'klaim/m1/bukti/foto')));
  b.delete(db.doc(R(A, 'klaim/m1')));
  return b.commit();
};
test('kontrol: klaim ber-aid bisa diputuskan Host', async () => { await assertSucceeds(putuskan('a-m1-k0001')); });
test('lama: klaim tanpa aid tidak bisa diputuskan Host; Dev bisa menghapusnya', async () => {
  await seed(async (db) => { await db.doc(R(A, 'klaim/m1')).set({ mid: 'm1', uid: 'aAng', jumlah: 1000, tgl: '2026-12-01', ts: 1, status: 'pending' }); });
  await assertFails(putuskan('a-m1-baru01'));
  await assertSucceeds(ctx(DEV).doc(R(A, 'klaim/m1')).delete());
});
test('aturan struktur: field yang belum ada di daftar Rules membuat dokumen ditolak saat diubah pengurus', async () => {
  await seed(async (db) => {
    await db.doc(R(A, 'members/m2')).set({ ...member(), fieldBaru: 1 });
    await db.doc(R(A, 'cfg/main')).set({ base: 10000, naik: [], fieldBaru: 1 });
  });
  const db = ctx('aHost');
  await assertFails(db.doc(R(A, 'members/m2')).update({ nama: 'Ganti' }));
  await assertFails(db.doc(R(A, 'cfg/main')).update({ base: 20000 }));
});

// Nilai hilang, null, atau bertipe salah. Dasar tabel di docs/a1/aturan-struktur.md.
test('nilai tidak sah: field wajib hilang, null, atau salah tipe ditolak untuk pengurus', async () => {
  const db = ctx('aHost'), pay = { mid: 'm1', ...uang };
  await assertSucceeds(db.doc(R(A, 'pay/pSah')).set(pay));
  await assertSucceeds(db.doc(R(A, 'members/mSah')).set({ nama: 'Sah' }));
  for (const [path, d] of [
    ['pay/q', { ...pay, jumlah: '1000' }], ['pay/q', { ...pay, jumlah: null }], ['pay/q', { ...pay, jumlah: 0 }],
    ['pay/q', { mid: 'm1', jumlah: 1000, ts: 2 }], ['pay/q', { ...pay, tgl: '2 Des' }],
    ['members/q', { nim: '1' }], ['members/q', { nama: null }], ['members/q', { nama: 'x', nim: null }],
    ['members/q', { nama: 'x', jumlah: null }], ['members/q', { nama: 'x', asing: 1 }],
    ['cfg/main', { naik: [] }], ['cfg/main', { base: '10000', naik: [] }], ['cfg/main', { base: 10000, naik: [], periode: null }]
  ]) await assertFails(db.doc(R(A, path)).set(d));
});
test('dicatat apa adanya: Rules tidak memeriksa tipe mulai, aktif, selesai; Dev melewati pemeriksaan bentuk', async () => {
  await assertSucceeds(ctx('aHost').doc(R(A, 'members/mAneh')).set({ nama: 'x', mulai: 5, aktif: 'ya', selesai: null }));
  await assertSucceeds(ctx(DEV).doc(R(A, 'pay/pDev')).set({ jumlah: 'x' }));
});
// Pemulihan tidak membuka akses: sisa peran dari room yang terhapus tidak berlaku, dan pelaku room lain tetap ditolak.
test('pulih: room terhapus yang masih menyisakan peran tidak bisa dibaca atau ditulis non-Dev', async () => {
  await seed(async (db) => {
    await db.doc(R('Y7W6V5TS', 'akses/roles')).set({ yHost: 'host', label: {} });
    await db.doc(R('Y7W6V5TS', 'members/m1')).set(member());
  });
  for (const uid of ['yHost', 'aHost']) {
    const db = ctx(uid);
    await assertFails(db.doc(R('Y7W6V5TS', 'members/m1')).get());
    await assertFails(db.doc(R('Y7W6V5TS', 'pay/p1')).set({ mid: 'm1', ...uang }));
  }
  await assertSucceeds(ctx(DEV).doc(R('Y7W6V5TS', 'pay/p1')).set({ mid: 'm1', ...uang }));
});

// ---------------------------------------------------------------- 4. Pemulihan sesudah room dihapus: apa yang boleh ditulis ulang Dev
const Z = 'Z9X8C7VB';   // room yang sudah dihapus total: tidak ada satu dokumen pun
/** Tanam anggota, akun, dan tautan seperti hasil pemulihan tahap awal. */
const pulihDasar = () => seed(async (db) => {
  await db.doc(R(Z)).set({ nama: 'Pulih', dibuat: 1 });
  await db.doc(R(Z, 'members/m1')).set(member());
  await db.doc(R(Z, 'akun/zAng')).set(akun('zAng', 'm1'));
});
test('pulih: Dev boleh menulis room, pembuat, peran, data kas, dan log lama milik orang lain', async () => {
  const db = ctx(DEV);
  await assertSucceeds(db.doc(R(Z)).set({ nama: 'Pulih', dibuat: 1 }));
  await assertSucceeds(db.doc(R(Z, 'akses/pembuat')).set({ uid: 'zHost' }));
  await assertSucceeds(db.doc(R(Z, 'akses/roles')).set({ zHost: 'host', label: {} }));
  await assertSucceeds(db.doc(R(Z, 'members/m1')).set(member()));
  await assertSucceeds(db.doc(R(Z, 'pay/p1')).set({ mid: 'm1', ...uang }));
  await assertSucceeds(db.doc(R(Z, 'log/l1')).set({ ts: 1, aksi: 'x', ket: 'y', uid: 'zHost' }));
  await assertSucceeds(db.doc(R(Z, 'akun/zAng')).set(akun('zAng', 'm1')));
});
test('pulih: tautMid hanya bisa dibuat dengan oleh = Dev, bukan pemutus asli', async () => {
  await pulihDasar();
  const db = ctx(DEV);
  await assertFails(db.doc(R(Z, 'tautMid/m1')).set({ uid: 'zAng', ts: 1, oleh: 'zHost' }));
  await assertSucceeds(db.doc(R(Z, 'tautMid/m1')).set({ uid: 'zAng', ts: 1, oleh: DEV }));
});
test('pulih: Dev TIDAK bisa membuat ulang klaim (dan bukti) milik anggota', async () => {
  await pulihDasar();
  const db = ctx(DEV), b = db.batch();
  b.set(db.doc(R(Z, 'klaim/m1')), { mid: 'm1', uid: 'zAng', jumlah: 1000, tgl: '2026-12-01', ts: 1, status: 'pending', aid: 'a-m1-k0001' });
  b.set(db.doc(R(Z, 'klaim/m1/bukti/foto')), FOTO);
  await assertFails(b.commit());
});
test('pulih: Dev TIDAK bisa membuat ulang arsip klaim dan fotonya', async () => {
  await pulihDasar();
  const db = ctx(DEV), b = db.batch();
  const arsip = { mid: 'm1', uid: 'zAng', jumlah: 1000, tgl: '2026-10-01', ts: 1, status: 'disetujui', putus: 2, foto: true, oleh: DEV };
  b.set(db.doc(R(Z, 'klaimArsip/a-m1-lama01')), arsip);
  b.set(db.doc(R(Z, 'klaimArsip/a-m1-lama01/bukti/foto')), FOTO);
  await assertFails(b.commit());
  await assertFails(db.doc(R(Z, 'klaimArsip/a-m1-lama01')).set({ ...arsip, foto: false }));
});
test('pulih: Dev TIDAK bisa membuat ulang atribusi pelaku milik orang lain', async () => {
  await pulihDasar();
  const db = ctx(DEV);
  await assertSucceeds(db.doc(R(Z, 'log/l1')).set({ ts: 1, aksi: 'x', ket: 'y', uid: 'zHost' }));
  await assertFails(db.doc(R(Z, 'logPelaku/l1')).set({ uid: 'zHost', peran: 'host', srv: 1 }));
});

// ---------------------------------------------------------------- 4b. Batas bila Host (bukan Dev) yang memulihkan
test('pulih oleh Host: tidak bisa membuat akun milik orang lain atau log atas nama orang lain', async () => {
  const db = ctx('aHost');
  await assertFails(db.doc(R(A, 'akun/orangLain')).set(akun('orangLain', 'm2')));
  await assertFails(db.doc(R(A, 'log/lLama')).set({ ts: 1, aksi: 'x', ket: 'y', uid: 'aBen' }));
});
test('pulih oleh Host: pembayaran iuran pada iuran yang sudah ditutup ditolak', async () => {
  await seed(async (db) => { await db.doc(R(A, 'iur/i1')).update({ tutup: true }); });
  await assertFails(ctx('aHost').doc(R(A, 'ipay/qLama')).set({ iid: 'i1', mid: 'm1', ...uang }));
});
test('pulih oleh Host: room lama berkode 6 karakter yang sudah terhapus tidak bisa dibuat ulang oleh non-Dev', async () => {
  await assertFails(ctx('aHost').doc(R('KELAS9')).set({ nama: 'Pulih', dibuat: 1 }));
  await assertSucceeds(ctx(DEV).doc(R('KELAS9')).set({ nama: 'Pulih', dibuat: 1 }));
});
