'use strict';
/* P1-2 alur asli: app.js pulihRoom() lewat UI Dev, SDK asli + Emulator. Tiap batch.commit direkam. */
const fs = require('fs');
const os = require('os');
const path = require('path');
const H = require('../integrasi-test/harness');
const { DEV, K, room } = require('./data');
const G = 'groups/' + K;

function cadangan(n, { pembuat = true, log = true } = {}) {
  const s = room(n);
  const kol = (c) => Object.keys(s).filter((p) => p.startsWith(G + '/' + c + '/')).map((p) => ({ id: p.split('/').pop(), d: s[p] }));
  return {
    versi: 4, kode: K, nama: 'Room Uji', pembuat: pembuat ? 'uHost' : '', dibuat: 1,
    akses: s[G + '/akses/roles'], cfg: s[G + '/cfg/main'], bayar: null, fitur: null,
    members: kol('members'), pay: [], exp: [], log: log ? kol('log') : [], iur: [], ipay: [], iexp: [],
    akun: kol('akun'), tautMid: kol('tautMid'),
  };
}
async function tunggu(p, sel) { await p.waitForSelector(sel, { state: 'attached', timeout: 30000 }); }
const klik = async (p, sel) => { await tunggu(p, sel); await p.evaluate((s) => document.querySelector(s).click(), sel); await p.waitForTimeout(500); };

(async () => {
  const fsUp = H.hostPort('FIRESTORE_EMULATOR_HOST'), auth = H.hostPort('FIREBASE_AUTH_EMULATOR_HOST');
  const env = await H.envAdmin();
  const admin = async (fn) => { let h; await env.withSecurityRulesDisabled(async (c) => { h = await fn(c.firestore()); }); return h; };
  const { s: server, base } = await H.servis();
  const br = await H.chromium.launch();
  await H.bersihkanPengguna(auth);
  await H.buatPengguna(auth, DEV, DEV + '@mail.test');

  async function skenario(label, adaRoom, n, opsi) {
    await env.clearFirestore();
    await admin(async (db) => {
      await db.doc('groups/K2ROOMBB').set({ nama: 'Room Lain', dibuat: 1 });
      if (adaRoom) { const isi = room(n); for (const p of Object.keys(isi)) await db.doc(p).set(isi[p]); }
    });
    const { ctx } = await H.konteks(br, { project: H.PROJECT, fsPort: fsUp.port, authUrl: 'http://' + auth.host + ':' + auth.port, email: DEV + '@mail.test', sandi: H.SANDI });
    const p = await ctx.newPage();
    p.on('pageerror', (e) => console.log('[PAGEERROR] ' + e));
    await p.goto(base + '?r=K2ROOMBB');
    await p.waitForSelector('#role.dev', { state: 'attached', timeout: 30000 });   // status Dev sudah aktif
    await klik(p, '#role');
    await klik(p, '[data-go="semua"]');
    await p.evaluate(() => {
      window.__rekam = [];
      const f = firebase.firestore(), asli = f.batch.bind(f);
      f.batch = function () {
        const b = asli(), paths = [], set = b.set.bind(b), commit = b.commit.bind(b);
        b.set = function (ref, d, o) { paths.push(ref.path); return o ? set(ref, d, o) : set(ref, d); };
        b.commit = function () {
          const r = { paths }; window.__rekam.push(r);
          return commit().then((v) => { r.ok = true; return v; }, (e) => { r.ok = false; r.galat = 'code=' + e.code + ' message=' + e.message; throw e; });
        };
        return b;
      };
    });
    const berkas = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'p12-')), 'cadangan.json');
    fs.writeFileSync(berkas, JSON.stringify(cadangan(n, opsi)));
    await tunggu(p, '#dvf');
    await p.setInputFiles('#dvf', berkas);
    await klik(p, '[data-a="dvr"]');
    await p.waitForSelector('#dvPm.ok, #dvPm.err', { state: 'attached', timeout: 60000 });
    console.log(`\n[HASIL] ${label} => layar: ${await p.locator('#dvPm').textContent()}`);
    const rekam = await p.evaluate(() => window.__rekam);
    rekam.forEach((r, i) => {
      const jenis = {};
      r.paths.forEach((x) => { const c = x.startsWith('audit/') ? 'audit' : x.split('/')[2] || 'room'; jenis[c] = (jenis[c] || 0) + 1; });
      console.log(`[BATCH ${i + 1}] ${r.ok ? 'BERHASIL' : 'DITOLAK'} ${JSON.stringify(jenis)}${r.galat ? ' :: ' + r.galat : ''}`);
    });
    const hitung = async (c) => admin(async (db) => (await db.collection(G + '/' + c).get()).size);
    console.log(`[AKHIR] members=${await hitung('members')} akun=${await hitung('akun')} tautMid=${await hitung('tautMid')}`);
    await ctx.close();
  }

  await skenario('A. room sudah ada, cadangan lengkap (pembuat + log), 2 pasang', true, 2, {});
  await skenario('B. room sudah ada, pembuat saja (tanpa log), 2 pasang', true, 2, { log: false });
  await skenario('C. room sudah ada, log saja (tanpa pembuat), 2 pasang', true, 2, { pembuat: false });
  await skenario('D. room sudah ada, tanpa pembuat dan log (sampai tahap identitas), 2 pasang', true, 2, { pembuat: false, log: false });
  await skenario('E. pembanding: room belum ada, 2 pasang', false, 2, {});
  await skenario('F. room belum ada, 100 pasang (ukuran batch aplikasi)', false, 100, {});

  await br.close(); server.close(); await env.cleanup();
})().catch((e) => { console.error(e); process.exit(1); });
