'use strict';
/* TIRUAN: audit-baca-saja.js dijalankan apa adanya dengan Firebase buatan di memori. Menguji logika skrip saja. */
const fs = require('fs');
const path = require('path');
const C = require('../audit-chunk/cek');
const SRC = fs.readFileSync(path.join(__dirname, 'audit-baca-saja.js'), 'utf8');
const PROYEK = 'kas-kelas-b3e65', DEV = 'bjA3cKodmmfTmgh7tjWPdQoLmKb2';

function lingkungan(data, o = {}) {
  const db = new Map(Object.entries(data));
  const c = { path: [], ditagih: 0, dokumen: 0, query: 0, tulis: 0, simpan: 0, app: ['[DEFAULT]'], urutan: [], log: [], server: true };
  const larang = () => { c.tulis++; throw new Error('TULIS'); };
  const gagal = (p) => { if (o.gagal && o.gagal.test(p)) { const e = new Error('Missing permissions for ' + p); e.code = o.kode || 'permission-denied'; throw e; } };
  const baca = (p, s) => { c.path.push(p); c.query++; c.server = c.server && !!s && s.source === 'server'; gagal(p); };
  const snap = (p) => { const d = db.get(p); return { id: p.split('/').pop(), exists: d !== undefined, data: () => (d === undefined ? undefined : JSON.parse(JSON.stringify(d))) }; };
  const kol = (p) => {
    const q = (lim) => ({
      doc: (id) => dok(p + '/' + id), add: larang, limit: (n) => q(n),
      get: async (s) => {
        baca(p, s);
        if (o.sebelum) o.sebelum(p, db);
        const ids = [...db.keys()].filter((x) => x.startsWith(p + '/') && !x.slice(p.length + 1).includes('/')).sort().slice(0, lim);
        c.ditagih += Math.max(1, ids.length); c.dokumen += ids.length; return { docs: ids.map(snap) };
      },
    });
    return q(Infinity);
  };
  const dok = (p) => ({ collection: (n) => kol(p + '/' + n), set: larang, update: larang, delete: larang, get: async (s) => { baca(p, s); if (o.sebelumDok) o.sebelumDok(p, db); c.ditagih += 1; const x = snap(p); c.dokumen += x.exists ? 1 : 0; return x; } });
  const pengguna = o.uid === null ? null : { uid: o.uid || DEV };
  const sesi = {};
  const firebase = {
    app: () => ({ options: { projectId: o.proyek || PROYEK } }),
    initializeApp: (opsi, nama) => { c.app.push(nama); return { nama, delete: async () => { c.app.splice(c.app.indexOf(nama), 1); } }; },
    auth: (app) => (!app ? { currentUser: pengguna } : (sesi[app.nama] = sesi[app.nama] || {
      currentUser: null, setPersistence: async function (m) { c.urutan.push('persist:' + m); }, updateCurrentUser: async function (u) { c.urutan.push('pakai-sesi'); this.currentUser = u; }, signOut: async () => {},
    })),
    firestore: (app) => { if (!app) { c.pakaiInstanceAplikasi = true; } return { collection: kol, batch: larang, runTransaction: larang }; },
  };
  firebase.auth.Auth = { Persistence: { NONE: 'none' } };
  const jebak = new Proxy({}, { get: () => { c.simpan++; throw new Error('PENYIMPANAN'); } });
  const window = {};
  const console_ = { log: (...a) => c.log.push(a.join(' ')) };
  new Function('firebase', 'window', 'console', 'localStorage', 'sessionStorage', 'indexedDB', SRC)(firebase, window, console_, jebak, jebak, jebak);
  return { c, db, audit: window.auditP12 };
}
const lempar = async (fn) => { try { await fn(); return ''; } catch (e) { return e.message; } };

/* Data dengan penanda rahasia yang tidak boleh muncul di keluaran. */
const K = 'KRAHASIA', G = 'groups/' + K, K2 = 'KODEDUA2', G2 = 'groups/' + K2;
const AID = 'a-mRAHASIA1-ABCDEFGHIJ0123456789';
const foto = { data: 'FOTORAHASIA', ts: 1 };
const sehat = (g = G) => ({
  [g]: { nama: 'NAMARAHASIA' }, [g + '/members/mRAHASIA1']: { nama: 'NAMARAHASIA', nim: 'NIMRAHASIA' },
  [g + '/akun/uRAHASIA1']: { uid: 'uRAHASIA1', status: 'terverifikasi', mid: 'mRAHASIA1', email: 'EMAILRAHASIA@x.test', nim: 'NIMRAHASIA' },
  [g + '/tautMid/mRAHASIA1']: { uid: 'uRAHASIA1' },
});
const RAHASIA = /RAHASIA|KODEDUA2/;
const plus = (o, g = G) => Object.assign(sehat(g), o);
const tanpa = (...ks) => { const d = sehat(); ks.forEach((k) => delete d[G + '/' + k]); return d; };
const sekali = (cocok, aksi) => { let sudah = false; return (p, db) => { if (!sudah && cocok.test(p)) { sudah = true; aksi(db); } }; };
const temuan = (h) => h.rooms.flatMap((r) => (r.kejadian || []).flatMap((k) => k.temuan));
const jenis = (h) => temuan(h).map((t) => t.jenis + ':' + t.status).sort().join(' ');
const empat = () => { const d = tanpa('members/mRAHASIA1'); d[G + '/members/m0'] = {}; d[G + '/klaim/m0/bukti/foto'] = foto; const aid = 'a-m0-ABCDEFGHIJ0123456789'; d[G + '/log/' + aid] = {}; d[G + '/klaimArsip/' + aid + '/bukti/foto'] = foto; return d; };

const wajib = [];
const sk = async (nama, fn) => { wajib.push(nama); await C.skenario(nama, fn); };
(async () => {
  await sk('T01 konstanta penjaga sama dengan firestore.rules dan app.js', async () => {
    const baca = (f) => fs.readFileSync(path.resolve(__dirname, '..', f), 'utf8');
    C.periksa('UID Dev = dev() di Rules', baca('firestore.rules').includes(`request.auth.uid == '${DEV}'`) && SRC.includes(`var DEV = '${DEV}'`));
    C.periksa('project ID = FIREBASE_CONFIG', baca('app.js').includes(`projectId: '${PROYEK}'`) && SRC.includes(`var PROYEK = '${PROYEK}'`));
  });
  for (const [nama, o] of [['akun non-Dev', { uid: 'uLain' }], ['belum masuk', { uid: null }], ['project ID salah', { proyek: 'proyek-lain' }]]) {
    await sk(`T02 ${nama}: ditolak sebelum query`, async () => {
      for (const mode of ['satu', 'semua']) {
        const L = lingkungan(sehat(), o);
        const m = await lempar(() => (mode === 'satu' ? L.audit.satuRoom(K) : L.audit.semuaRoom({ setuju: 'SEMUA ROOM' })));
        C.periksa(`${mode}: ditolak`, m.startsWith('DIHENTIKAN'));
        C.periksa(`${mode}: nol query, tidak ada instance tambahan`, L.c.query === 0 && L.c.app.length === 1);
      }
    });
  }
  await sk('T03 memuat berkas tidak membaca apa pun; argumen salah ditolak tanpa query', async () => {
    const L = lingkungan(sehat());
    C.periksa('sesudah ditempel: nol query', L.c.query === 0);
    for (const [n, f] of [['tanpa kode', () => L.audit.satuRoom()], ['kode tidak sah', () => L.audit.satuRoom('a/b')], ['semua tanpa persetujuan', () => L.audit.semuaRoom()], ['persetujuan salah', () => L.audit.semuaRoom({ setuju: 'ya' })], ['batas tidak sah', () => L.audit.satuRoom(K, { batasBaca: 0 })]]) {
      C.periksa(`${n}: ditolak`, (await lempar(f)).startsWith('DIHENTIKAN'));
    }
    C.periksa('tetap nol query', L.c.query === 0);
  });
  await sk('T04 mode satu room hanya membaca room itu; mode semua membaca semuanya', async () => {
    const data = Object.assign(sehat(), sehat(G2));
    let L = lingkungan(data), h = await L.audit.satuRoom(K.toLowerCase());
    C.periksa('satu: lengkap, 1 room, tanpa temuan', h.status === 'lengkap' && h.jumlahRoom === 1 && temuan(h).length === 0);
    C.periksa('satu: semua path di bawah room itu, daftar room tidak dibaca', L.c.path.every((p) => p === G || p.startsWith(G + '/')));
    L = lingkungan(data); h = await L.audit.semuaRoom({ setuju: 'SEMUA ROOM' });
    C.periksa('semua: lengkap, 2 room', h.status === 'lengkap' && h.jumlahRoom === 2 && h.rooms.length === 2 && L.c.path[0] === 'groups');
  });
  await sk('T05 orphan yang dulu terdeteksi tetap terdeteksi', async () => {
    const h = await lingkungan(empat()).audit.satuRoom(K);
    C.periksa('empat jenis terkonfirmasi', jenis(h) === 'akun-tanpa-anggota:terkonfirmasi bukti-arsip-tanpa-induk:terkonfirmasi bukti-klaim-tanpa-induk:terkonfirmasi tautMid-tanpa-anggota:terkonfirmasi');
    C.periksa('lengkap dan menyatakan ADA TEMUAN', h.status === 'lengkap' && h.kesimpulan.startsWith('ADA TEMUAN'));
  });
  await sk('T06 pengelompokan: satu anggota terhapus = satu kejadian', async () => {
    const h = await lingkungan(tanpa('members/mRAHASIA1')).audit.satuRoom(K), k = h.rooms[0].kejadian;
    C.periksa('1 kejadian berisi 2 temuan, memuat label anggota dan akun', k.length === 1 && k[0].temuan.length === 2 && k[0].anggota.length === 1 && k[0].akun.length === 1 && h.kejadianTerkonfirmasi === 1);
    const h2 = await lingkungan(empat()).audit.satuRoom(K);
    C.periksa('dua anggota bermasalah = dua kejadian', h2.rooms[0].kejadian.length === 2);
  });
  await sk('T07 klaim tanpa anggota', async () => {
    const d = plus({ [G + '/klaim/mHILANG']: { uid: 'uX', aid: 'a-mHILANG-ABCDEFGHIJ0123456789' } });
    const h = await lingkungan(d).audit.satuRoom(K);
    C.periksa('terdeteksi terkonfirmasi', jenis(h) === 'klaim-tanpa-anggota:terkonfirmasi');
  });
  await sk('T08 bukti arsip yatim pada aid klaim yang masih menunggu', async () => {
    const d = plus({ [G + '/klaim/mRAHASIA1']: { uid: 'uRAHASIA1', aid: AID }, [G + '/klaimArsip/' + AID + '/bukti/foto']: foto });
    const h = await lingkungan(d).audit.satuRoom(K);
    C.periksa('terdeteksi terkonfirmasi', jenis(h) === 'bukti-arsip-tanpa-induk:terkonfirmasi');
    const L = lingkungan(plus({ [G + '/klaim/mRAHASIA1']: { uid: 'uRAHASIA1', aid: AID } }));
    const s = await L.audit.satuRoom(K);
    C.periksa('pembanding tanpa bukti: nihil, tambahan tepat 1 query bukti arsip', temuan(s).length === 0 && L.c.path.filter((p) => p.includes('/klaimArsip/')).length === 1);
  });
  const balapan = [
    ['klaim baru sesudah daftar klaim dibaca', {}, sekali(/klaim\/mRAHASIA1\/bukti$/, (db) => { db.set(G + '/klaim/mRAHASIA1', { aid: AID }); db.set(G + '/klaim/mRAHASIA1/bukti/foto', foto); })],
    ['klaim diputus sesudah daftar arsip dibaca', {}, sekali(/\/log$/, (db) => { db.set(G + '/klaimArsip/' + AID, {}); db.set(G + '/klaimArsip/' + AID + '/bukti/foto', foto); db.set(G + '/log/' + AID, {}); })],
    ['tautan dicabut sesudah akun dibaca', {}, sekali(/\/tautMid$/, (db) => { db.delete(G + '/tautMid/mRAHASIA1'); db.set(G + '/akun/uRAHASIA1', { status: 'perlu-ulang' }); })],
    ['ajuan disetujui sesudah akun dibaca', { akunAwal: 'menunggu' }, sekali(/\/tautMid$/, (db) => { db.set(G + '/akun/uRAHASIA1', { status: 'terverifikasi', mid: 'mRAHASIA1' }); })],
    ['anggota dan klaim baru sesudah daftar anggota dibaca', {}, sekali(/\/klaim$/, (db) => { db.set(G + '/members/mBARU', {}); db.set(G + '/klaim/mBARU', { uid: 'uB' }); })],
  ];
  for (const [nama, o, aksi] of balapan) {
    await sk(`T09 perubahan selama audit: ${nama}`, async () => {
      const d = sehat(); if (o.akunAwal) d[G + '/akun/uRAHASIA1'] = { status: o.akunAwal };
      const h = await lingkungan(d, { sebelum: aksi }).audit.satuRoom(K);
      C.periksa('ada calon temuan, semuanya tidak_konklusif', temuan(h).length > 0 && temuan(h).every((t) => t.status === 'tidak_konklusif' && t.alasan === 'berubah selama pemeriksaan'));
      C.periksa('tidak dilaporkan sebagai orphan pasti dan tidak dinyatakan bersih', h.kejadianTerkonfirmasi === 0 && h.temuanTidakKonklusif > 0 && h.kesimpulan.startsWith('PERLU DIULANG'));
    });
  }
  await sk('T10 orphan yang diperbaiki pihak lain sebelum baca ulang = tidak_konklusif', async () => {
    const h = await lingkungan(tanpa('members/mRAHASIA1'), { sebelumDok: sekali(/\/members\/mRAHASIA1$/, (db) => db.set(G + '/members/mRAHASIA1', {})) }).audit.satuRoom(K);
    C.periksa('temuan yang menyangkut anggota itu tidak_konklusif', h.kejadianTerkonfirmasi === 0 && h.temuanTidakKonklusif === 2);
  });
  const rusak = [['room', /^groups\/KRAHASIA$/], ['akun', /\/akun$/], ['tautMid', /\/tautMid$/], ['members', /\/members$/], ['klaim', /\/klaim$/], ['klaimArsip', /\/klaimArsip$/], ['log', /\/log$/]];
  for (const [nama, re] of rusak) {
    await sk(`T11 query ${nama} gagal: tidak mungkin lengkap`, async () => {
      const L = lingkungan(tanpa('members/mRAHASIA1'), { gagal: re }), h = await L.audit.satuRoom(K);
      C.periksa('status gagal, room tidak dianggap nihil', h.status === 'gagal' && h.rooms[0].status === 'gagal' && h.rooms[0].kejadian === null && h.rooms[0].gagal[0].tahap === nama);
      C.periksa('kesimpulan tidak menyatakan bersih', h.kesimpulan.startsWith('TIDAK BISA DINYATAKAN BERSIH'));
      C.periksa('pesan galat asli (berisi path) tidak keluar', !RAHASIA.test(JSON.stringify(h) + L.c.log.join()) && !/Missing/.test(JSON.stringify(h)));
    });
  }
  await sk('T12 query bukti atau baca ulang gagal: tidak_lengkap', async () => {
    for (const [nama, re] of [['bukti', /\/bukti$/], ['baca ulang', /\/members\/mRAHASIA1$/]]) {
      const L = lingkungan(tanpa('members/mRAHASIA1'), { gagal: re }), h = await L.audit.satuRoom(K);
      C.periksa(`${nama}: tidak_lengkap dan tidak bersih`, h.status === 'tidak_lengkap' && h.kesimpulan.startsWith('TIDAK BISA'));
      C.periksa(`${nama}: tidak ada path rahasia`, !RAHASIA.test(JSON.stringify(h) + L.c.log.join()));
    }
  });
  await sk('T13 satu room gagal di mode semua; daftar room gagal', async () => {
    const data = Object.assign(sehat(), sehat(G2));
    let h = await lingkungan(data, { gagal: /KODEDUA2\/log$/ }).audit.semuaRoom({ setuju: 'SEMUA ROOM' });
    C.periksa('keseluruhan tidak_lengkap walau room lain nihil', h.status === 'tidak_lengkap' && h.kesimpulan.startsWith('TIDAK BISA') && h.rooms.filter((r) => r.kejadian === null).length === 1);
    h = await lingkungan(data, { gagal: /^groups$/ }).audit.semuaRoom({ setuju: 'SEMUA ROOM' });
    C.periksa('daftar room gagal: status gagal', h.status === 'gagal' && h.gagalDaftarRoom === 'permission-denied' && h.kesimpulan.startsWith('TIDAK BISA'));
    h = await lingkungan(data, { gagal: /\/akun$/, kode: 'Kode Aneh groups/KRAHASIA' }).audit.satuRoom(K);
    C.periksa('kode galat tidak wajar diganti "galat"', h.rooms[0].gagal[0].kode === 'galat');
  });
  await sk('T14 room tidak ada (kode salah ketik) tidak terbaca bersih; room terhapus dengan sisa tetap diperiksa', async () => {
    let h = await lingkungan(sehat()).audit.satuRoom('SALAH123');
    C.periksa('tidak ditemukan = gagal', h.status === 'gagal' && h.rooms[0].status === 'tidak_ditemukan' && h.kesimpulan.startsWith('TIDAK BISA'));
    const d = sehat(); delete d[G];
    h = await lingkungan(d).audit.satuRoom(K);
    C.periksa('dokumen room hilang tetapi isinya diperiksa', h.status === 'lengkap' && h.rooms[0].dokumenRoom === false);
  });
  await sk('T15 penyamaran keluaran', async () => {
    const d = empat(); d[G + '/klaim/mHILANG'] = { uid: 'uRAHASIA9' }; d[G + '/klaim/mRAHASIA1/bukti/IDRAHASIA'] = foto;
    const L = lingkungan(d), h = await L.audit.satuRoom(K), semua = JSON.stringify(h) + L.c.log.join('\n');
    C.periksa('pembanding: ada banyak temuan', temuan(h).length >= 5);
    C.periksa('tidak ada kode room, UID, ID anggota, aid, email, NIM, nama, atau foto', !RAHASIA.test(semua) && !/a-m0-|\bm0\b|uX/.test(semua));
    C.periksa('asli() memetakan label kembali', L.audit.asli('R1') === K && /RAHASIA|m0|HILANG/.test(L.audit.asli(h.rooms[0].kejadian[0].anggota[0])));
    const dua = await lingkungan(Object.assign(tanpa('members/mRAHASIA1'), Object.fromEntries(Object.entries(sehat(G2)).filter(([p]) => !p.includes('/members/'))))).audit.semuaRoom({ setuju: 'SEMUA ROOM' });
    const lbl = dua.rooms.map((r) => r.kejadian[0].anggota[0]);
    C.periksa('ID anggota sama di dua room mendapat label berbeda', lbl.length === 2 && lbl[0] !== lbl[1]);
  });
  await sk('T16 tanpa tulisan, tanpa penyimpanan, instance terpisah tanpa cache disk', async () => {
    const L = lingkungan(empat()), sebelum = JSON.stringify([...L.db]);
    await L.audit.satuRoom(K);
    C.periksa('nol operasi tulis, data tidak berubah', L.c.tulis === 0 && JSON.stringify([...L.db]) === sebelum);
    C.periksa('localStorage/sessionStorage/indexedDB tidak pernah disentuh skrip', L.c.simpan === 0);
    C.periksa('Firestore instance aplikasi tidak dipakai; persistence NONE sebelum memakai sesi', !L.c.pakaiInstanceAplikasi && L.c.urutan.join() === 'persist:none,pakai-sesi');
    C.periksa('instance sementara dihapus sesudah selesai', L.c.app.length === 1);
    C.periksa('semua get memakai source server', L.c.server);
  });
  await sk('T17 batas baca', async () => {
    const L = lingkungan(empat()), h = await L.audit.satuRoom(K, { batasBaca: 4 });
    C.periksa('berhenti: tidak bersih, status bukan lengkap', h.status !== 'lengkap' && h.kesimpulan.startsWith('TIDAK BISA'));
    C.periksa('melewati batas paling banyak 1', L.c.ditagih <= 5 && h.baca.perkiraanBaca <= 5);
    const s = await lingkungan(Object.assign(sehat(), sehat(G2))).audit.semuaRoom({ setuju: 'SEMUA ROOM', batasBaca: 12 });
    C.periksa('mode semua: room tersisa dihitung belum diperiksa', s.status === 'tidak_lengkap' && s.roomBelumDiperiksa + s.rooms.filter((r) => r.status !== 'lengkap').length >= 1);
  });
  await sk('T18 jumlah baca', async () => {
    const d = { [G]: {} };
    for (let i = 0; i < 40; i++) { d[`${G}/members/m${i}`] = {}; d[`${G}/akun/u${i}`] = { status: 'terverifikasi', mid: 'm' + i }; d[`${G}/tautMid/m${i}`] = { uid: 'u' + i }; }
    for (let i = 0; i < 20; i++) { const id = `a-m${i}-ABCDEFGHIJ01234567${String(i).padStart(2, '0')}`; d[`${G}/log/${id}`] = {}; d[`${G}/klaimArsip/${id}`] = {}; }
    for (let i = 20; i < 500; i++) d[`${G}/log/x${i}`] = {};
    let L = lingkungan(d), h = await L.audit.satuRoom(K);
    console.log(`[AMATAN] room contoh sehat: ${JSON.stringify(h.baca)} tiruan: query=${L.c.query} dokumen=${L.c.dokumen} ditagih=${L.c.ditagih}`);
    C.periksa('angka skrip = hitungan tiruan', h.baca.query === L.c.query && h.baca.dokumen === L.c.dokumen && h.baca.perkiraanBaca === L.c.ditagih);
    C.periksa('= 47 query, 641 dokumen, 682 perkiraan baca', h.baca.query === 47 && h.baca.dokumen === 641 && h.baca.perkiraanBaca === 682);
    L = lingkungan(empat()); h = await L.audit.satuRoom(K);
    console.log(`[AMATAN] room dengan 4 temuan: ${JSON.stringify(h.baca)}`);
    C.periksa('termasuk baca ulang: angka skrip = hitungan tiruan', h.baca.query === L.c.query && h.baca.dokumen === L.c.dokumen && h.baca.perkiraanBaca === L.c.ditagih);
  });
  C.tutup('AUDIT (tiruan)', wajib);
})();
