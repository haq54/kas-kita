'use strict';
/**
 * Pengujian Firestore Security Rules Kaskita (Emulator).
 * Jalankan: firebase emulators:exec --only firestore --project demo-kaskita "npm --prefix rules-test test"
 * Skenario mengacu pada bagian M dokumen proyek dan keputusan A sampai E.
 * Catatan: tes penghapusan room membuktikan bahwa Rules TIDAK menghapus subkoleksi; penghapusan menyeluruh
 * harus memakai penghapusan rekursif di luar Rules (Admin SDK recursiveDelete atau firebase firestore:delete -r).
 */
const { initializeTestEnvironment, assertSucceeds, assertFails } = require('@firebase/rules-unit-testing');
const { readFileSync } = require('node:fs');
const assert = require('node:assert/strict');
const { test, before, after, beforeEach } = require('node:test');

const DEV = 'bjA3cKodmmfTmgh7tjWPdQoLmKb2';
const K = 'K1ROOMAA';
const P = (s) => `groups/${K}/${s}`;
let env;

before(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-kaskita',
    firestore: { rules: readFileSync(__dirname + '/../firestore.rules', 'utf8') },
  });
});
after(async () => { await env.cleanup(); });

const em = (u) => u + '@mail.test';
const ctx = (u, verified = true) => env.authenticatedContext(u, { email: em(u), email_verified: verified }).firestore();
const anon = () => env.unauthenticatedContext().firestore();

const akunV = (u, mid, oleh = 'uHost') => ({ uid: u, status: 'terverifikasi', nim: '1', namaAkun: 'N ' + u, email: em(u), ts: 1, mid, oleh });
const akunMenunggu = (u, nim = '123') => ({ uid: u, status: 'menunggu', nim, namaAkun: 'N ' + u, email: em(u), ts: 1 });
const member = (nama) => ({ nama, nim: '1', mulai: '2026-01', aktif: true, ts: 1 });
// 'aid' = ID arsip keputusan, ditetapkan klaim sendiri (format a-{mid}-{4..40 karakter}); acak agar klaim ulang tidak bentrok
let aidSeq = 0;
const aidBaru = (mid) => `a-${mid}-r${Date.now()}x${++aidSeq}`;
const klaimDoc = (uid, mid, o = {}) => Object.assign({ mid, uid, jumlah: 10000, tgl: '2026-12-14', ts: Date.now(), status: 'pending', aid: aidBaru(mid) }, o);
// klaim yang ditanam lewat seed memakai ts dan aid tetap, sehingga arsip keputusan bisa dibangun persis
const KTS = 1765700000000;
const aidTetap = (mid) => `a-${mid}-k0001`;
const FOTO = { data: 'x'.repeat(200), ts: 1 };
const payDoc = (mid) => ({ mid, tgl: '2026-12-14', jumlah: 10000, ts: 1 });

async function seed(fn) {
  await env.withSecurityRulesDisabled(async (c) => { await fn(c.firestore()); });
}

beforeEach(async () => {
  await env.clearFirestore();
  await seed(async (db) => {
    await db.doc(`groups/${K}`).set({ nama: 'Room Uji', dibuat: 1 });
    await db.doc(P('akses/pembuat')).set({ uid: 'uHost' });
    await db.doc(P('akses/roles')).set({ uHost: 'host', uBen: 'bendahara', label: { uHost: 'Host', uBen: 'Bendahara' } });
    for (const [id, n] of [['m1', 'Andi'], ['m2', 'Budi'], ['m3', 'Citra'], ['m4', 'Dedi'], ['mHost', 'Host'], ['mBen', 'Bendahara']]) {
      await db.doc(P('members/' + id)).set(member(n));
    }
    const link = async (u, mid, st = 'terverifikasi') => {
      await db.doc(P('akun/' + u)).set(akunV(u, mid));
      await db.doc(P('tautMid/' + mid)).set({ uid: u, ts: 1, oleh: 'uHost' });
    };
    await link('uA', 'm1');
    await link('uB2', 'm2');
    await link('uHost', 'mHost');
    await link('uBen', 'mBen');
    await db.doc(P('akun/uP')).set(akunMenunggu('uP', '1')); // menunggu
    await db.doc(P('iur/i1')).set({ nama: 'Iuran', per: 1000, ts: 1 });
    await db.doc(P('cfg/main')).set({ base: 10000, naik: [] });
    await db.doc(P('pay/p1')).set(payDoc('m1'));
    await db.doc(P('log/l1')).set({ ts: 1, aksi: 'x', ket: 'y', uid: 'uHost' });
  });
});

const kirim = (db, mid, uid, over = {}) => {
  const b = db.batch();
  b.set(db.doc(P('klaim/' + mid)), klaimDoc(uid, mid, over));
  b.set(db.doc(P(`klaim/${mid}/bukti/foto`)), FOTO);
  return b.commit();
};

// ---------------------------------------------------------------- Autentikasi dan baca
test('tanpa login: tidak bisa membaca room maupun datanya', async () => {
  const db = anon();
  await assertFails(db.doc(`groups/${K}`).get());
  await assertFails(db.doc(P('members/m1')).get());
  await assertFails(db.collection(P('pay')).get());
});

test('login tetapi belum terverifikasi: boleh tahu nama room, tidak boleh baca data/anggota/NIM', async () => {
  const db = ctx('uU');
  await assertSucceeds(db.doc(`groups/${K}`).get());
  await assertFails(db.collection('groups').get());
  await assertFails(db.collection(P('members')).get());
  await assertFails(db.doc(P('members/m1')).get());
  await assertFails(db.collection(P('pay')).get());
  await assertFails(db.collection(P('log')).get());
  await assertFails(db.doc(P('cfg/main')).get());
  await assertFails(db.doc(P('akses/roles')).get());
});

test('menunggu verifikasi (uP): hanya bisa baca akunnya sendiri', async () => {
  const db = ctx('uP');
  await assertSucceeds(db.doc(P('akun/uP')).get());
  await assertFails(db.doc(P('akun/uA')).get());
  await assertFails(db.collection(P('members')).get());
});

test('A3: kode room atau kode anggota yang benar saja tidak membuka NIM atau data siapa pun', async () => {
  // uU hanya tahu kode room; uP sudah mengajukan penautan tetapi belum disetujui
  for (const uid of ['uU', 'uP']) {
    const db = ctx(uid);
    await assertFails(db.collection(P('members')).where('nim', '==', '1').get());
    for (const col of ['iur', 'ipay', 'iexp', 'exp', 'klaim', 'klaimArsip', 'tautMid']) await assertFails(db.collection(P(col)).get());
    await assertFails(db.doc(P('akun/uA')).get());
    await assertFails(db.collection(P('akun')).get());
  }
});

test('anggota terverifikasi: baca anggota+NIM, pembayaran semua anggota, cfg, log, peran (keputusan A dan B)', async () => {
  const db = ctx('uA');
  await assertSucceeds(db.collection(P('members')).get());
  await assertSucceeds(db.doc(P('members/m2')).get());
  await assertSucceeds(db.collection(P('pay')).get());
  await assertSucceeds(db.collection(P('exp')).get());
  await assertSucceeds(db.collection(P('log')).get());
  await assertSucceeds(db.doc(P('cfg/main')).get());
  await assertSucceeds(db.doc(P('akses/roles')).get());
});

test('anggota terverifikasi: tidak bisa baca tautMid, akun orang lain, audit', async () => {
  const db = ctx('uA');
  await assertFails(db.doc(P('tautMid/m2')).get());
  await assertFails(db.doc(P('akun/uB2')).get());
  await assertFails(db.collection('audit').get());
});

test('pengurus membaca semua, termasuk akun dan tautMid', async () => {
  const db = ctx('uHost');
  await assertSucceeds(db.collection(P('akun')).get());
  await assertSucceeds(db.collection(P('tautMid')).get());
  await assertSucceeds(db.collection(P('members')).get());
});

test('daftar room milik akun lewat collection group (hanya miliknya)', async () => {
  const db = ctx('uA');
  await assertSucceeds(db.collectionGroup('akun').where('uid', '==', 'uA').get());
  await assertFails(db.collectionGroup('akun').where('uid', '==', 'uB2').get());
  await assertFails(db.collectionGroup('akun').get());
});

test('dokumen room: pengguna login belum terverifikasi membaca SEMUA field-nya, yaitu hanya nama dan dibuat (keputusan 2)', async () => {
  const snap = await assertSucceeds(ctx('uU').doc(`groups/${K}`).get());
  assert.deepEqual(Object.keys(snap.data()).sort(), ['dibuat', 'nama']);
});
test('dokumen room: field di luar whitelist tidak bisa masuk, termasuk pembuat (create dan update)', async () => {
  const dok = { nama: 'Kas Baru', dibuat: 1 };
  await assertFails(ctx('uNew').doc('groups/7K3M9Q2X').set(Object.assign({}, dok, { email: 'a@b.test' })));
  await assertFails(ctx('uNew').doc('groups/7K3M9Q2X').set(Object.assign({}, dok, { nim: '1' })));
  await assertFails(ctx('uNew').doc('groups/7K3M9Q2X').set(Object.assign({}, dok, { pembuat: 'uNew' })));
  await assertFails(ctx('uHost').doc(`groups/${K}`).update({ catatan: 'rahasia' }));
  await assertFails(ctx('uHost').doc(`groups/${K}`).update({ pembuat: 'uHost' }));
  await assertSucceeds(ctx('uHost').doc(`groups/${K}`).update({ nama: 'Room Uji 2' }));
  await assertFails(ctx('uA').doc(`groups/${K}`).update({ nama: 'Dibajak' }));
});
test('membuat room: butuh email terverifikasi', async () => {
  const dok = { nama: 'Kas Baru', dibuat: 1 };
  await assertSucceeds(ctx('uNew').doc('groups/7K3M9Q2X').set(dok));
  await assertFails(ctx('uNew', false).doc('groups/6K4M8Q2X').set(dok));
  await assertFails(anon().doc('groups/5K4M8Q2X').set(dok));
});
test('membuat room lengkap: room + akses/pembuat + akses/roles dalam satu batch', async () => {
  const db = ctx('uNew');
  const b = db.batch();
  b.set(db.doc('groups/7K3M9Q2X'), { nama: 'Kas Baru', dibuat: 1 });
  b.set(db.doc('groups/7K3M9Q2X/akses/pembuat'), { uid: 'uNew' });
  b.set(db.doc('groups/7K3M9Q2X/akses/roles'), { uNew: 'host', label: {} });
  await assertSucceeds(b.commit());
});
test('akses/pembuat: hanya bisa dibuat bersama room baru, oleh pembuatnya sendiri, tanpa field lain', async () => {
  const room = { nama: 'Kas Baru', dibuat: 1 };
  const buat = (db, kode, pem) => { const b = db.batch(); b.set(db.doc('groups/' + kode), room); b.set(db.doc(`groups/${kode}/akses/pembuat`), pem); return b.commit(); };
  await assertFails(buat(ctx('uNew'), '7K3M9Q2X', { uid: 'uLain' }));                 // atas nama orang lain
  await assertFails(buat(ctx('uNew'), '7K3M9Q2X', { uid: 'uNew', email: 'a@b.test' })); // field tambahan
  await assertFails(buat(ctx('uNew', false), '7K3M9Q2X', { uid: 'uNew' }));           // email belum terverifikasi
  await assertFails(ctx('uNew').doc(`groups/${K}/akses/pembuat`).set({ uid: 'uNew' })); // room sudah ada: tidak bisa merebut
  await assertFails(ctx('uHost').doc(`groups/${K}/akses/pembuat`).set({ uid: 'uHost' }));
  await assertSucceeds(buat(ctx('uNew'), '7K3M9Q2X', { uid: 'uNew' }));
});
test('akses/pembuat tidak bisa diubah; yang boleh baca hanya pengurus; yang belum terverifikasi dan anggota biasa tidak', async () => {
  await seed(async (db) => { await db.doc(P('akses/pembuat')).set({ uid: 'uHost' }); });
  await assertSucceeds(ctx('uHost').doc(P('akses/pembuat')).get());
  await assertSucceeds(ctx('uBen').doc(P('akses/pembuat')).get());
  await assertSucceeds(ctx(DEV).doc(P('akses/pembuat')).get());
  await assertFails(ctx('uA').doc(P('akses/pembuat')).get());
  await assertFails(ctx('uU').doc(P('akses/pembuat')).get());
  await assertFails(anon().doc(P('akses/pembuat')).get());
  await assertFails(ctx('uHost').doc(P('akses/pembuat')).update({ uid: 'uA' }));
  await assertFails(ctx('uHost').doc(P('akses/pembuat')).set({ uid: 'uA' }));
  await assertFails(ctx('uHost').doc(P('akses/pembuat')).delete());
});
test('akses/roles awal: hanya pembuat yang tercatat di akses/pembuat yang boleh membuatnya sebagai Host', async () => {
  const db = ctx('uNew');
  const b = db.batch();
  b.set(db.doc('groups/7K3M9Q2X'), { nama: 'Kas Baru', dibuat: 1 });
  b.set(db.doc('groups/7K3M9Q2X/akses/pembuat'), { uid: 'uNew' });
  await assertSucceeds(b.commit());
  await assertFails(ctx('uLain').doc('groups/7K3M9Q2X/akses/roles').set({ uLain: 'host', label: {} }));
  await assertSucceeds(ctx('uNew').doc('groups/7K3M9Q2X/akses/roles').set({ uNew: 'host', label: {} }));
});

// ---------------------------------------------------------------- Pendaftaran / pengaitan
test('pengguna membuat permintaan akun miliknya sendiri (menunggu)', async () => {
  await assertSucceeds(ctx('uU').doc(P('akun/uU')).set(akunMenunggu('uU')));
});
test('permintaan akun gagal: status terverifikasi langsung', async () => {
  await assertFails(ctx('uU').doc(P('akun/uU')).set(akunV('uU', 'm3')));
});
test('permintaan akun gagal: untuk UID orang lain', async () => {
  await assertFails(ctx('uU').doc(P('akun/uZ')).set(akunMenunggu('uZ')));
});
test('permintaan akun gagal: email belum terverifikasi', async () => {
  await assertFails(ctx('uU', false).doc(P('akun/uU')).set(akunMenunggu('uU')));
});
test('permintaan akun gagal: email dipalsukan', async () => {
  await assertFails(ctx('uU').doc(P('akun/uU')).set(Object.assign(akunMenunggu('uU'), { email: 'orang@lain.test' })));
});
test('permintaan akun gagal: tanpa login', async () => {
  await assertFails(anon().doc(P('akun/uU')).set(akunMenunggu('uU')));
});
test('permintaan akun gagal: field tambahan (mid) dari pengguna', async () => {
  await assertFails(ctx('uU').doc(P('akun/uU')).set(Object.assign(akunMenunggu('uU'), { mid: 'm3' })));
});

test('pengguna menunggu tidak bisa menyetujui dirinya sendiri', async () => {
  const db = ctx('uP');
  const b = db.batch();
  b.set(db.doc(P('akun/uP')), akunV('uP', 'm3', 'uP'));
  b.set(db.doc(P('tautMid/m3')), { uid: 'uP', ts: 1, oleh: 'uP' });
  await assertFails(b.commit());
});
test('pengguna terverifikasi tidak bisa mengubah hubungan/mid sendiri', async () => {
  await assertFails(ctx('uA').doc(P('akun/uA')).set(akunV('uA', 'm2', 'uA')));
  await assertFails(ctx('uA').doc(P('akun/uA')).update({ status: 'terverifikasi', mid: 'm3' }));
});
test('pengguna menunggu tidak bisa mengubah isi ajuannya setelah dikirim', async () => {
  await assertFails(ctx('uP').doc(P('akun/uP')).set(akunMenunggu('uP', '999')));
});

test('Host menyetujui pengaitan (akun + tautMid satu batch)', async () => {
  const db = ctx('uHost');
  const b = db.batch();
  b.set(db.doc(P('akun/uP')), akunV('uP', 'm3', 'uHost'));
  b.set(db.doc(P('tautMid/m3')), { uid: 'uP', ts: 1, oleh: 'uHost' });
  await assertSucceeds(b.commit());
});
test('Bendahara boleh menyetujui pengaitan anggota lain', async () => {
  const db = ctx('uBen');
  const b = db.batch();
  b.set(db.doc(P('akun/uP')), akunV('uP', 'm3', 'uBen'));
  b.set(db.doc(P('tautMid/m3')), { uid: 'uP', ts: 1, oleh: 'uBen' });
  await assertSucceeds(b.commit());
});
test('persetujuan gagal bila hanya akun yang diubah (tanpa tautMid)', async () => {
  await assertFails(ctx('uHost').doc(P('akun/uP')).set(akunV('uP', 'm3', 'uHost')));
});
test('dua UID tidak bisa terhubung ke anggota yang sama (m1 sudah terhubung)', async () => {
  const db = ctx('uHost');
  const b = db.batch();
  b.set(db.doc(P('akun/uP')), akunV('uP', 'm1', 'uHost'));
  b.set(db.doc(P('tautMid/m1')), { uid: 'uP', ts: 1, oleh: 'uHost' });
  await assertFails(b.commit());
});
test('satu UID tidak bisa terhubung ke dua anggota (sudah terverifikasi)', async () => {
  const db = ctx('uHost');
  const b = db.batch();
  b.set(db.doc(P('akun/uA')), akunV('uA', 'm3', 'uHost'));
  b.set(db.doc(P('tautMid/m3')), { uid: 'uA', ts: 1, oleh: 'uHost' });
  await assertFails(b.commit());
});
test('persetujuan gagal untuk anggota yang tidak ada', async () => {
  const db = ctx('uHost');
  const b = db.batch();
  b.set(db.doc(P('akun/uP')), akunV('uP', 'mTidakAda', 'uHost'));
  b.set(db.doc(P('tautMid/mTidakAda')), { uid: 'uP', ts: 1, oleh: 'uHost' });
  await assertFails(b.commit());
});
test('persetujuan gagal bila oleh dipalsukan', async () => {
  const db = ctx('uHost');
  const b = db.batch();
  b.set(db.doc(P('akun/uP')), akunV('uP', 'm3', 'uBen'));
  b.set(db.doc(P('tautMid/m3')), { uid: 'uP', ts: 1, oleh: 'uHost' });
  await assertFails(b.commit());
});
test('Host menolak pengaitan', async () => {
  const db = ctx('uHost');
  await assertSucceeds(db.doc(P('akun/uP')).set({ uid: 'uP', status: 'ditolak', nim: '1', namaAkun: 'N uP', email: em('uP'), ts: 1, oleh: 'uHost' }));
});
test('anggota biasa tidak bisa menyetujui atau menolak', async () => {
  const db = ctx('uA');
  await assertFails(db.doc(P('akun/uP')).set({ uid: 'uP', status: 'ditolak', nim: '1', namaAkun: 'N uP', email: em('uP'), ts: 1, oleh: 'uA' }));
  const b = db.batch();
  b.set(db.doc(P('akun/uP')), akunV('uP', 'm3', 'uA'));
  b.set(db.doc(P('tautMid/m3')), { uid: 'uP', ts: 1, oleh: 'uA' });
  await assertFails(b.commit());
});

test('Bendahara TIDAK boleh menyetujui tautannya sendiri (keputusan C)', async () => {
  await seed(async (db) => {
    await db.doc(P('akses/roles')).set({ uHost: 'host', uBen: 'bendahara', uBen2: 'bendahara', label: {} });
    await db.doc(P('akun/uBen2')).set(akunMenunggu('uBen2', '1'));
    await db.doc(P('members/m5')).set(member('Eka'));
  });
  const db = ctx('uBen2');
  const b = db.batch();
  b.set(db.doc(P('akun/uBen2')), akunV('uBen2', 'm5', 'uBen2'));
  b.set(db.doc(P('tautMid/m5')), { uid: 'uBen2', ts: 1, oleh: 'uBen2' });
  await assertFails(b.commit());
  // tetapi Host boleh menyetujuinya
  const h = ctx('uHost');
  const b2 = h.batch();
  b2.set(h.doc(P('akun/uBen2')), akunV('uBen2', 'm5', 'uHost'));
  b2.set(h.doc(P('tautMid/m5')), { uid: 'uBen2', ts: 1, oleh: 'uHost' });
  await assertSucceeds(b2.commit());
});

// Room kedua untuk skenario Host pembuat: Host uH2 (pembuat), anggota m9 sudah ada tetapi BELUM terhubung,
// anggota m8 sudah terhubung ke akun uV8.
const K2 = 'groups/K2ROOMBB';
async function seedRoom2() {
  await seed(async (db) => {
    await db.doc(K2).set({ nama: 'Room Dua', dibuat: 1 });
    await db.doc(K2 + '/akses/pembuat').set({ uid: 'uH2' });
    await db.doc(K2 + '/akses/roles').set({ uH2: 'host', label: {} });
    await db.doc(K2 + '/members/m9').set(member('Orang Lain'));
    await db.doc(K2 + '/members/m8').set(member('Sudah Terhubung'));
    await db.doc(K2 + '/akun/uV8').set(akunV('uV8', 'm8'));
    await db.doc(K2 + '/tautMid/m8').set({ uid: 'uV8', ts: 1, oleh: 'uH2' });
  });
}
const hostPaket = (db, mid, { akun = {}, member: mem = member('Host Dua') } = {}) => {
  const b = db.batch();
  b.set(db.doc(`${K2}/members/${mid}`), mem);
  b.set(db.doc(`${K2}/akun/uH2`), Object.assign(akunV('uH2', mid, 'uH2'), akun));
  b.set(db.doc(`${K2}/tautMid/${mid}`), { uid: 'uH2', ts: 1, oleh: 'uH2' });
  return b;
};
test('Host pembuat room boleh menautkan dirinya sendiri ke anggota yang ia buat di batch yang sama (keputusan C)', async () => {
  await seedRoom2();
  await assertSucceeds(hostPaket(ctx('uH2'), 'mH2').commit());
});
test('Host pembuat TIDAK boleh mengambil identitas anggota yang sudah ada dan belum terhubung (keputusan C, ruang lingkup)', async () => {
  await seedRoom2();
  const db = ctx('uH2');
  const b = db.batch();
  b.set(db.doc(`${K2}/akun/uH2`), akunV('uH2', 'm9', 'uH2'));
  b.set(db.doc(`${K2}/tautMid/m9`), { uid: 'uH2', ts: 1, oleh: 'uH2' });
  await assertFails(b.commit());
});
test('Host pembuat TIDAK boleh menimpa anggota yang sudah ada walau ia menulis ulang dokumennya di batch yang sama', async () => {
  await seedRoom2();
  await assertFails(hostPaket(ctx('uH2'), 'm9').commit());
});
test('Host pembuat TIDAK boleh mengambil anggota yang sudah terhubung ke akun lain', async () => {
  await seedRoom2();
  await assertFails(hostPaket(ctx('uH2'), 'm8').commit());
});
test('Host pembuat: NIM anggota yang dibuat harus sama dengan NIM akunnya', async () => {
  await seedRoom2();
  await assertFails(hostPaket(ctx('uH2'), 'mH2', { member: Object.assign(member('Host Dua'), { nim: '999' }) }).commit());
  await assertSucceeds(hostPaket(ctx('uH2'), 'mH2', { akun: { nim: '777' }, member: Object.assign(member('Host Dua'), { nim: '777' }) }).commit());
});
test('Host pembuat lewat jalur ajuan lalu setuju sendiri: hanya ke anggota baru, bukan anggota yang sudah ada', async () => {
  await seedRoom2();
  await seed(async (db) => { await db.doc(`${K2}/akun/uH2`).set(akunMenunggu('uH2', '1')); });
  const db = ctx('uH2');
  const salah = db.batch();
  salah.set(db.doc(`${K2}/akun/uH2`), akunV('uH2', 'm9', 'uH2'));
  salah.set(db.doc(`${K2}/tautMid/m9`), { uid: 'uH2', ts: 1, oleh: 'uH2' });
  await assertFails(salah.commit());
  await assertSucceeds(hostPaket(db, 'mH2').commit());
});
test('persetujuan pengurus ke anggota lain: tautMid harus cocok dengan akun (uid dan mid)', async () => {
  const db = ctx('uHost');
  const b1 = db.batch(); // tautMid atas nama UID lain
  b1.set(db.doc(P('akun/uP')), akunV('uP', 'm3', 'uHost'));
  b1.set(db.doc(P('tautMid/m3')), { uid: 'uA', ts: 1, oleh: 'uHost' });
  await assertFails(b1.commit());
  const b2 = db.batch(); // tautMid dibuat untuk anggota lain dari yang tertulis di akun
  b2.set(db.doc(P('akun/uP')), akunV('uP', 'm3', 'uHost'));
  b2.set(db.doc(P('tautMid/m4')), { uid: 'uP', ts: 1, oleh: 'uHost' });
  await assertFails(b2.commit());
});
test('persetujuan pengurus tidak bisa mengubah identitas ajuan (nim, nama, email) saat memutuskan', async () => {
  const db = ctx('uHost');
  const b = db.batch();
  b.set(db.doc(P('akun/uP')), Object.assign(akunV('uP', 'm3', 'uHost'), { nim: '555' }));
  b.set(db.doc(P('tautMid/m3')), { uid: 'uP', ts: 1, oleh: 'uHost' });
  await assertFails(b.commit());
});
const hostSetuju = (db, u, mid) => {
  const b = db.batch();
  b.set(db.doc(P('akun/' + u)), akunV(u, mid, 'uHost'));
  b.set(db.doc(P('tautMid/' + mid)), { uid: u, ts: 1, oleh: 'uHost' });
  return b.commit();
};
test('NIM ajuan wajib sama dengan NIM anggota yang dipilih: Host dan Bendahara sama-sama ditolak bila tidak cocok (keputusan 1)', async () => {
  await seed(async (db) => { await db.doc(P('members/m6')).set(Object.assign(member('Fani'), { nim: '2' })); });
  for (const u of ['uHost', 'uBen']) {
    const db = ctx(u);
    const b = db.batch(); // akun uP mengajukan NIM '1', anggota m6 ber-NIM '2'
    b.set(db.doc(P('akun/uP')), akunV('uP', 'm6', u));
    b.set(db.doc(P('tautMid/m6')), { uid: 'uP', ts: 1, oleh: u });
    await assertFails(b.commit());
  }
  const h = ctx('uHost');
  const ok = h.batch(); // NIM cocok (m3 ber-NIM '1')
  ok.set(h.doc(P('akun/uP')), akunV('uP', 'm3', 'uHost'));
  ok.set(h.doc(P('tautMid/m3')), { uid: 'uP', ts: 1, oleh: 'uHost' });
  await assertSucceeds(ok.commit());
});
test('salah input NIM: pengurus menolak, pengguna memperbaiki dan mengajukan ulang, lalu disetujui', async () => {
  await seed(async (db) => { await db.doc(P('akun/uP')).set(akunMenunggu('uP', '999')); });
  const h = ctx('uHost');
  const salah = h.batch();
  salah.set(h.doc(P('akun/uP')), Object.assign(akunV('uP', 'm3', 'uHost'), { nim: '999' }));
  salah.set(h.doc(P('tautMid/m3')), { uid: 'uP', ts: 1, oleh: 'uHost' });
  await assertFails(salah.commit());
  await assertSucceeds(h.doc(P('akun/uP')).set({ uid: 'uP', status: 'ditolak', nim: '999', namaAkun: 'N uP', email: em('uP'), ts: 1, oleh: 'uHost' }));
  await assertFails(ctx('uP').doc(P('akun/uP')).set(Object.assign(akunMenunggu('uP', '1'), { status: 'terverifikasi' })));
  await assertSucceeds(ctx('uP').doc(P('akun/uP')).set(akunMenunggu('uP', '1')));
  await assertSucceeds(hostSetuju(h, 'uP', 'm3'));
});
test('anggota tanpa NIM (mis. kelompok) tidak bisa dikaitkan lewat persetujuan karena ajuan wajib ber-NIM', async () => {
  await seed(async (db) => { await db.doc(P('members/mK')).set(Object.assign(member('Kel 1'), { nim: '' })); });
  const h = ctx('uHost');
  await assertFails(hostSetuju(h, 'uP', 'mK'));
});
test('akun yang sudah terverifikasi tidak bisa disetujui ulang ke anggota lain oleh pengurus', async () => {
  const db = ctx('uHost');
  const b = db.batch();
  b.set(db.doc(P('akun/uB2')), akunV('uB2', 'm3', 'uHost'));
  b.set(db.doc(P('tautMid/m3')), { uid: 'uB2', ts: 1, oleh: 'uHost' });
  await assertFails(b.commit());
});
test('Host yang BUKAN pembuat tidak boleh menyetujui tautannya sendiri', async () => {
  await seed(async (db) => {
    await db.doc(P('akses/roles')).set({ uHost: 'bendahara', uX: 'host', label: {} });
    await db.doc(P('akun/uX')).set(akunMenunggu('uX', '1'));
    await db.doc(P('members/mX')).set(member('X'));
  });
  const db = ctx('uX');
  const b = db.batch();
  b.set(db.doc(P('akun/uX')), akunV('uX', 'mX', 'uX'));
  b.set(db.doc(P('tautMid/mX')), { uid: 'uX', ts: 1, oleh: 'uX' });
  await assertFails(b.commit());
});
test('pengguna biasa tidak bisa memakai jalur "Host pembuat"', async () => {
  const db = ctx('uU');
  await assertFails(db.doc(P('akun/uU')).set(akunV('uU', 'm3', 'uU')));
});

// ---------------------------------------------------------------- Pencabutan / pengaitan ulang
async function cabut(db, u, mid, oleh) {
  const b = db.batch();
  b.set(db.doc(P('akun/' + u)), { uid: u, status: 'perlu-ulang', nim: '1', namaAkun: 'N ' + u, email: em(u), ts: 1, oleh, tsPutus: Date.now() });
  b.delete(db.doc(P('tautMid/' + mid)));
  return b.commit();
}
test('Host mencabut hubungan akun (akun + tautMid satu batch)', async () => {
  await assertSucceeds(cabut(ctx('uHost'), 'uA', 'm1', 'uHost'));
});
test('pencabutan gagal bila tautMid tidak ikut dihapus', async () => {
  await assertFails(ctx('uHost').doc(P('akun/uA')).set({ uid: 'uA', status: 'perlu-ulang', nim: '1', namaAkun: 'N uA', email: em('uA'), ts: 1, oleh: 'uHost', tsPutus: 1 }));
});
test('anggota biasa tidak bisa mencabut hubungan', async () => {
  await assertFails(cabut(ctx('uB2'), 'uA', 'm1', 'uB2'));
});
test('setelah dicabut, akun itu tidak bisa lagi mengirim klaim maupun membaca data', async () => {
  await assertSucceeds(cabut(ctx('uHost'), 'uA', 'm1', 'uHost'));
  await assertFails(kirim(ctx('uA'), 'm1', 'uA'));
  await assertFails(ctx('uA').collection(P('members')).get());
});
test('pengaitan ulang: akun perlu-ulang boleh mengajukan lagi (status menunggu)', async () => {
  await assertSucceeds(cabut(ctx('uHost'), 'uA', 'm1', 'uHost'));
  await assertSucceeds(ctx('uA').doc(P('akun/uA')).set(akunMenunggu('uA', '1')));
});
test('akun pengganti bisa dikaitkan ke anggota yang hubungannya sudah dicabut', async () => {
  await assertSucceeds(cabut(ctx('uHost'), 'uA', 'm1', 'uHost'));
  const db = ctx('uHost');
  const b = db.batch();
  b.set(db.doc(P('akun/uP')), akunV('uP', 'm1', 'uHost'));
  b.set(db.doc(P('tautMid/m1')), { uid: 'uP', ts: 1, oleh: 'uHost' });
  await assertSucceeds(b.commit());
});
test('anggota yang masih terhubung tidak bisa dihapus; yang belum terhubung bisa', async () => {
  await assertFails(ctx('uHost').doc(P('members/m1')).delete());
  await assertSucceeds(ctx('uHost').doc(P('members/m3')).delete());
});

// ---------------------------------------------------------------- Klaim pembayaran
test('klaim sah dari akun terverifikasi untuk dirinya sendiri', async () => {
  await assertSucceeds(kirim(ctx('uA'), 'm1', 'uA'));
});
test('klaim atas nama anggota lain gagal (ID dimanipulasi)', async () => {
  await assertFails(kirim(ctx('uA'), 'm2', 'uA'));
});
test('klaim dengan uid orang lain gagal', async () => {
  await assertFails(kirim(ctx('uA'), 'm1', 'uB2'));
});
test('klaim dari akun belum terverifikasi gagal', async () => {
  await assertFails(kirim(ctx('uP'), 'm3', 'uP'));
});
test('klaim tanpa login gagal', async () => {
  await assertFails(kirim(anon(), 'm1', 'uA'));
});
test('klaim tanpa bukti transfer gagal', async () => {
  const db = ctx('uA');
  await assertFails(db.doc(P('klaim/m1')).set(klaimDoc('uA', 'm1')));
});
test('klaim dengan nominal tidak valid gagal (nol, negatif, teks)', async () => {
  await assertFails(kirim(ctx('uA'), 'm1', 'uA', { jumlah: 0 }));
  await assertFails(kirim(ctx('uA'), 'm1', 'uA', { jumlah: -5 }));
  await assertFails(kirim(ctx('uA'), 'm1', 'uA', { jumlah: '10000' }));
});
test('klaim dengan status selain pending atau tanggal salah gagal', async () => {
  await assertFails(kirim(ctx('uA'), 'm1', 'uA', { status: 'disetujui' }));
  await assertFails(kirim(ctx('uA'), 'm1', 'uA', { tgl: '14/12/2026' }));
});
test('foto bukti terlalu besar gagal', async () => {
  const db = ctx('uA');
  const b = db.batch();
  b.set(db.doc(P('klaim/m1')), klaimDoc('uA', 'm1'));
  b.set(db.doc(P('klaim/m1/bukti/foto')), { data: 'x'.repeat(800001), ts: 1 });
  await assertFails(b.commit());
});
test('klaim kedua saat yang pertama belum diproses gagal (satu klaim per anggota)', async () => {
  await assertSucceeds(kirim(ctx('uA'), 'm1', 'uA'));
  await assertFails(kirim(ctx('uA'), 'm1', 'uA'));
});
test('klaim tidak bisa diubah setelah dikirim', async () => {
  await assertSucceeds(kirim(ctx('uA'), 'm1', 'uA'));
  await assertFails(ctx('uA').doc(P('klaim/m1')).update({ jumlah: 99999999 }));
});
test('pemilik membaca klaim dan buktinya sendiri; orang lain tidak', async () => {
  await assertSucceeds(kirim(ctx('uA'), 'm1', 'uA'));
  await assertSucceeds(ctx('uA').collection(P('klaim')).where('uid', '==', 'uA').get());
  await assertSucceeds(ctx('uA').doc(P('klaim/m1/bukti/foto')).get());
  await assertFails(ctx('uB2').doc(P('klaim/m1/bukti/foto')).get());
  await assertFails(ctx('uB2').collection(P('klaim')).where('uid', '==', 'uA').get());
  await assertFails(ctx('uB2').collection(P('klaim')).get());
});
test('pengurus membaca semua klaim', async () => {
  await assertSucceeds(kirim(ctx('uA'), 'm1', 'uA'));
  await assertSucceeds(ctx('uBen').collection(P('klaim')).get());
  await assertSucceeds(ctx('uBen').doc(P('klaim/m1/bukti/foto')).get());
});

async function seedKlaim(uid, mid) {
  await seed(async (db) => {
    await db.doc(P('klaim/' + mid)).set(klaimDoc(uid, mid, { ts: KTS, aid: aidTetap(mid) }));
    await db.doc(P(`klaim/${mid}/bukti/foto`)).set(FOTO);
  });
}
const arsipDoc = (mid, uid, oleh, status = 'disetujui', o = {}) =>
  Object.assign({ mid, jumlah: 10000, tgl: '2026-12-14', ts: KTS, status, putus: Date.now(), foto: false, uid, oleh }, o);
// keputusan klaim = hapus bukti + klaim, tulis arsip, dan (bila disetujui) catat pay
function putus(db, mid, uid, oleh, status = 'disetujui', o = {}) {
  const b = db.batch();
  b.delete(db.doc(P(`klaim/${mid}/bukti/foto`)));
  b.delete(db.doc(P('klaim/' + mid)));
  b.set(db.doc(P('klaimArsip/' + aidTetap(mid))), arsipDoc(mid, uid, oleh, status, o));
  if (status === 'disetujui') b.set(db.doc(P('pay/' + 'py-' + mid)), payDoc(mid));
  return b.commit();
}
test('Bendahara menyetujui klaim anggota biasa', async () => {
  await seedKlaim('uA', 'm1');
  await assertSucceeds(putus(ctx('uBen'), 'm1', 'uA', 'uBen'));
});
test('Host menyetujui klaim anggota biasa; menolak juga bisa', async () => {
  await seedKlaim('uA', 'm1');
  await assertSucceeds(putus(ctx('uHost'), 'm1', 'uA', 'uHost', 'ditolak'));
});
test('anggota biasa tidak bisa menyetujui atau menghapus klaim', async () => {
  await seedKlaim('uB2', 'm2');
  await assertFails(putus(ctx('uA'), 'm2', 'uB2', 'uA'));
  await assertFails(ctx('uA').doc(P('klaim/m2')).delete());
});
test('arsip dengan oleh dipalsukan atau uid klaim salah gagal', async () => {
  await seedKlaim('uA', 'm1');
  await assertFails(putus(ctx('uBen'), 'm1', 'uA', 'uHost'));
  await assertFails(putus(ctx('uBen'), 'm1', 'uB2', 'uBen'));
});
test('pemilik klaim dapat membaca arsip keputusan klaimnya', async () => {
  await seedKlaim('uA', 'm1');
  await assertSucceeds(putus(ctx('uBen'), 'm1', 'uA', 'uBen', 'ditolak'));
  await assertSucceeds(ctx('uA').collection(P('klaimArsip')).where('uid', '==', 'uA').get());
  await assertFails(ctx('uB2').collection(P('klaimArsip')).get());
});

// ---------------------------------------------------------------- Keputusan klaim: tidak bisa dilewati lewat operasi terpisah
test('klaim wajib punya aid berformat a-{mid}-xxxx, tidak bentrok dengan arsip yang sudah ada', async () => {
  const db = ctx('uA');
  const mentah = (d) => { const b = db.batch(); b.set(db.doc(P('klaim/m1')), d); b.set(db.doc(P('klaim/m1/bukti/foto')), FOTO); return b.commit(); };
  const tanpaAid = klaimDoc('uA', 'm1'); delete tanpaAid.aid;
  await assertFails(mentah(tanpaAid));
  await assertFails(kirim(db, 'm1', 'uA', { aid: 'bebas' }));
  await assertFails(kirim(db, 'm1', 'uA', { aid: 'a-m2-abcd1' }));   // milik anggota lain
  await assertFails(kirim(db, 'm1', 'uA', { aid: 'a-m1-abc' }));      // terlalu pendek
  await assertFails(kirim(db, 'm1', 'uA', { aid: 123456 }));
  await seed(async (s) => { await s.doc(P('klaimArsip/a-m1-dup01')).set(arsipDoc('m1', 'uA', 'uBen')); });
  await assertFails(kirim(db, 'm1', 'uA', { aid: 'a-m1-dup01' }));    // sudah dipakai arsip lain
  await assertSucceeds(kirim(db, 'm1', 'uA', { aid: 'a-m1-baru01' }));
});
test('bukti klaim hanya bisa dibuat bersama klaimnya (bukan belakangan untuk klaim yang sudah ada)', async () => {
  await seed(async (db) => { await db.doc(P('klaim/m1')).set(klaimDoc('uA', 'm1', { ts: KTS, aid: aidTetap('m1') })); });
  await assertFails(ctx('uA').doc(P('klaim/m1/bukti/foto')).set(FOTO));
});
test('klaim tidak bisa dihapus tanpa arsip keputusan, oleh Host maupun Bendahara', async () => {
  await seedKlaim('uA', 'm1');
  await assertFails(ctx('uBen').doc(P('klaim/m1')).delete());
  await assertFails(ctx('uHost').doc(P('klaim/m1')).delete());
  const db = ctx('uBen');
  const b = db.batch();
  b.delete(db.doc(P('klaim/m1/bukti/foto')));
  b.delete(db.doc(P('klaim/m1')));
  await assertFails(b.commit());
});
test('bukti klaim tidak bisa dihapus sendirian (pengurus maupun pemilik)', async () => {
  await seedKlaim('uA', 'm1');
  await assertFails(ctx('uBen').doc(P('klaim/m1/bukti/foto')).delete());
  await assertFails(ctx('uHost').doc(P('klaim/m1/bukti/foto')).delete());
  await assertFails(ctx('uA').doc(P('klaim/m1/bukti/foto')).delete());
});
// Batch keputusan PERSIS seperti yang dikirim app.js (putuskanKlaim + simpan): pay, arsip, foto arsip, hapus bukti,
// hapus klaim, dan log berID sama dengan aid. Enam operasi: tes ini juga menguji batas panggilan akses dokumen Rules.
function putusSepertiApp(db, mid, uid, oleh, status, foto) {
  const aid = aidTetap(mid), b = db.batch();
  if (status === 'disetujui') b.set(db.doc(P('pay/py-app-' + mid)), payDoc(mid));
  b.set(db.doc(P('klaimArsip/' + aid)), arsipDoc(mid, uid, oleh, status, { foto }));
  if (foto) b.set(db.doc(P(`klaimArsip/${aid}/bukti/foto`)), FOTO);
  b.delete(db.doc(P(`klaim/${mid}/bukti/foto`)));
  b.delete(db.doc(P('klaim/' + mid)));
  b.set(db.doc(P('log/' + aid)), { ts: Date.now(), aksi: 'Catat pembayaran', ket: 'klaim', kat: 'kas', uid: oleh });
  return b.commit();
}
test('batch keputusan lengkap seperti aplikasi: disetujui dengan foto arsip dan log (enam operasi)', async () => {
  await seedKlaim('uA', 'm1');
  await assertSucceeds(putusSepertiApp(ctx('uBen'), 'm1', 'uA', 'uBen', 'disetujui', true));
  await seed(async (db) => {
    assert.equal((await db.doc(P('klaim/m1')).get()).exists, false);
    assert.equal((await db.doc(P('klaimArsip/' + aidTetap('m1'))).get()).exists, true);
    assert.equal((await db.doc(P(`klaimArsip/${aidTetap('m1')}/bukti/foto`)).get()).exists, true);
    assert.equal((await db.doc(P('log/' + aidTetap('m1'))).get()).exists, true);
  });
});
test('batch keputusan lengkap seperti aplikasi: ditolak tanpa foto arsip, dan Host memutuskan klaim Bendahara', async () => {
  await seedKlaim('uA', 'm1');
  await assertSucceeds(putusSepertiApp(ctx('uHost'), 'm1', 'uA', 'uHost', 'ditolak', false));
  await seedKlaim('uBen', 'mBen');
  await assertSucceeds(putusSepertiApp(ctx('uHost'), 'mBen', 'uBen', 'uHost', 'disetujui', true));
});
test('batch keputusan lengkap: Bendahara tetap tidak bisa memutuskan klaimnya sendiri (keputusan D)', async () => {
  await seedKlaim('uBen', 'mBen');
  await assertFails(putusSepertiApp(ctx('uBen'), 'mBen', 'uBen', 'uBen', 'disetujui', true));
});
test('anggota biasa membaca klaim miliknya lewat query berfilter uid, tetapi tidak lewat query tanpa filter', async () => {
  await seedKlaim('uA', 'm1');
  await assertSucceeds(ctx('uA').collection(P('klaim')).where('uid', '==', 'uA').get());
  await assertFails(ctx('uA').collection(P('klaim')).get());
});
test('keputusan yang sah berhasil, dan anggota bisa mengirim klaim baru sesudahnya', async () => {
  await seedKlaim('uA', 'm1');
  await assertSucceeds(putus(ctx('uBen'), 'm1', 'uA', 'uBen', 'ditolak'));
  await assertSucceeds(kirim(ctx('uA'), 'm1', 'uA'));
});
test('arsip: ID dokumen harus sama dengan aid klaim', async () => {
  await seedKlaim('uA', 'm1');
  const db = ctx('uBen');
  const b = db.batch();
  b.delete(db.doc(P('klaim/m1/bukti/foto')));
  b.delete(db.doc(P('klaim/m1')));
  b.set(db.doc(P('klaimArsip/a-m1-lain99')), arsipDoc('m1', 'uA', 'uBen', 'ditolak'));
  await assertFails(b.commit());
});
test('arsip harus setia pada klaim asli (jumlah, tanggal, ts, uid)', async () => {
  await seedKlaim('uA', 'm1');
  await assertFails(putus(ctx('uBen'), 'm1', 'uA', 'uBen', 'ditolak', { jumlah: 1 }));
  await assertFails(putus(ctx('uBen'), 'm1', 'uA', 'uBen', 'ditolak', { tgl: '2020-01-01' }));
  await assertFails(putus(ctx('uBen'), 'm1', 'uA', 'uBen', 'ditolak', { ts: 5 }));
  await assertFails(putus(ctx('uBen'), 'm1', 'uA', 'uBen', 'ditolak', { status: 'pending' }));
  await assertFails(putus(ctx('uBen'), 'm1', 'uA', 'uBen', 'ditolak', { sembarang: 1 }));
  await assertSucceeds(putus(ctx('uBen'), 'm1', 'uA', 'uBen', 'ditolak'));
});
test('arsip tidak bisa dibuat tanpa ikut menghapus klaim dan bukti aslinya', async () => {
  await seedKlaim('uA', 'm1');
  const db = ctx('uBen');
  const a1 = db.batch(); // klaim tetap ada
  a1.set(db.doc(P('klaimArsip/' + aidTetap('m1'))), arsipDoc('m1', 'uA', 'uBen', 'ditolak'));
  await assertFails(a1.commit());
  const a2 = db.batch(); // bukti tertinggal
  a2.delete(db.doc(P('klaim/m1')));
  a2.set(db.doc(P('klaimArsip/' + aidTetap('m1'))), arsipDoc('m1', 'uA', 'uBen', 'ditolak'));
  await assertFails(a2.commit());
});
test('arsip untuk klaim yang tidak ada gagal; anggota biasa tidak bisa membuat arsip', async () => {
  await assertFails(ctx('uBen').doc(P('klaimArsip/a-m1-k0001')).set(arsipDoc('m1', 'uA', 'uBen')));
  await seedKlaim('uA', 'm1');
  await assertFails(ctx('uA').doc(P('klaimArsip/' + aidTetap('m1'))).set(arsipDoc('m1', 'uA', 'uA')));
});
test('arsip dengan foto: flag foto harus sesuai keberadaan foto arsip', async () => {
  await seedKlaim('uA', 'm1');
  const bangun = (db, foto, simpanFoto) => {
    const b = db.batch();
    b.delete(db.doc(P('klaim/m1/bukti/foto')));
    b.delete(db.doc(P('klaim/m1')));
    b.set(db.doc(P('klaimArsip/' + aidTetap('m1'))), arsipDoc('m1', 'uA', 'uBen', 'ditolak', { foto }));
    if (simpanFoto) b.set(db.doc(P(`klaimArsip/${aidTetap('m1')}/bukti/foto`)), FOTO);
    return b.commit();
  };
  await assertFails(bangun(ctx('uBen'), true, false));
  await assertFails(bangun(ctx('uBen'), false, true));
  await assertSucceeds(bangun(ctx('uBen'), true, true));
});
const HARI = 24 * 3600 * 1000;
test('foto arsip tidak bisa ditambahkan belakangan', async () => {
  await seed(async (db) => { await db.doc(P('klaimArsip/a-m1-s0001')).set(arsipDoc('m1', 'uA', 'uHost', 'ditolak', { foto: false })); });
  await assertFails(ctx('uBen').doc(P('klaimArsip/a-m1-s0001/bukti/foto')).set(FOTO));
});
test('retensi foto arsip (keputusan 3): foto baru boleh dihapus pengurus setelah 30 hari; dokumen arsip tetap ada', async () => {
  await seed(async (db) => {
    await db.doc(P('klaimArsip/a-m2-s0002')).set(arsipDoc('m2', 'uB2', 'uHost', 'ditolak', { foto: true, putus: Date.now() - 31 * HARI }));
    await db.doc(P('klaimArsip/a-m2-s0002/bukti/foto')).set(FOTO);
    await db.doc(P('klaimArsip/a-m3-s0003')).set(arsipDoc('m3', 'uP', 'uHost', 'ditolak', { foto: true, putus: Date.now() - 29 * HARI }));
    await db.doc(P('klaimArsip/a-m3-s0003/bukti/foto')).set(FOTO);
  });
  await assertFails(ctx('uA').doc(P('klaimArsip/a-m2-s0002/bukti/foto')).delete());            // bukan pengurus
  await assertFails(ctx('uBen').doc(P('klaimArsip/a-m3-s0003/bukti/foto')).delete());          // belum 30 hari
  await assertSucceeds(ctx('uBen').doc(P('klaimArsip/a-m2-s0002/bukti/foto')).delete());       // sudah 31 hari
  await seed(async (db) => {
    assert.equal((await db.doc(P('klaimArsip/a-m2-s0002')).get()).exists, true);              // arsip keputusan tetap ada
    assert.equal((await db.doc(P('klaimArsip/a-m2-s0002/bukti/foto')).get()).exists, false);
  });
});
test('retensi foto: foto boleh ikut hilang bila arsipnya dihapus dengan persetujuan silang; foto yatim boleh dibersihkan', async () => {
  await seed(async (db) => {
    await db.doc(P('klaimArsip/a-m1-s0001')).set(arsipDoc('m1', 'uA', 'uHost', 'ditolak', { foto: true }));
    await db.doc(P('klaimArsip/a-m1-s0001/bukti/foto')).set(FOTO);
    await db.doc(P('klaimArsip/a-mBen-s0002')).set(arsipDoc('mBen', 'uBen', 'uHost', 'ditolak', { foto: true }));
    await db.doc(P('klaimArsip/a-mBen-s0002/bukti/foto')).set(FOTO);
  });
  const hapusPaket = (db, aid) => { const b = db.batch(); b.delete(db.doc(P(`klaimArsip/${aid}/bukti/foto`))); b.delete(db.doc(P('klaimArsip/' + aid))); return b.commit(); };
  await assertFails(hapusPaket(ctx('uBen'), 'a-mBen-s0002'));     // arsip milik sendiri: ditolak oleh persetujuan silang
  await assertSucceeds(hapusPaket(ctx('uHost'), 'a-mBen-s0002')); // pengurus lain
  await seed(async (db) => { await db.doc(P('klaimArsip/a-m9-yatim')).delete(); await db.doc(P('klaimArsip/a-m9-yatim/bukti/foto')).set(FOTO); });
  await assertSucceeds(ctx('uBen').doc(P('klaimArsip/a-m9-yatim/bukti/foto')).delete());
});
test('arsip tidak bisa diubah oleh siapa pun (kecuali dihapus sesuai aturan)', async () => {
  await seedKlaim('uA', 'm1');
  await assertSucceeds(putus(ctx('uBen'), 'm1', 'uA', 'uBen', 'ditolak'));
  const ref = (u) => ctx(u).doc(P('klaimArsip/' + aidTetap('m1')));
  await assertFails(ref('uHost').update({ status: 'disetujui' }));
  await assertFails(ref('uBen').update({ oleh: 'uHost' }));
  await assertFails(ref(DEV).update({ jumlah: 1 }));
});
test('hapus arsip: persetujuan silang berlaku (D); anggota biasa tidak boleh', async () => {
  await seed(async (db) => {
    await db.doc(P('klaimArsip/a-m1-s0001')).set(arsipDoc('m1', 'uA', 'uHost'));      // milik anggota biasa
    await db.doc(P('klaimArsip/a-mBen-s0002')).set(arsipDoc('mBen', 'uBen', 'uHost')); // keputusan atas klaim Bendahara
    await db.doc(P('klaimArsip/a-mHost-s0003')).set(arsipDoc('mHost', 'uHost', 'uBen')); // keputusan atas klaim Host
  });
  await assertFails(ctx('uA').doc(P('klaimArsip/a-m1-s0001')).delete());
  await assertFails(ctx('uBen').doc(P('klaimArsip/a-mBen-s0002')).delete());   // arsip milik sendiri
  await assertFails(ctx('uHost').doc(P('klaimArsip/a-mHost-s0003')).delete()); // ada Bendahara
  await assertSucceeds(ctx('uHost').doc(P('klaimArsip/a-mBen-s0002')).delete());
  await assertSucceeds(ctx('uBen').doc(P('klaimArsip/a-mHost-s0003')).delete());
  await assertSucceeds(ctx('uBen').doc(P('klaimArsip/a-m1-s0001')).delete());
});
test('hapus arsip milik sendiri: Host tunggal boleh', async () => {
  await seed(async (db) => {
    await db.doc(P('akses/roles')).set({ uHost: 'host', label: {} });
    await db.doc(P('klaimArsip/a-mHost-s0003')).set(arsipDoc('mHost', 'uHost', 'uHost'));
  });
  await assertSucceeds(ctx('uHost').doc(P('klaimArsip/a-mHost-s0003')).delete());
});
test('persetujuan silang tidak bisa dilewati lewat operasi terpisah (klaim milik Bendahara sendiri)', async () => {
  await seedKlaim('uBen', 'mBen');
  const db = ctx('uBen');
  await assertFails(db.doc(P('klaimArsip/' + aidTetap('mBen'))).set(arsipDoc('mBen', 'uBen', 'uBen'))); // arsip saja
  await assertFails(db.doc(P('klaim/mBen/bukti/foto')).delete());                                       // bukti saja
  await assertFails(db.doc(P('klaim/mBen')).delete());                                                  // klaim saja
  await assertFails(putus(db, 'mBen', 'uBen', 'uBen'));                                                 // paket lengkap
  await assertSucceeds(putus(ctx('uHost'), 'mBen', 'uBen', 'uHost'));                                   // pengurus lain
});

// ---------------------------------------------------------------- Persetujuan silang pengurus (keputusan D)
test('D: Bendahara TIDAK boleh menyetujui/menolak klaim miliknya sendiri', async () => {
  await seedKlaim('uBen', 'mBen');
  await assertFails(putus(ctx('uBen'), 'mBen', 'uBen', 'uBen'));
  await assertFails(putus(ctx('uBen'), 'mBen', 'uBen', 'uBen', 'ditolak'));
  await assertFails(ctx('uBen').doc(P('klaim/mBen')).delete());
});
test('D: Host menyetujui klaim Bendahara', async () => {
  await seedKlaim('uBen', 'mBen');
  await assertSucceeds(putus(ctx('uHost'), 'mBen', 'uBen', 'uHost'));
});
test('D: Bendahara menyetujui klaim Host (bila ada pengurus lain)', async () => {
  await seedKlaim('uHost', 'mHost');
  await assertSucceeds(putus(ctx('uBen'), 'mHost', 'uHost', 'uBen'));
});
test('D: Host TIDAK boleh menyetujui klaim sendiri bila ada Bendahara', async () => {
  await seedKlaim('uHost', 'mHost');
  await assertFails(putus(ctx('uHost'), 'mHost', 'uHost', 'uHost'));
});
test('D: bila hanya Host, Host boleh menyetujui klaimnya sendiri', async () => {
  await seed(async (db) => { await db.doc(P('akses/roles')).set({ uHost: 'host', label: {} }); });
  await seedKlaim('uHost', 'mHost');
  await assertSucceeds(putus(ctx('uHost'), 'mHost', 'uHost', 'uHost'));
});
test('D: pembayaran manual milik pengurus harus dicatat pengurus lain', async () => {
  await assertFails(ctx('uBen').doc(P('pay/x1')).set(payDoc('mBen')));
  await assertFails(ctx('uHost').doc(P('pay/x2')).set(payDoc('mHost')));
  await assertSucceeds(ctx('uHost').doc(P('pay/x3')).set(payDoc('mBen')));
  await assertSucceeds(ctx('uBen').doc(P('pay/x4')).set(payDoc('mHost')));
});
test('D: bila hanya Host, Host boleh mencatat pembayarannya sendiri', async () => {
  await seed(async (db) => { await db.doc(P('akses/roles')).set({ uHost: 'host', label: {} }); });
  await assertSucceeds(ctx('uHost').doc(P('pay/x5')).set(payDoc('mHost')));
});
test('D: pengurus tidak bisa mengubah atau menghapus pembayaran miliknya sendiri', async () => {
  await seed(async (db) => { await db.doc(P('pay/pBen')).set(payDoc('mBen')); });
  await assertFails(ctx('uBen').doc(P('pay/pBen')).update({ jumlah: 99999 }));
  await assertFails(ctx('uBen').doc(P('pay/pBen')).delete());
  await assertSucceeds(ctx('uHost').doc(P('pay/pBen')).update({ jumlah: 20000 }));
});
test('D: tidak bisa mengakali dengan mengganti mid pembayaran milik orang lain menjadi milik sendiri', async () => {
  await assertFails(ctx('uBen').doc(P('pay/p1')).update({ mid: 'mBen' }));
});
test('D: pembayaran anggota biasa boleh dicatat semua pengurus', async () => {
  await assertSucceeds(ctx('uBen').doc(P('pay/x6')).set(payDoc('m2')));
  await assertSucceeds(ctx('uHost').doc(P('pay/x7')).set(payDoc('m3')));
});
test('D: iuran bersama (ipay) milik pengurus juga harus dicatat pengurus lain', async () => {
  const ip = (mid) => ({ iid: 'i1', mid, tgl: '2026-12-14', jumlah: 1000, ts: 1 });
  await assertFails(ctx('uBen').doc(P('ipay/q1')).set(ip('mBen')));
  await assertSucceeds(ctx('uHost').doc(P('ipay/q2')).set(ip('mBen')));
  await assertSucceeds(ctx('uBen').doc(P('ipay/q3')).set(ip('m1')));
});
test('D: pemasukan lain (exp kind masuk) tidak terkena aturan persetujuan silang', async () => {
  const e = { tgl: '2026-12-14', ket: 'Donasi', jumlah: 5000, kind: 'masuk', ts: 1 };
  await assertSucceeds(ctx('uBen').doc(P('exp/e1')).set(e));
  await assertSucceeds(ctx('uHost').doc(P('exp/e2')).set(e));
});
test('D: Bendahara yang belum terhubung tidak bisa mencatat pembayaran apa pun', async () => {
  await seed(async (db) => { await db.doc(P('akses/roles')).set({ uHost: 'host', uBen3: 'bendahara', label: {} }); });
  await assertFails(ctx('uBen3').doc(P('pay/x8')).set(payDoc('m2')));
  await assertSucceeds(ctx('uBen3').doc(P('exp/e3')).set({ tgl: '2026-12-14', ket: 'Beli ATK', jumlah: 5000, kind: 'keluar', ts: 1 }));
});

// ---------------------------------------------------------------- Hak akses
test('anggota biasa tidak bisa mengubah data kas, pengeluaran, anggota, konfigurasi, iuran', async () => {
  const db = ctx('uA');
  await assertFails(db.doc(P('pay/z1')).set(payDoc('m1')));
  await assertFails(db.doc(P('pay/p1')).update({ jumlah: 1 }));
  await assertFails(db.doc(P('pay/p1')).delete());
  await assertFails(db.doc(P('exp/z2')).set({ tgl: '2026-12-14', ket: 'x', jumlah: 5, kind: 'keluar', ts: 1 }));
  await assertFails(db.doc(P('members/m1')).update({ nama: 'Hack' }));
  await assertFails(db.doc(P('cfg/main')).update({ base: 1 }));
  await assertFails(db.doc(P('iur/i2')).set({ nama: 'X', per: 1, ts: 1 }));
});
test('anggota biasa tidak bisa mengubah peran', async () => {
  await assertFails(ctx('uA').doc(P('akses/roles')).set({ uHost: 'host', uBen: 'bendahara', uA: 'bendahara', label: {} }));
  await assertFails(ctx('uA').doc(P('akses/roles')).set({ uA: 'host', label: {} }));
});
test('Bendahara tidak bisa mengubah peran, cara bayar, fitur (khusus Host)', async () => {
  const db = ctx('uBen');
  await assertFails(db.doc(P('akses/roles')).set({ uHost: 'bendahara', uBen: 'host', label: {} }));
  await assertFails(db.doc(P('cfg/bayar')).set({ dompet: 'DANA', nomor: '0812345678' }));
  await assertFails(db.doc(P('cfg/fitur')).set({ kas: true, iuran: true }));
});
test('Bendahara boleh mengubah nominal kas (cfg/main) termasuk tipeAnggota', async () => {
  await assertSucceeds(ctx('uBen').doc(P('cfg/main')).set({ base: 15000, naik: [], periode: 'bulan', tipeAnggota: 'kelompok' }));
});
test('Host mengatur cara bayar dan fitur; mengangkat Bendahara baru', async () => {
  const db = ctx('uHost');
  await assertSucceeds(db.doc(P('cfg/bayar')).set({ dompet: 'DANA', nomor: '0812345678' }));
  await assertSucceeds(db.doc(P('cfg/fitur')).set({ kas: true, iuran: true }));
  await assertSucceeds(db.doc(P('akses/roles')).set({ uHost: 'host', uBen: 'bendahara', uBaru: 'bendahara', label: { uBaru: 'Baru' } }));
});
test('anggota kelompok: members dengan field jumlah diterima (whitelist diperbaiki)', async () => {
  await assertSucceeds(ctx('uHost').doc(P('members/mG')).set({ nama: 'Kel 1', nim: '', mulai: '2026-01', aktif: true, ts: 1, jumlah: [{ dari: '2026-01', n: 4 }] }));
  await assertFails(ctx('uHost').doc(P('members/mG2')).set({ nama: 'Kel', mulai: '2026-01', aktif: true, ts: 1, sembarang: 1 }));
});
test('Host menghapus data kas, tetapi iuran yang ditutup mengunci Bendahara', async () => {
  await seed(async (db) => {
    await db.doc(P('iur/ic')).set({ nama: 'Tutup', per: 1, tutup: true, ts: 1 });
    await db.doc(P('ipay/ic1')).set({ iid: 'ic', mid: 'm1', tgl: '2026-12-14', jumlah: 1, ts: 1 });
  });
  await assertFails(ctx('uBen').doc(P('ipay/ic1')).delete());
  await assertSucceeds(ctx('uHost').doc(P('ipay/ic1')).delete());
});

// ---------------------------------------------------------------- Riwayat
test('riwayat: pengurus wajib menyertakan uid sendiri', async () => {
  const l = (o = {}) => Object.assign({ ts: 1, aksi: 'Uji', ket: 'ket', uid: 'uBen' }, o);
  await assertSucceeds(ctx('uBen').doc(P('log/n1')).set(l()));
  await assertFails(ctx('uBen').doc(P('log/n2')).set(l({ uid: 'uHost' })));
  const tanpa = l(); delete tanpa.uid;
  await assertFails(ctx('uBen').doc(P('log/n3')).set(tanpa));
});
test('riwayat tidak bisa diubah atau dihapus pengurus; anggota tidak bisa menulis', async () => {
  await assertFails(ctx('uHost').doc(P('log/l1')).update({ ket: 'ubah' }));
  await assertFails(ctx('uHost').doc(P('log/l1')).delete());
  await assertFails(ctx('uA').doc(P('log/n4')).set({ ts: 1, aksi: 'a', ket: 'k', uid: 'uA' }));
});

// ---------------------------------------------------------------- Dev dan audit (keputusan E)
test('Dev: membaca daftar semua room, data tanpa tautan, dan jejak audit', async () => {
  const db = ctx(DEV);
  await assertSucceeds(db.collection('groups').get());
  await assertSucceeds(db.collection(P('members')).get());
  await assertSucceeds(db.collection(P('akun')).get());
  await assertSucceeds(db.collection(P('klaim')).get());
  await assertSucceeds(db.doc(P('akses/roles')).get());
  await assertSucceeds(db.collection('audit').get());
});
test('Dev: menulis audit, tidak bisa mengubah/menghapus audit', async () => {
  const db = ctx(DEV);
  await assertSucceeds(db.doc('audit/a1').set({ ts: 1, kode: K, nama: 'x', aksi: 'uji', ket: '' }));
  await assertFails(db.doc('audit/a1').update({ ket: 'x' }));
  await assertFails(db.doc('audit/a1').delete());
});
test('non-Dev tidak bisa membaca/menulis audit', async () => {
  await assertFails(ctx('uHost').collection('audit').get());
  await assertFails(ctx('uHost').doc('audit/a2').set({ ts: 1, kode: K, nama: 'x', aksi: 'uji', ket: '' }));
});
test('Dev: mencatat pembayaran siapa pun dan mengurus klaim, akun, tautan, riwayat', async () => {
  const db = ctx(DEV);
  await assertSucceeds(db.doc(P('pay/dv1')).set(payDoc('mHost')));
  await seedKlaim('uA', 'm1');
  await assertSucceeds(db.doc(P('klaim/m1')).delete());
  await assertSucceeds(db.doc(P('akun/uP')).delete());
  await assertSucceeds(db.doc(P('tautMid/m1')).delete());
  await assertSucceeds(db.doc(P('log/l1')).delete());
});

// ---------------------------------------------------------------- Penghapusan room: Rules BUKAN penghapusan rekursif
const SUBKOLEKSI = ['members', 'pay', 'exp', 'log', 'cfg', 'iur', 'ipay', 'iexp', 'akun', 'tautMid', 'klaim', 'klaimArsip'];
async function seedIsiPenuh() {
  await seedKlaim('uA', 'm1');
  await seed(async (db) => {
    await db.doc(P('klaimArsip/a-m2-s0002')).set(arsipDoc('m2', 'uB2', 'uHost', 'ditolak', { foto: true }));
    await db.doc(P('klaimArsip/a-m2-s0002/bukti/foto')).set(FOTO);
    await db.doc('audit/a1').set({ ts: 1, kode: K, nama: 'x', aksi: 'uji', ket: '' });
  });
}
// membersihkan room memakai klien + Rules: hanya contoh bahwa Dev DIIZINKAN; di produksi pakai penghapusan rekursif
async function bersihkanLewatRules(db, kode) {
  const dasar = (s) => `groups/${kode}/${s}`;
  for (const induk of ['klaim', 'klaimArsip']) {
    const snap = await assertSucceeds(db.collection(dasar(induk)).get());
    for (const d of snap.docs) {
      const anak = await assertSucceeds(db.collection(`${d.ref.path}/bukti`).get());
      for (const x of anak.docs) await assertSucceeds(x.ref.delete());
      await assertSucceeds(d.ref.delete());
    }
  }
  for (const col of SUBKOLEKSI.filter((c) => c !== 'klaim' && c !== 'klaimArsip')) {
    const snap = await assertSucceeds(db.collection(dasar(col)).get());
    for (const d of snap.docs) await assertSucceeds(d.ref.delete());
  }
  await assertSucceeds(db.doc(dasar('akses/roles')).delete());
  await assertSucceeds(db.doc(dasar('akses/pembuat')).delete());
  await assertSucceeds(db.doc(`groups/${kode}`).delete());
}
test('Dev menghapus dokumen room: subkoleksi TIDAK ikut terhapus (tes ini bukan bukti room terhapus seluruhnya)', async () => {
  await seedIsiPenuh();
  await assertSucceeds(ctx(DEV).doc(`groups/${K}`).delete());
  await seed(async (db) => {
    assert.equal((await db.doc(`groups/${K}`).get()).exists, false);
    assert.equal((await db.doc(P('members/m1')).get()).exists, true);
    assert.equal((await db.doc(P('akses/roles')).get()).exists, true);
    assert.equal((await db.doc(P('klaim/m1/bukti/foto')).get()).exists, true);
    assert.equal((await db.doc(P('klaimArsip/a-m2-s0002/bukti/foto')).get()).exists, true);
  });
});
test('Dev boleh menghapus setiap dokumen turunan lewat Rules; audit tetap utuh dan tetap terlindungi', async () => {
  await seedIsiPenuh();
  await bersihkanLewatRules(ctx(DEV), K);
  await seed(async (db) => {
    for (const col of SUBKOLEKSI) assert.equal((await db.collection(P(col)).get()).size, 0, 'sisa di ' + col);
    assert.equal((await db.collection(P('klaim/m1/bukti')).get()).size, 0);
    assert.equal((await db.collection(P('klaimArsip/a-m2-s0002/bukti')).get()).size, 0);
    assert.equal((await db.doc(P('akses/roles')).get()).exists, false);
    assert.equal((await db.doc(P('akses/pembuat')).get()).exists, false);
    assert.equal((await db.doc('audit/a1').get()).exists, true);
  });
  await assertSucceeds(ctx(DEV).doc('audit/a1').get());
  await assertFails(ctx('uHost').doc('audit/a1').get());
  await assertFails(ctx(DEV).doc('audit/a1').delete());
});
test('Dev tetap berfungsi setelah dokumen peran dan room terhapus; non-Dev tidak', async () => {
  await seedIsiPenuh();
  const db = ctx(DEV);
  await assertSucceeds(db.doc(P('akses/roles')).delete());
  await assertSucceeds(db.doc(`groups/${K}`).delete());
  await assertSucceeds(db.collection(P('members')).get());
  await assertSucceeds(db.doc(P('members/m4')).delete());
  await assertSucceeds(db.doc(P('klaim/m1/bukti/foto')).delete());
  await assertSucceeds(db.doc(P('klaim/m1')).delete());
  await assertSucceeds(db.doc('audit/a2').set({ ts: 2, kode: K, nama: 'x', aksi: 'uji', ket: '' }));
  // data yatim: akun masih 'terverifikasi', tetapi room sudah tiada, jadi tidak ada hak baca maupun tulis non-Dev
  await assertFails(ctx('uU').collection(P('members')).get());
  await assertFails(ctx('uHost').collection(P('members')).get());
  await assertFails(ctx('uA').collection(P('members')).get());
  await assertFails(ctx('uHost').doc(P('members/m3')).delete());
  await assertFails(ctx('uHost').doc(P('pay/zz1')).set(payDoc('m2')));
});
test('room dihapus tetapi dokumen peran masih tertinggal: Host dan Bendahara kehilangan hak, Dev tetap bisa', async () => {
  await seedIsiPenuh();
  await assertSucceeds(ctx(DEV).doc(`groups/${K}`).delete());
  await assertFails(ctx('uHost').doc(P('exp/y1')).set({ tgl: '2026-12-14', ket: 'x', jumlah: 5, kind: 'keluar', ts: 1 }));
  await assertFails(ctx('uBen').doc(P('exp/y2')).set({ tgl: '2026-12-14', ket: 'x', jumlah: 5, kind: 'keluar', ts: 1 }));
  await assertFails(ctx('uHost').doc(P('akses/roles')).set({ uHost: 'host', uBen: 'bendahara', uX: 'bendahara', label: {} }));
  await assertFails(ctx('uBen').collection(P('klaim')).get());
  await assertSucceeds(ctx(DEV).collection(P('members')).get());
  await assertSucceeds(ctx(DEV).doc(P('exp/y3')).set({ tgl: '2026-12-14', ket: 'x', jumlah: 5, kind: 'keluar', ts: 1 }));
});
test('Dev: menulis riwayat tanpa uid (pemulihan cadangan) diizinkan', async () => {
  await assertSucceeds(ctx(DEV).doc(P('log/dv2')).set({ ts: 1, aksi: 'Pulih', ket: 'x' }));
});
test('Host biasa tidak bisa menghapus room atau melihat daftar semua room', async () => {
  await assertFails(ctx('uHost').doc(`groups/${K}`).delete());
  await assertFails(ctx('uHost').collection('groups').get());
});

// ---- Kode Anggota (pengganti istilah NIM): format bebas, bisa diisi acak oleh sistem lalu dipakai untuk penautan ----
async function bacaDokumen(path) {
  let d;
  await env.withSecurityRulesDisabled(async (c) => { const s = await c.firestore().doc(path).get(); d = s.exists ? s.data() : null; });
  return d;
}
test('Kode Anggota berformat bebas: huruf, angka, campuran, dan pendek diterima; lebih dari 30 karakter ditolak', async () => {
  const h = ctx('uHost');
  for (const [id, kode] of [['m1', 'AB'], ['m2', 'KT7M4'], ['m3', '12'], ['m4', 'x'.repeat(30)]]) {
    await assertSucceeds(h.doc(P('members/' + id)).update({ nim: kode }));
  }
  await assertFails(h.doc(P('members/m3')).update({ nim: 'x'.repeat(31) }));
  await assertFails(h.doc(P('members/m3')).update({ nim: 123 }));   // harus string
});
test('isi kode kosong seperti aplikasi: update nim lewat batch oleh Host dan Bendahara, field lain tetap; anggota biasa ditolak', async () => {
  await seed(async (db) => { for (const id of ['m3', 'm4']) await db.doc(P('members/' + id)).update({ nim: '' }); });
  for (const [u, id, kode] of [['uHost', 'm3', 'Q7K2M'], ['uBen', 'm4', 'R8T3N']]) {
    const db = ctx(u), b = db.batch();
    b.update(db.doc(P('members/' + id)), { nim: kode });
    await assertSucceeds(b.commit());
    const d = await bacaDokumen(P('members/' + id));
    assert.equal(d.nim, kode);
    assert.equal(d.aktif, true);
    assert.equal(d.mulai, '2026-01');
  }
  await assertFails(ctx('uA').doc(P('members/m3')).update({ nim: 'ZZZZZ' }));
  await assertFails(ctx('uP').doc(P('members/m3')).update({ nim: 'ZZZZZ' }));
});
test('isi kode kosong untuk 400 anggota dalam satu batch lolos (batas panggilan akses dokumen Rules)', async () => {
  await seed(async (db) => {
    for (let a = 0; a < 400; a += 200) {
      const b = db.batch();
      for (let i = a; i < a + 200; i++) b.set(db.doc(P('members/bulk' + i)), Object.assign(member('Bulk ' + i), { nim: '' }));
      await b.commit();
    }
  });
  const h = ctx('uHost'), b = h.batch();
  for (let i = 0; i < 400; i++) b.update(h.doc(P('members/bulk' + i)), { nim: String(10000 + i) });
  await assertSucceeds(b.commit());
  assert.equal((await bacaDokumen(P('members/bulk399'))).nim, '10399');
});
test('penautan dengan Kode Anggota huruf-angka: cocok persis disetujui; beda huruf besar/kecil dan ajuan kosong ditolak', async () => {
  await seed(async (db) => {
    await db.doc(P('members/m3')).update({ nim: 'KT7M4' });
    await db.doc(P('akun/uP')).set(akunMenunggu('uP', 'KT7M4'));
  });
  const h = ctx('uHost');
  const setuju = (nim) => { const b = h.batch(); b.set(h.doc(P('akun/uP')), Object.assign(akunV('uP', 'm3', 'uHost'), { nim })); b.set(h.doc(P('tautMid/m3')), { uid: 'uP', ts: 1, oleh: 'uHost' }); return b.commit(); };
  await assertFails(setuju('kt7m4'));
  await assertSucceeds(setuju('KT7M4'));
  await assertFails(ctx('uQ').doc(P('akun/uQ')).set(akunMenunggu('uQ', '')));   // ajuan tanpa kode tetap ditolak
});
test('anggota ber-kode kosong baru bisa ditautkan setelah Host mengisi kodenya (alur kode acak)', async () => {
  await seed(async (db) => {
    await db.doc(P('members/mK')).set(Object.assign(member('Kel 1'), { nim: '' }));
    await db.doc(P('akun/uP')).set(akunMenunggu('uP', 'Q7K2M'));
  });
  const h = ctx('uHost');
  const setuju = () => { const b = h.batch(); b.set(h.doc(P('akun/uP')), Object.assign(akunV('uP', 'mK', 'uHost'), { nim: 'Q7K2M' })); b.set(h.doc(P('tautMid/mK')), { uid: 'uP', ts: 1, oleh: 'uHost' }); return b.commit(); };
  await assertFails(setuju());                                              // kode anggota masih kosong
  await assertSucceeds(h.doc(P('members/mK')).update({ nim: 'Q7K2M' }));   // Host mengisi kode acak
  await assertSucceeds(setuju());
});
test('mengubah kode anggota yang sudah tertaut diizinkan dan tidak memutus tautan', async () => {
  await assertSucceeds(ctx('uHost').doc(P('members/m1')).update({ nim: 'BARU1' }));
  assert.equal((await bacaDokumen(P('tautMid/m1'))).uid, 'uA');
  await assertSucceeds(ctx('uA').doc(P('members/m1')).get());
});
test('anggota kelompok berkode: nim dan jumlah orang sekaligus diterima; kode kelompok yang kosong diisi lalu bisa ditautkan', async () => {
  const h = ctx('uHost');
  await assertSucceeds(h.doc(P('members/mKel')).set({ nama: 'Kelas A', nim: 'K7M2', mulai: '2026-01', aktif: true, ts: 1, jumlah: [{ dari: '2026-01', n: 30 }] }));
  await seed(async (db) => {
    await db.doc(P('members/mKel2')).set({ nama: 'Kelas B', nim: '', mulai: '2026-01', aktif: true, ts: 1, jumlah: [{ dari: '2026-01', n: 25 }] });
    await db.doc(P('akun/uP')).set(akunMenunggu('uP', 'R8T3N'));
  });
  const setuju = () => { const b = h.batch(); b.set(h.doc(P('akun/uP')), Object.assign(akunV('uP', 'mKel2', 'uHost'), { nim: 'R8T3N' })); b.set(h.doc(P('tautMid/mKel2')), { uid: 'uP', ts: 1, oleh: 'uHost' }); return b.commit(); };
  await assertFails(setuju());
  await assertSucceeds(h.doc(P('members/mKel2')).update({ nim: 'R8T3N' }));
  await assertSucceeds(setuju());
  assert.equal((await bacaDokumen(P('members/mKel2'))).jumlah[0].n, 25);
});

// ---- Idempotensi pencatatan (opId): ID dokumen data, log, dan audit diturunkan dari opId ----
// Asumsi desain yang dibuktikan di sini (tanpa mengubah Rules): (1) format ID turunan opId lolos idSah; (2) log hanya boleh DIBUAT, sehingga
// batch kedua dengan ID log yang sama ditolak SELURUHNYA (atomik) dan tidak mengubah dokumen data; (3) pengurus tidak bisa menghapus log
// (jadi "log ada, data tidak ada" berarti pernah tercatat lalu dihapus); (4) KETERBATASAN yang diterima: Dev memang bisa menghapus log.
const OP = '0123456789abcdef0123456789abcdef';
const OP2 = 'fedcba9876543210fedcba9876543210';
const tgl = '2026-12-14';
const DOKOP = {
  pay: ['p-', { mid: 'm1', tgl, jumlah: 10000, ts: 1 }],
  exp: ['x-', { tgl, ket: 'Fotokopi', jumlah: 5000, kind: 'keluar', ts: 1 }],
  ipay: ['ip-', { iid: 'i1', mid: 'm1', tgl, jumlah: 10000, ts: 1 }],
  iexp: ['ix-', { iid: 'i1', tgl, ket: 'Cetak toga', jumlah: 5000, ts: 1 }],
};
const logOp = (uid, o = {}) => Object.assign({ ts: 1700000000000, aksi: 'Catat kas', ket: 'Andi Rp10.000 tgl 2026-12-14', kat: 'keuangan', uid }, o);
const batchOp = (db, col, op, uid, ubah = {}, audit = false) => {
  const [pre, data] = DOKOP[col], b = db.batch();
  b.set(db.doc(P(col + '/' + pre + op)), Object.assign({}, data, ubah));
  b.set(db.doc(P('log/l-' + op)), logOp(uid));
  if (audit) b.set(db.doc('audit/a-' + op), { ts: 1, kode: K, nama: 'Room Uji', aksi: 'Catat kas', ket: 'x' });
  return b;
};

test('idempotensi: batch data + log ber-ID turunan opId diterima untuk pay, exp, ipay, iexp (Bendahara dan Host)', async () => {
  for (const [col, u] of [['pay', 'uBen'], ['exp', 'uBen'], ['ipay', 'uHost'], ['iexp', 'uHost']]) {
    await assertSucceeds(batchOp(ctx(u), col, OP, u).commit());
    assert.equal((await bacaDokumen(P(col + '/' + DOKOP[col][0] + OP))).jumlah, DOKOP[col][1].jumlah);
    assert.equal((await bacaDokumen(P('log/l-' + OP))).uid, u);
    await seed(async (db) => { await db.doc(P('log/l-' + OP)).delete(); });   // log dilepas hanya agar kolom berikutnya memakai opId yang sama
  }
});

test('idempotensi: batch kedua dengan ID log yang sama DITOLAK seluruhnya dan dokumen data tidak berubah (atomik)', async () => {
  for (const col of ['pay', 'exp', 'ipay', 'iexp']) {
    const db = ctx('uBen'), pre = DOKOP[col][0];
    await assertSucceeds(batchOp(db, col, OP, 'uBen').commit());
    const asli = await bacaDokumen(P(col + '/' + pre + OP));
    await assertFails(batchOp(db, col, OP, 'uBen').commit());                       // pengiriman ulang persis sama
    await assertFails(batchOp(db, col, OP, 'uBen', { jumlah: 99999 }).commit());   // pengiriman ulang dengan isi berbeda
    assert.deepEqual(await bacaDokumen(P(col + '/' + pre + OP)), asli);
    await seed(async (s) => { await s.doc(P(col + '/' + pre + OP)).delete(); await s.doc(P('log/l-' + OP)).delete(); });
  }
});

test('idempotensi: data yang sudah dihapus pengurus TIDAK hidup lagi lewat pengiriman ulang (log masih ada)', async () => {
  const db = ctx('uBen');
  await assertSucceeds(batchOp(db, 'pay', OP, 'uBen').commit());
  await assertSucceeds(ctx('uHost').doc(P('pay/p-' + OP)).delete());          // pengurus menghapus transaksinya
  assert.equal(await bacaDokumen(P('pay/p-' + OP)), null);
  assert.notEqual(await bacaDokumen(P('log/l-' + OP)), null);                  // log tetap ada
  await assertFails(batchOp(db, 'pay', OP, 'uBen').commit());
  assert.equal(await bacaDokumen(P('pay/p-' + OP)), null);                    // tidak hidup kembali
});

test('idempotensi: opId berbeda dengan isi identik adalah dua transaksi sah yang berdiri sendiri', async () => {
  const db = ctx('uBen');
  await assertSucceeds(batchOp(db, 'pay', OP, 'uBen').commit());
  await assertSucceeds(batchOp(db, 'pay', OP2, 'uBen').commit());
  assert.notEqual(await bacaDokumen(P('pay/p-' + OP)), null);
  assert.notEqual(await bacaDokumen(P('pay/p-' + OP2)), null);
});

test('idempotensi: log hanya-buat: tidak ada yang bisa update; Host dan Bendahara tidak bisa hapus; Dev BISA hapus (keterbatasan yang diterima)', async () => {
  await assertSucceeds(batchOp(ctx('uBen'), 'pay', OP, 'uBen').commit());
  const ref = (u) => ctx(u).doc(P('log/l-' + OP));
  for (const u of ['uBen', 'uHost', DEV]) await assertFails(ref(u).update({ ket: 'diubah' }));
  for (const u of ['uBen', 'uHost', 'uA']) await assertFails(ref(u).delete());
  await assertSucceeds(ref(DEV).delete());   // KETERBATASAN: hapusData mengizinkan Dev menghapus log; dicatat sebagai risiko residual, bukan diubah
  assert.equal(await bacaDokumen(P('log/l-' + OP)), null);
});

test('idempotensi: anggota biasa tidak bisa membuat data maupun log ber-ID turunan opId', async () => {
  await assertFails(batchOp(ctx('uA'), 'pay', OP, 'uA').commit());
  assert.equal(await bacaDokumen(P('pay/p-' + OP)), null);
  assert.equal(await bacaDokumen(P('log/l-' + OP)), null);
});

test('idempotensi: audit Dev ber-ID turunan opId: batch data + log + audit atomik; batch ulang ditolak dan audit tidak berubah; audit tidak bisa diubah atau dihapus', async () => {
  const dev = ctx(DEV);
  await assertSucceeds(batchOp(dev, 'pay', OP, DEV, {}, true).commit());
  const auditAsli = await bacaDokumen('audit/a-' + OP);
  assert.notEqual(auditAsli, null);
  await assertFails(batchOp(dev, 'pay', OP, DEV, { jumlah: 77777 }, true).commit());
  assert.deepEqual(await bacaDokumen('audit/a-' + OP), auditAsli);
  assert.equal((await bacaDokumen(P('pay/p-' + OP))).jumlah, 10000);
  await assertFails(dev.doc('audit/a-' + OP).update({ ket: 'diubah' }));
  await assertFails(dev.doc('audit/a-' + OP).delete());
  await assertFails(ctx('uBen').doc('audit/a-' + OP2).set({ ts: 1, kode: K, nama: 'x', aksi: 'x', ket: 'x' }));   // bukan Dev
});

test('idempotensi: batas ID: 64 karakter diterima, 65 karakter dan karakter di luar set ditolak (data dan log)', async () => {
  const db = ctx('uBen'), d = DOKOP.pay[1];
  const buat = (idD, idL) => { const b = db.batch(); b.set(db.doc(P('pay/' + idD)), d); b.set(db.doc(P('log/' + idL)), logOp('uBen')); return b.commit(); };
  await assertSucceeds(buat('p-' + 'a'.repeat(62), 'l-' + 'a'.repeat(62)));
  await assertFails(buat('p-' + 'b'.repeat(63), 'l-' + 'b'.repeat(62)));      // data 65
  await assertFails(buat('p-' + 'c'.repeat(62), 'l-' + 'c'.repeat(63)));      // log 65
  await assertFails(buat('p-' + 'd'.repeat(10) + ':x', 'l-' + 'd'.repeat(10)));   // karakter ':' tidak diizinkan idSah
  await assertSucceeds(buat('p-' + OP, 'l-' + OP));                             // bentuk yang dipakai aplikasi (34 karakter)
});

// ---------------------------------------------------------------- A2: jalan keluar Host tunggal yang belum tertaut
test('A2: Host tunggal belum tertaut mengangkat Bendahara, lalu Bendahara menyetujui ajuan Host', async () => {
  await seed(async (db) => {
    await db.doc(P('akses/roles')).set({ uHost: 'host', label: {} });
    await db.doc(P('akun/uHost')).delete();
    await db.doc(P('tautMid/mHost')).delete();
    await db.doc(P('akun/uBen')).delete();
    await db.doc(P('tautMid/mBen')).delete();
  });
  const host = ctx('uHost');
  await assertSucceeds(host.doc(P('akun/uHost')).set(akunMenunggu('uHost', '1')));
  const setuju = (db, oleh) => {
    const b = db.batch();
    b.set(db.doc(P('akun/uHost')), Object.assign(akunMenunggu('uHost', '1'), { status: 'terverifikasi', mid: 'mHost', oleh }));
    b.set(db.doc(P('tautMid/mHost')), { uid: 'uHost', ts: 1, oleh });
    return b.commit();
  };
  await assertFails(setuju(host, 'uHost'));   // sendirian: tidak bisa menyetujui ajuan sendiri
  await assertSucceeds(host.doc(P('akses/roles')).set({ uHost: 'host', uBen: 'bendahara', label: {} }));
  await assertSucceeds(setuju(ctx('uBen'), 'uBen'));
});

// ---------------------------------------------------------------- Atribusi pelaku (logPelaku)
const firebase = require('firebase/compat/app');
require('firebase/compat/firestore');
const jam = () => firebase.firestore.FieldValue.serverTimestamp();
const menitLalu = (n) => firebase.firestore.Timestamp.fromMillis(Date.now() - n * 60000);
const isiLog = (uid, o = {}) => Object.assign({ ts: 1, aksi: 'Catat kas', ket: 'k', uid, srv: jam() }, o);
const atr = (uid, peran, o = {}) => Object.assign({ uid, peran, srv: jam() }, o);
const atrBen = (o = {}) => atr('uBen', 'bendahara', Object.assign({ mid: 'mBen', nama: 'Bendahara' }, o));
const tulisLog = (uid, id, o) => ctx(uid).doc(P('log/' + id)).set(isiLog(uid, o));
const tulisAtr = (uid, id, d) => ctx(uid).doc(P('logPelaku/' + id)).set(d);
const tanamLog = (id, data) => seed(async (db) => { await db.doc(P('log/' + id)).set(data); });

test('log: srv boleh tidak ada (aplikasi lama), tetapi bila ada harus jam server', async () => {
  const tanpa = isiLog('uBen'); delete tanpa.srv;
  await assertSucceeds(ctx('uBen').doc(P('log/s0')).set(tanpa));
  await assertSucceeds(tulisLog('uBen', 's1'));
  await assertFails(tulisLog('uBen', 's2', { srv: menitLalu(1) }));
  await assertFails(tulisLog('uBen', 's3', { srv: 123 }));
});

test('logPelaku: pengurus mengatribusi log miliknya yang baru, hanya sesudah log tersimpan (bukan satu batch)', async () => {
  await assertSucceeds(tulisLog('uBen', 'a1'));
  await assertSucceeds(tulisAtr('uBen', 'a1', atrBen()));
  const db = ctx('uHost'), b = db.batch();
  b.set(db.doc(P('log/a2')), isiLog('uHost'));
  b.set(db.doc(P('logPelaku/a2')), atr('uHost', 'host', { mid: 'mHost', nama: 'Host' }));
  await assertFails(b.commit());                                               // Rules memakai get(): atribusi tidak boleh digabung dengan transaksi
  await assertSucceeds(tulisLog('uHost', 'a2'));
  await assertSucceeds(tulisAtr('uHost', 'a2', atr('uHost', 'host', { mid: 'mHost', nama: 'Host' })));
  await assertSucceeds(tulisLog('uBen', 'a3'));
  await assertSucceeds(tulisAtr('uBen', 'a3', atr('uBen', 'bendahara')));   // tanpa mid/nama (pengurus belum tertaut)
  await seed(async (s) => { await s.doc(P('akun/uBen')).delete(); });          // pengurus belum tertaut
  await assertSucceeds(tulisLog('uBen', 'a4'));
  await assertFails(tulisAtr('uBen', 'a4', atrBen()));
  await assertSucceeds(tulisAtr('uBen', 'a4', atr('uBen', 'bendahara')));
});

test('logPelaku: peran, uid, mid, nama, jam, dan field tambahan tidak bisa dikarang', async () => {
  await assertSucceeds(tulisLog('uBen', 'b1'));
  for (const d of [
    atrBen({ peran: 'host' }), atrBen({ peran: '' }), atrBen({ uid: 'uHost' }), atrBen({ mid: 'm1', nama: 'Andi' }), atrBen({ nama: 'Host' }),
    atrBen({ srv: menitLalu(1) }), atrBen({ srv: 5 }), atrBen({ email: 'x@y.z' }), atr('uBen', 'bendahara', { nama: 'Bendahara' }), atr('uBen', 'bendahara', { mid: 'mBen' }),
  ]) await assertFails(tulisAtr('uBen', 'b1', d));
  await assertSucceeds(tulisAtr('uBen', 'b1', atrBen()));
});

test('logPelaku: tidak bisa ditempel ke log orang lain, log lama, log tanpa jam server, atau log yang tidak ada', async () => {
  await assertSucceeds(tulisLog('uHost', 'c1'));
  await assertFails(tulisAtr('uBen', 'c1', atrBen()));                                        // log orang lain
  await tanamLog('c2', isiLog('uBen', { srv: menitLalu(6) }));
  await assertFails(tulisAtr('uBen', 'c2', atrBen()));                                        // lebih dari 5 menit
  await tanamLog('c3', { ts: Date.now(), aksi: 'x', ket: 'y', uid: 'uBen' });
  await assertFails(tulisAtr('uBen', 'c3', atrBen()));                                        // log lama tanpa srv
  await assertFails(tulisAtr('uBen', 'tidakada', atrBen()));
});

test('logPelaku: hanya pengurus; anggota, orang luar, dan Dev tanpa peran ditolak', async () => {
  await tanamLog('d1', isiLog('uA', { srv: menitLalu(0) }));
  await assertFails(tulisAtr('uA', 'd1', atr('uA', 'bendahara')));
  await tanamLog('d2', isiLog(DEV, { srv: menitLalu(0) }));
  await assertFails(tulisAtr(DEV, 'd2', atr(DEV, 'host')));
  await assertFails(tulisAtr(DEV, 'd2', atr(DEV, '')));
});

test('logPelaku: tidak bisa diubah, ditimpa, atau dihapus pengurus; dibaca anggota; dihapus Dev', async () => {
  await assertSucceeds(tulisLog('uBen', 'e1'));
  await assertSucceeds(tulisAtr('uBen', 'e1', atrBen()));
  await assertFails(tulisAtr('uBen', 'e1', atrBen()));
  await assertFails(ctx('uBen').doc(P('logPelaku/e1')).update({ peran: 'host' }));
  await assertFails(ctx(DEV).doc(P('logPelaku/e1')).update({ peran: 'host' }));
  await assertFails(ctx('uHost').doc(P('logPelaku/e1')).delete());
  await assertSucceeds(ctx('uA').doc(P('logPelaku/e1')).get());
  await assertSucceeds(ctx('uA').collection(P('logPelaku')).orderBy('srv', 'desc').limit(200).get());
  await assertFails(anon().doc(P('logPelaku/e1')).get());
  await assertSucceeds(ctx(DEV).doc(P('logPelaku/e1')).delete());
});

test('logPelaku ditolak tidak membatalkan transaksi: batch data + log sudah tersimpan', async () => {
  const db = ctx('uBen'), b = db.batch();
  b.set(db.doc(P('pay/tx1')), payDoc('m1'));
  b.set(db.doc(P('log/tx1')), isiLog('uBen'));
  await assertSucceeds(b.commit());
  await assertFails(tulisAtr('uBen', 'tx1', atrBen({ peran: 'host' })));
  await seed(async (s) => {
    assert.equal((await s.doc(P('pay/tx1')).get()).exists, true);
    assert.equal((await s.doc(P('log/tx1')).get()).exists, true);
    assert.equal((await s.doc(P('logPelaku/tx1')).get()).exists, false);
  });
});

test('logPelaku: peran yang berlaku saat tulisan sampai; peran lama ditolak setelah serah terima Host', async () => {
  const db = ctx('uHost'), b = db.batch();
  b.set(db.doc(P('akses/roles')), { uHost: 'bendahara', uBen: 'host', label: {} });
  b.set(db.doc(P('log/f1')), isiLog('uHost'));
  await assertSucceeds(b.commit());
  await assertFails(tulisAtr('uHost', 'f1', atr('uHost', 'host')));
});

test('logPelaku: nama di daftar anggota berubah antara log tercatat dan atribusi diterima: snapshot nama lama ditolak', async () => {
  await assertSucceeds(tulisLog('uBen', 'g1'));
  await seed(async (db) => { await db.doc(P('members/mBen')).update({ nama: 'Nama Baru' }); });
  await assertFails(tulisAtr('uBen', 'g1', atrBen()));                       // bentuk persis yang dikirim aplikasi dari snapshot lama
  await seed(async (db) => { assert.equal((await db.doc(P('logPelaku/g1')).get()).exists, false); assert.equal((await db.doc(P('log/g1')).get()).exists, true); });
});

test('logPelaku: jabatan dan nama berubah sesudah snapshot diambil: kirim ulang boleh mencatat log, atribusi snapshot lama ditolak', async () => {
  await seed(async (db) => {
    await db.doc(P('akses/roles')).set({ uHost: 'bendahara', uBen: 'host', label: {} });
    await db.doc(P('members/mBen')).update({ nama: 'Nama Baru' });
  });
  await assertSucceeds(tulisLog('uBen', 'g2'));
  await assertFails(tulisAtr('uBen', 'g2', atrBen()));
});
