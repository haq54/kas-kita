'use strict';
/**
 * Skrip pembuktian terpisah untuk temuan P1-1 dan P1-2 (READ-ONLY terhadap kode produksi).
 * Acuan: haq54/kas-kita commit 6349c8fddc684023c5cddab5383a8366d09b915a
 *
 * Cara menjalankan (di lingkungan dengan Firestore Emulator & dependensi rules-test):
 *   npx --yes firebase-tools@13 emulators:exec --only firestore --project demo-kaskita \
 *     "node --test <path-ke-p1-audit.test.js>"
 *
 * Catatan: tidak menyentuh Firebase produksi (projectId 'demo-kaskita', wajib FIRESTORE_EMULATOR_HOST).
 */
const { initializeTestEnvironment } = require('@firebase/rules-unit-testing');
const { readFileSync } = require('node:fs');
const { createHash } = require('node:crypto');
const path = require('node:path');
const { test, before, after, beforeEach } = require('node:test');

const EXPECTED_RULES_SHA256 = '2985ba92fe8d61c75b32c6163758c792bcf7454dcbbadb7bec4a583dff2bdedc';
const DEV = 'bjA3cKodmmfTmgh7tjWPdQoLmKb2';
const RULES_PATH = process.env.RULES_PATH || path.resolve(process.cwd(), 'firestore.rules');

let env;

const em = (u) => u + '@mail.test';
const ctx = (u, verified = true) =>
  env.authenticatedContext(u, { email: em(u), email_verified: verified }).firestore();

const memberDoc = (i, batch = 1) => ({
  nama: `Anggota ${i}`,
  nim: String(1000 + i),
  mulai: '2026-01',
  aktif: true,
  batch,
  ts: 1,
});

const akunVerifiedDoc = (u, mid, i, oleh = 'uHost') => ({
  uid: u,
  status: 'terverifikasi',
  nim: String(1000 + i),
  namaAkun: `Akun ${i}`,
  email: em(u),
  ts: 1,
  mid,
  oleh,
});

const tautMidDoc = (u, oleh) => ({
  uid: u,
  ts: 1,
  oleh,
});

async function seed(fn) {
  await env.withSecurityRulesDisabled(async (c) => {
    await fn(c.firestore());
  });
}

function formatErr(err) {
  return `code=${err && err.code ? err.code : 'UNKNOWN'} | message=${err && err.message ? err.message : String(err)}`;
}

before(async () => {
  if (!process.env.FIRESTORE_EMULATOR_HOST) {
    throw new Error('FIRESTORE_EMULATOR_HOST belum diset. Pengujian dibatalkan demi mencegah akses produksi.');
  }
  const rules = readFileSync(RULES_PATH, 'utf8');
  const actualHash = createHash('sha256').update(rules).digest('hex');
  console.log(`[RULES] path=${RULES_PATH}`);
  console.log(`[RULES] sha256=${actualHash}`);
  if (actualHash !== EXPECTED_RULES_SHA256) {
    throw new Error(`Checksum firestore.rules tidak cocok! expected=${EXPECTED_RULES_SHA256}, actual=${actualHash}`);
  }
  env = await initializeTestEnvironment({
    projectId: 'demo-kaskita',
    firestore: { rules },
  });
});

beforeEach(async () => {
  await env.clearFirestore();
});

after(async () => {
  if (env) await env.cleanup();
});

/**
 * P1-1: Pembatalan impor anggota (app.js: batalkanImpor + simpan)
 * Operasi satu batch:
 *   - N kali delete groups/{k}/members/m_{i}
 *   - 1 kali set groups/{k}/log/{logId} (ts, aksi, ket, kat:'batal', uid, srv: serverTimestamp)
 * Diuji untuk N = 17, 18, 19, 20 dengan identitas Host (uHost) dan Bendahara (uBen).
 */
test('P1-1: batalkanImpor + simpan (Host & Bendahara, N=17,18,19,20)', async () => {
  const counts = [17, 18, 19, 20];
  const actors = [
    { label: 'Host', uid: 'uHost' },
    { label: 'Bendahara', uid: 'uBen' },
  ];

  // Ambil FieldValue.serverTimestamp dari firebase/compat (sama seperti SDK di app.js / rules-unit-testing)
  const firebase = require('firebase/compat/app');
  require('firebase/compat/firestore');
  const srvTs = firebase.firestore.FieldValue.serverTimestamp();

  console.log('\n=== HASIL P1-1 (batalkanImpor + simpan) ===');
  for (const actor of actors) {
    for (const n of counts) {
      await env.clearFirestore();
      const k = `P11R${actor.label[0]}${n}AA`;
      await seed(async (sdb) => {
        await sdb.doc(`groups/${k}`).set({ nama: 'Room Uji P1-1', dibuat: 1 });
        await sdb.doc(`groups/${k}/akses/pembuat`).set({ uid: 'uHost' });
        await sdb.doc(`groups/${k}/akses/roles`).set({
          uHost: 'host',
          uBen: 'bendahara',
          label: { uHost: 'Host', uBen: 'Bendahara' },
        });
        await sdb.doc(`groups/${k}/cfg/main`).set({ base: 10000, naik: [] });
        for (let i = 0; i < n; i++) {
          await sdb.doc(`groups/${k}/members/m_${i}`).set(memberDoc(i, 1));
        }
      });

      const db = ctx(actor.uid);
      const b = db.batch();
      for (let i = 0; i < n; i++) {
        b.delete(db.doc(`groups/${k}/members/m_${i}`));
      }
      b.set(db.doc(`groups/${k}/log/l_undo_${n}`), {
        ts: Date.now(),
        aksi: 'Batalkan impor',
        ket: `${n} anggota dihapus`,
        kat: 'batal',
        uid: actor.uid,
        srv: srvTs,
      });

      try {
        await b.commit();
        console.log(`[P1-1] role=${actor.label} N=${n} (+1 log) => SUCCEEDED`);
      } catch (err) {
        console.log(`[P1-1] role=${actor.label} N=${n} (+1 log) => REJECTED | ${formatErr(err)}`);
      }
    }
  }
});

/**
 * P1-2: Pemulihan tautan akun (app.js: pulihRoom baris 4225-4253)
 * Identitas: Dev (DEV_UID)
 * Room baru per skenario agar bebas dari tautMid lama.
 * Fase 1: tulis dokumen room, akses/pembuat, akses/roles, cfg/main, dan P dokumen members.
 * Fase 2: satu batch berisi P pasangan set akun/{uid} + set tautMid/{mid}.
 * Diuji untuk P = 6, 9, 10, 11, 12.
 * Tambahan: 1 skenario P=1 saat tautMid/m_0 sudah ada sebelumnya (menguji allow update: if false).
 */
test('P1-2: pulihRoom pasangan akun+tautMid (Dev, P=6,9,10,11,12 + overwrite tautMid)', async () => {
  const counts = [6, 9, 10, 11, 12];
  console.log('\n=== HASIL P1-2 (pulihRoom pasangan akun+tautMid, Dev) ===');

  for (const p of counts) {
    await env.clearFirestore();
    const k = `P12RN${String(p).padStart(2, '0')}A`;
    const db = ctx(DEV);

    // Fase 1: seperti ops di pulihRoom() sebelum memulihkan akun & tautMid
    const b1 = db.batch();
    b1.set(db.doc(`groups/${k}`), { nama: `Room P1-2 ${p}`, dibuat: 1 });
    b1.set(db.doc(`groups/${k}/akses/pembuat`), { uid: 'uHost' });
    b1.set(db.doc(`groups/${k}/akses/roles`), { uHost: 'host', label: { uHost: 'Host' } });
    b1.set(db.doc(`groups/${k}/cfg/main`), { base: 10000, naik: [] });
    for (let i = 0; i < p; i++) {
      b1.set(db.doc(`groups/${k}/members/m_${i}`), memberDoc(i, 1));
    }
    await b1.commit();

    // Fase 2: satu batch pasangan akun + tautMid (pulihRoom memotong per 100 pasangan)
    const b2 = db.batch();
    for (let i = 0; i < p; i++) {
      const uid = `u_${i}`;
      const mid = `m_${i}`;
      b2.set(db.doc(`groups/${k}/akun/${uid}`), akunVerifiedDoc(uid, mid, i, 'uHost'));
      b2.set(db.doc(`groups/${k}/tautMid/${mid}`), tautMidDoc(uid, DEV));
    }

    try {
      await b2.commit();
      console.log(`[P1-2] room=baru P=${p} (${p * 2} writes) => SUCCEEDED`);
    } catch (err) {
      console.log(`[P1-2] room=baru P=${p} (${p * 2} writes) => REJECTED | ${formatErr(err)}`);
    }
  }

  // Skenario tambahan: tautMid/m_0 sudah ada (allow update: if false)
  await env.clearFirestore();
  const kExist = 'P12EX01A';
  await seed(async (sdb) => {
    await sdb.doc(`groups/${kExist}`).set({ nama: 'Room Existing', dibuat: 1 });
    await sdb.doc(`groups/${kExist}/members/m_0`).set(memberDoc(0, 1));
    await sdb.doc(`groups/${kExist}/akun/u_0`).set(akunVerifiedDoc('u_0', 'm_0', 0, 'uHost'));
    await sdb.doc(`groups/${kExist}/tautMid/m_0`).set(tautMidDoc('u_0', 'uHost'));
  });
  const dbDev = ctx(DEV);
  const bEx = dbDev.batch();
  bEx.set(dbDev.doc(`groups/${kExist}/akun/u_0`), akunVerifiedDoc('u_0', 'm_0', 0, 'uHost'));
  bEx.set(dbDev.doc(`groups/${kExist}/tautMid/m_0`), tautMidDoc('u_0', DEV));
  try {
    await bEx.commit();
    console.log('[P1-2] room=existing-tautMid P=1 => SUCCEEDED');
  } catch (err) {
    console.log(`[P1-2] room=existing-tautMid P=1 => REJECTED | ${formatErr(err)}`);
  }
});
