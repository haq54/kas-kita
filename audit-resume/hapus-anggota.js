'use strict';
/* EMULATOR: penghapusan anggota tertaut. UI asli (app.js repo, tanpa tambalan) + firestore.rules asli, kecuali disebut lain. */
const fs = require('fs');
const os = require('os');
const path = require('path');
const { initializeTestEnvironment } = require(require.resolve('@firebase/rules-unit-testing', { paths: [path.join(__dirname, '..', 'integrasi-test')] }));
const H = require('../integrasi-test/harness');
const C = require('../audit-chunk/cek');
const { DEV, K, room } = require('../audit-chunk/data');
const { appResume } = require('./tambal');
const G = 'groups/' + K;
const SKRIP_ASLI = fs.readFileSync(path.join(__dirname, 'audit-baca-saja.js'), 'utf8');
const PENJAGA = "var PROYEK = 'kas-kelas-b3e65';";
if (SKRIP_ASLI.split(PENJAGA).length !== 2) throw new Error('konstanta proyek tidak ditemukan tepat satu kali');
const SKRIP_AUDIT = SKRIP_ASLI.replace(PENJAGA, `var PROYEK = '${H.PROJECT}';`);   // satu-satunya perubahan: proyek Emulator

(async () => {
  const fsUp = H.hostPort('FIRESTORE_EMULATOR_HOST'), auth = H.hostPort('FIREBASE_AUTH_EMULATOR_HOST');
  const env = await H.envAdmin();
  const admin = async (fn) => { let x; await env.withSecurityRulesDisabled(async (c) => { x = await fn(c.firestore()); }); return x; };
  const { s: server, base } = await H.servis();
  const br = await H.chromium.launch();
  await H.bersihkanPengguna(auth);
  for (const u of ['uHost', 'uBend', DEV]) await H.buatPengguna(auth, u, u + '@mail.test');

  const tulis = (p, d) => admin((db) => db.doc(p).set(d));
  const baca = (p) => admin(async (db) => { const s = await db.doc(p).get(); return s.exists ? s.data() : null; });
  async function semai() {
    await env.clearFirestore();
    const S = room(3);
    S[G + '/akses/roles'] = { uHost: 'host', uBend: 'bendahara', label: { uHost: 'Host' } };
    for (const i of [1, 2]) S[G + '/members/m_bebas' + i] = { nama: 'Bebas ' + i, nim: '90' + i, mulai: '2026-01', aktif: true, ts: 1 };
    S['groups/K2ROOMBB'] = { nama: 'Room Lain', dibuat: 1 };
    for (const p of Object.keys(S)) await tulis(p, S[p]);
  }
  const relasi = async (i) => ({ anggota: !!(await baca(`${G}/members/m_${i}`)), akun: await baca(`${G}/akun/u_${i}`), taut: await baca(`${G}/tautMid/m_${i}`) });

  async function halaman(uid, kode, isiApp) {
    const { ctx } = await H.konteks(br, { project: H.PROJECT, fsPort: fsUp.port, authUrl: 'http://' + auth.host + ':' + auth.port, email: uid + '@mail.test', sandi: H.SANDI });
    if (isiApp) await ctx.route(/\/app\.js(\?|$)/, (r) => r.fulfill({ contentType: 'application/javascript', body: isiApp }));
    const p = await ctx.newPage();
    p.on('pageerror', (e) => console.log('[PAGEERROR] ' + e));
    p.tunggu = (sel) => p.waitForSelector(sel, { state: 'attached', timeout: 30000 });
    p.klik = async (sel) => { await p.tunggu(sel); await p.evaluate((s) => document.querySelector(s).click(), sel); await p.waitForTimeout(500); };
    p.ada = (sel) => p.evaluate((s) => !!document.querySelector(s), sel);
    p.tutup = () => ctx.close();
    await p.goto(base + '?r=' + kode);
    return p;
  }

  /* Tekan "Hapus anggota" (dua ketukan) pada anggota mid lewat UI. */
  async function hapusLewatUI(uid, mid) {
    const p = await halaman(uid, K);
    try {
      if (uid === DEV) { await p.tunggu('#role.dev'); await p.klik('[data-a="dve"]'); }
      await p.klik('#nav button[data-t="anggota"]');
      await p.klik(`.m[data-s="${mid}"]`);
      await p.klik(`[data-a="pen"][data-id="${mid}"]`);
      const tombol = await p.ada(`[data-a="dm"][data-id="${mid}"]`);
      if (!tombol) return { tombol, catatan: '' };
      await p.klik(`[data-a="dm"][data-id="${mid}"]`);
      await p.klik(`[data-a="dm"][data-id="${mid}"]`);
      let catatan = '';
      for (let i = 0; i < 30; i++) {
        catatan = await p.evaluate(() => (document.querySelector('#note') || {}).textContent || '');
        if (/Gagal menyimpan/.test(catatan) || !(await baca(`${G}/members/${mid}`))) break;
        await p.waitForTimeout(500);
      }
      await p.waitForTimeout(1500);   // beri waktu bila server menyusul membatalkan tulisan lokal
      catatan = await p.evaluate(() => (document.querySelector('#note') || {}).textContent || '');
      return { tombol, catatan };
    } finally { await p.tutup(); }
  }

  /* Panel Dev: daftar semua room, buka detail room K. */
  async function panelDev(isiApp) {
    const p = await halaman(DEV, 'K2ROOMBB', isiApp);
    await p.tunggu('#role.dev');
    await p.klik('#role');
    await p.klik('[data-go="semua"]');
    return p;
  }
  async function bukaRoomK(p) {
    await p.tunggu('[data-a="dvg"]');
    if (!(await p.ada(`[data-a="dvm"][data-id="${K}"]`))) await p.klik('[data-a="dvg"][data-id="uHost"]');
    await p.klik(`[data-a="dvm"][data-id="${K}"]`);
  }
  async function unduhCadangan() {
    const p = await panelDev();
    try {
      await bukaRoomK(p);
      await p.tunggu(`[data-a="dvb"][data-id="${K}"]`);
      const [d] = await Promise.all([p.waitForEvent('download', { timeout: 30000 }), p.klik(`[data-a="dvb"][data-id="${K}"]`)]);
      return JSON.parse(fs.readFileSync(await d.path(), 'utf8'));
    } finally { await p.tutup(); }
  }
  async function pulihkan(isi, isiApp) {
    const p = await panelDev(isiApp);
    try {
      const berkas = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'hapus-')), 'cadangan.json');
      fs.writeFileSync(berkas, JSON.stringify(isi));
      await p.tunggu('#dvf');
      await p.setInputFiles('#dvf', berkas);
      await p.klik('[data-a="dvr"]');
      await p.waitForSelector('#dvPm.ok, #dvPm.err', { state: 'attached', timeout: 90000 });
      const h = { layar: await p.locator('#dvPm').textContent(), kelas: await p.locator('#dvPm').getAttribute('class') };
      console.log(`[LAYAR] (${h.kelas}) ${h.layar}`);
      return h;
    } finally { await p.tutup(); }
  }
  const isiRoom = () => admin(async (db) => {
    const n = {};
    for (const c of ['members', 'akun', 'tautMid', 'log']) n[c] = (await db.collection(G + '/' + c).get()).size;
    n.room = (await db.doc(G).get()).exists;
    return n;
  });

  const wajib = [];
  const sk = async (nama, fn) => { wajib.push(nama); await C.skenario(nama, fn); };

  for (const [peran, uid] of [['Bendahara', 'uBend'], ['Host', 'uHost']]) {
    await sk(`H1 UI ${peran}: hapus anggota TERTAUT ditolak; pembanding anggota tidak tertaut terhapus`, async () => {
      await semai();
      const bebas = await hapusLewatUI(uid, 'm_bebas1');
      C.periksa('pembanding: tombol ada dan anggota tidak tertaut benar-benar terhapus lewat UI', bebas.tombol && !(await baca(G + '/members/m_bebas1')));
      const h = await hapusLewatUI(uid, 'm_1'), x = await relasi(1);
      console.log(`[AMATAN] tombol=${h.tombol} catatan="${h.catatan}"`);
      C.periksa('tertaut: tombol "Hapus anggota" tetap ditampilkan (UI tidak memeriksa tautan)', h.tombol);
      C.periksa('tertaut: anggota, akun, dan tautMid tetap utuh', x.anggota && !!x.akun && x.akun.mid === 'm_1' && !!x.taut);
      C.periksa('tertaut: pengguna hanya melihat pesan gagal umum', /Gagal menyimpan/.test(h.catatan));
    });
  }

  await sk('H2 UI Dev: anggota TERTAUT terhapus, relasi yatim; cadangan asli lalu ditolak', async () => {
    await semai();
    const h = await hapusLewatUI(DEV, 'm_2'), x = await relasi(2);
    C.periksa('Dev: anggota terhapus lewat UI', h.tombol && !x.anggota);
    C.periksa('Dev: akun terverifikasi dan tautMid tertinggal (yatim)', !!x.akun && x.akun.status === 'terverifikasi' && x.akun.mid === 'm_2' && !!x.taut);

    const aid = 'a-m_0-ABCDEFGHIJ0123456789', foto = { data: 'x'.repeat(200), ts: 1 };
    await tulis(G + '/klaim/m_0/bukti/foto', foto);
    await tulis(G + '/log/' + aid, { ts: 2, aksi: 'Setujui klaim', ket: 'uji', uid: 'uHost' });
    await tulis(G + '/klaimArsip/' + aid + '/bukti/foto', foto);
    const p = await halaman(DEV, 'K2ROOMBB');
    let audit, sebelum, sesudah;
    /* updateTime hanya tersedia lewat REST emulator. */
    const cap = async () => {
      const m = [];
      for (const c of ['members', 'akun', 'tautMid', 'log']) {
        const r = await fetch(`http://${fsUp.host}:${fsUp.port}/v1/projects/${H.PROJECT}/databases/(default)/documents/${G}/${c}?pageSize=300`, { headers: { Authorization: 'Bearer owner' } });
        if (!r.ok) throw new Error('baca emulator gagal ' + r.status);
        const j = await r.json();
        if (j.nextPageToken) throw new Error('daftar terpotong');
        (j.documents || []).forEach((d) => m.push(d.name + '|' + d.updateTime));
      }
      if (!m.length) throw new Error('tidak ada dokumen untuk dibandingkan');
      return m.sort().join();
    };
    try {
      await p.tunggu('#role.dev'); sebelum = await cap();
      await p.evaluate(SKRIP_AUDIT);
      audit = await p.evaluate(async (k) => {
        const h = await window.auditP12.satuRoom(k);
        const asli = (s) => s.split('/').map((x) => window.auditP12.asli(x) || x).join('/');
        h.uji = (h.rooms[0].kejadian || []).flatMap((e) => e.temuan.map((t) => ({ jenis: t.jenis, status: t.status, path: asli(t.path) })));
        return h;
      }, K);
      sesudah = await cap();
    } finally { await p.tutup(); }
    console.log('[AUDIT] ' + JSON.stringify(audit));
    const ada = (jenis, jalur) => audit.uji.some((t) => t.status === 'terkonfirmasi' && t.jenis === jenis && t.path === jalur);
    C.periksa('audit baca-saja menemukan tautMid dan akun tanpa anggota', ada('tautMid-tanpa-anggota', 'tautMid/m_2') && ada('akun-tanpa-anggota', 'akun/u_2'));
    C.periksa('audit baca-saja menemukan bukti klaim dan bukti arsip tanpa induk', ada('bukti-klaim-tanpa-induk', 'klaim/m_0/bukti/foto') && ada('bukti-arsip-tanpa-induk', 'klaimArsip/' + aid + '/bukti/foto'));
    C.periksa('audit: tidak ada temuan lain, status lengkap', audit.uji.length === 4 && audit.status === 'lengkap');
    C.periksa('audit tidak mengubah data room', sebelum === sesudah);

    const cadangan = await unduhCadangan();
    C.periksa('cadangan asli dari UI memuat akun + tautMid m_2 tanpa anggotanya', cadangan.tautMid.some((t) => t.id === 'm_2') && cadangan.akun.some((a) => a.id === 'u_2') && !cadangan.members.some((m) => m.id === 'm_2'));

    await env.clearFirestore(); await tulis('groups/K2ROOMBB', { nama: 'Room Lain', dibuat: 1 });
    const r = await pulihkan(cadangan, appResume()), n = await isiRoom();
    C.periksa('rancangan: ditolak sebagai file tidak utuh, tidak ada yang ditulis', r.kelas === 'err' && r.layar.startsWith('File cadangan tidak utuh:') && !n.room && n.members + n.akun + n.tautMid + n.log === 0);

    const prod = await pulihkan(cadangan, null), m = await isiRoom();
    console.log(`[AMATAN] pulihRoom PRODUKSI atas cadangan yang sama: ${JSON.stringify(m)}`);
    C.periksa('produksi: gagal', prod.kelas === 'err');
    C.periksa('produksi: meninggalkan room parsial (anggota masuk, identitas tidak lengkap)', m.room && m.members > 0 && m.tautMid < 2);
  });

  await sk('H3 UI Dev: hapus room meninggalkan bukti yatim; restore rancangan mendeteksinya', async () => {
    await semai();
    const foto = { data: 'x'.repeat(200), ts: 1 }, jalur = G + '/klaim/m_1/bukti/foto';
    const cadangan = await unduhCadangan();
    await tulis(jalur, foto);
    const p = await panelDev();
    try {
      await bukaRoomK(p);
      await p.klik(`[data-a="dh"][data-id="${K}"]`);
      await p.fill('#dk', K);
      await p.klik(`[data-a="dh2"][data-id="${K}"]`);
      for (let i = 0; i < 40 && (await baca(G)); i++) await p.waitForTimeout(500);
    } finally { await p.tutup(); }
    C.periksa('room terhapus lewat UI', !(await baca(G)));
    C.periksa('bukti tanpa induk tetap ada sesudah hapus room', !!(await baca(jalur)));
    const r = await pulihkan(cadangan, appResume()), n = await isiRoom();
    C.periksa('rancangan: konflik menyebut bukti, tidak ada yang ditulis', r.kelas === 'err' && r.layar.startsWith('Konflik:') && r.layar.includes(jalur) && !n.room && n.members === 0);
    const prod = await pulihkan(cadangan, null);
    console.log(`[AMATAN] produksi atas room terhapus dengan bukti tertinggal: (${prod.kelas}) ${prod.layar}`);
    C.periksa('produksi: melaporkan berhasil padahal bukti tertinggal masih ada', prod.kelas === 'ok' && !!(await baca(jalur)));
  });

  /* ---- Opsi pencegahan, pada tingkat Rules asli ---- */
  const coba = async (uid, label, fn) => {
    const db = env.authenticatedContext(uid, { email: uid + '@mail.test', email_verified: true }).firestore();
    try { await fn(db); return 'diterima'; } catch (e) { console.log(`[GALAT] ${label} (${uid}) :: ${e.code} ${String(e.message).replace(/\s+/g, ' ').slice(0, 160)}`); return e.code; }
  };
  const cabut = (db, b) => {
    b.set(db.doc(G + '/akun/u_1'), { uid: 'u_1', status: 'perlu-ulang', nim: '1001', namaAkun: 'Akun 1', email: 'u_1@mail.test', ts: 1, oleh: 'uBend', tsPutus: 2 });
    b.delete(db.doc(G + '/tautMid/m_1'));
    return b;
  };
  await sk('H4 Rules: cabut dan hapus harus DUA langkah', async () => {
    await semai();
    C.periksa('satu batch (cabut + hapus anggota) ditolak', (await coba('uBend', 'satu batch', (db) => { const b = cabut(db, db.batch()); b.delete(db.doc(G + '/members/m_1')); return b.commit(); })) === 'permission-denied');
    C.periksa('langkah 1 (cabut) diterima', (await coba('uBend', 'cabut', (db) => cabut(db, db.batch()).commit())) === 'diterima');
    C.periksa('langkah 2 (hapus anggota) diterima', (await coba('uBend', 'hapus', (db) => db.doc(G + '/members/m_1').delete())) === 'diterima');
    const x = await relasi(1);
    C.periksa('hasil tanpa relasi yatim', !x.anggota && !x.taut && !x.akun.mid);
  });
  await sk('H5 Rules: batch "batalkan impor" berisi satu anggota tertaut ditolak seluruhnya', async () => {
    await semai();
    C.periksa('batch campuran ditolak', (await coba('uBend', 'batch campuran', (db) => { const b = db.batch(); for (const m of ['m_bebas1', 'm_1']) b.delete(db.doc(G + '/members/' + m)); return b.commit(); })) === 'permission-denied');
    C.periksa('anggota bebas tidak ikut terhapus', !!(await baca(G + '/members/m_bebas1')));
  });
  await sk('H6 AMATAN (temuan sampingan): hapus banyak anggota bebas dalam satu batch oleh pengurus', async () => {
    for (const n of [5, 17, 18, 19, 20, 30]) {
      await semai();
      for (let i = 0; i < n; i++) await tulis(`${G}/members/z_${i}`, { nama: 'Z' + i, nim: 'z' + i, mulai: '2026-01', aktif: true, ts: 1 });
      const h = await coba('uBend', `batch ${n}`, (db) => { const b = db.batch(); for (let i = 0; i < n; i++) b.delete(db.doc(`${G}/members/z_${i}`)); return b.commit(); });
      console.log(`[AMATAN] batch hapus ${n} anggota bebas oleh Bendahara: ${h}`);
      if (n === 5) C.periksa('pembanding: batch 5 diterima', h === 'diterima');
    }
  });

  /* Varian Rules HANYA di Emulator: larangan diberlakukan juga untuk Dev. Harus paling akhir karena mengganti Rules Emulator. */
  await sk('H7 opsi: Rules tanpa pengecualian Dev (salinan Rules di memori)', async () => {
    const asli = fs.readFileSync(path.resolve(__dirname, '..', 'firestore.rules'), 'utf8');
    const lama = '(pengurus(k) && (dev() || !exists(tautRef(k, id))))';
    if (asli.split(lama).length !== 2) throw new Error('baris Rules tidak ditemukan tepat satu kali');
    await env.cleanup();
    const env2 = await initializeTestEnvironment({ projectId: H.PROJECT, firestore: { rules: asli.replace(lama, '(pengurus(k) && !exists(tautRef(k, id)))') } });
    try {
      await env2.withSecurityRulesDisabled(async (c) => { const db = c.firestore(); await db.doc(G).set({ nama: 'U', dibuat: 1 }); await db.doc(G + '/members/m_1').set({ nama: 'A' }); await db.doc(G + '/tautMid/m_1').set({ uid: 'u_1' }); });
      const db = env2.authenticatedContext(DEV, { email: DEV + '@mail.test', email_verified: true }).firestore();
      let h = 'diterima';
      try { const b = db.batch(); b.delete(db.doc(G + '/members/m_1')); await b.commit(); } catch (e) { h = e.code; }
      C.periksa('dengan varian: Dev pun ditolak; hapusRoom (menghapus members SEBELUM tautMid) akan ikut gagal', h === 'permission-denied');
    } finally { await env2.cleanup(); }
  });

  C.tutup('EMULATOR (penghapusan anggota, UI asli)', wajib);
  await br.close(); server.close();
})().catch((e) => { console.error(e); process.exit(1); });
