'use strict';
/* Pelaksana EMULATOR: UI Dev asli, SDK asli, firestore.rules asli; hanya pulihRoom() yang diganti rancangan pulih-resume.js
 * pada salinan app.js yang disajikan. Gangguan disuntikkan di jaringan pada permintaan documents:commit. */
const fs = require('fs');
const os = require('os');
const path = require('path');
const H = require('../integrasi-test/harness');
const { K } = require('../audit-chunk/data');
const { appResume } = require('./tambal');
const jalankan = require('./skenario');
const DEV = jalankan.DEV;
const G = 'groups/' + K;
const KOL = ['cfg', 'members', 'pay', 'exp', 'log', 'iur', 'ipay', 'iexp', 'akun', 'tautMid', 'klaim', 'klaimArsip', 'logPelaku'];

const nilai = (v) => {
  if ('mapValue' in v) return bidang(v.mapValue.fields || {});
  if ('arrayValue' in v) return (v.arrayValue.values || []).map(nilai);
  if ('integerValue' in v) return Number(v.integerValue);
  if ('timestampValue' in v) return { seconds: Math.floor(Date.parse(v.timestampValue) / 1000), nanoseconds: 0 };
  if ('nullValue' in v) return null;
  return Object.values(v)[0];
};
const bidang = (f) => Object.keys(f).reduce((a, k) => { a[k] = nilai(f[k]); return a; }, {});

(async () => {
  const fsUp = H.hostPort('FIRESTORE_EMULATOR_HOST'), auth = H.hostPort('FIREBASE_AUTH_EMULATOR_HOST');
  const env = await H.envAdmin();
  const admin = (fn) => env.withSecurityRulesDisabled(async (c) => { await fn(c.firestore()); });
  const { s: server, base } = await H.servis();
  const br = await H.chromium.launch();
  await H.bersihkanPengguna(auth);
  await H.buatPengguna(auth, DEV, DEV + '@mail.test');
  const isiApp = appResume();
  const AKAR = `http://${fsUp.host}:${fsUp.port}/v1/projects/${H.PROJECT}/databases/(default)/documents/`;
  const ambil = async (url) => {
    const r = await fetch(AKAR + url, { headers: { Authorization: 'Bearer owner' } });
    if (r.status === 404) return null;
    if (!r.ok) throw new Error('baca emulator gagal ' + r.status + ' ' + url);
    return r.json();
  };

  const P = {
    kosongkan: async () => { await env.clearFirestore(); await admin((db) => db.doc('groups/K2ROOMBB').set({ nama: 'Room Lain', dibuat: 1 })); },
    tulis: (p, d) => admin((db) => db.doc(p).set(d)),
    hapus: (p) => admin((db) => db.doc(p).delete()),
    baca: async (p) => { const x = await ambil(p); return x ? bidang(x.fields || {}) : undefined; },
    /* Alur klaim anggota (klaim + bukti dalam satu batch) sebagai pengguna terverifikasi, dengan Rules asli. */
    ajukanKlaim: async (uid, mid) => {
      const db = env.authenticatedContext(uid, { email: uid + '@mail.test', email_verified: true }).firestore();
      const k = db.doc(G + '/klaim/' + mid), b = db.batch();
      b.set(k, { mid, uid, jumlah: 10000, tgl: '2026-12-27', ts: 1, status: 'pending', aid: 'a-' + mid + '-baru1' });
      b.set(db.doc(G + '/klaim/' + mid + '/bukti/foto'), { data: 'y'.repeat(200), ts: 2 });
      try { await b.commit(); return 'diterima'; } catch (e) { console.log(`[GALAT] klaim ${uid} :: code=${e.code} message=${String(e.message).replace(/\s+/g, ' ').slice(0, 200)}`); return e.code; }
    },
    /* Map path -> {d, u=updateTime}. Cakupan: dokumen room, akses, 13 koleksi room (+ akses), audit room ini. Subkoleksi bukti tidak dibaca. */
    keadaan: async () => {
      const m = new Map();
      const masuk = (x) => m.set(x.name.split('/documents/')[1], { d: bidang(x.fields || {}), u: x.updateTime });
      for (const p of [G, G + '/akses/pembuat', G + '/akses/roles']) { const x = await ambil(p); if (x) masuk(x); }
      for (const c of KOL.map((c) => G + '/' + c).concat('audit')) {
        let token = '';   // Emulator membatasi ukuran halaman, jadi ikuti semua halaman
        do {
          const r = await ambil(c + '?pageSize=300' + (token ? '&pageToken=' + encodeURIComponent(token) : ''));
          ((r && r.documents) || []).forEach((x) => { if (c !== 'audit' || bidang(x.fields || {}).kode === K) masuk(x); });
          token = (r && r.nextPageToken) || '';
        } while (token);
      }
      return m;
    },
    pulih: async (g, isiCadangan) => {
      const kirim = [], galat = [];
      const { ctx } = await H.konteks(br, { project: H.PROJECT, fsPort: fsUp.port, authUrl: 'http://' + auth.host + ':' + auth.port, email: DEV + '@mail.test', sandi: H.SANDI });
      try {
        let disajikan = 0, kena = false, putus = false;
        await ctx.route(/\/app\.js(\?|$)/, (r) => { disajikan++; r.fulfill({ contentType: 'application/javascript', body: isiApp }); });
        await ctx.route(/documents:commit/, async (route) => {
          if (route.request().method() !== 'POST') return route.continue();
          try {
            const w = JSON.parse(route.request().postData() || '{}').writes || [];
            const paths = w.filter((x) => x.update).map((x) => x.update.name.split('/documents/')[1]);
            const catat = (hasil) => kirim.push({ paths, hasil });
            if (putus) { catat('tak-terkirim'); return await route.abort('connectionreset'); }
            const sasaran = g && !kena && paths.some((p) => p.endsWith('/' + g.pada));
            if (sasaran) {
              kena = true; putus = !!g.terus;
              if (g.jenis === 'tak-terkirim') { catat('tak-terkirim'); return await route.abort('connectionreset'); }
              if (g.jenis === 'sela') await g.aksi();
            }
            const res = await route.fetch();
            if (!res.ok()) {
              const isi = await res.text();
              console.log(`[GALAT-SERVER] status=${res.status()} ${isi.replace(/\s+/g, ' ').slice(0, 600)}`);
              catat(/PERMISSION_DENIED/.test(isi) ? 'ditolak-rules' : 'ditolak-' + res.status());
              return await route.fulfill({ response: res, body: isi });
            }
            if (sasaran && g.jenis === 'respons-hilang') { catat('respons-hilang'); return await route.abort('connectionreset'); }
            catat('diterapkan');
            return await route.fulfill({ response: res });
          } catch (e) { galat.push('penyadap: ' + e.message); console.log('[PENYADAP] ' + e.message); await route.abort().catch(() => {}); }
        });
        const p = await ctx.newPage();
        p.on('pageerror', (e) => { galat.push(String(e)); console.log('[PAGEERROR] ' + e); });
        const tunggu = (sel) => p.waitForSelector(sel, { state: 'attached', timeout: 30000 });
        const klik = async (sel) => { await tunggu(sel); await p.evaluate((s) => document.querySelector(s).click(), sel); await p.waitForTimeout(500); };
        await p.goto(base + '?r=K2ROOMBB');
        await tunggu('#role.dev');
        if (!disajikan) throw new Error('app.js bertambalan tidak tersaji');
        await klik('#role');
        await klik('[data-go="semua"]');
        const berkas = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'resume-')), 'cadangan.json');
        fs.writeFileSync(berkas, JSON.stringify(isiCadangan || jalankan.cadangan()));
        await tunggu('#dvf');
        await p.setInputFiles('#dvf', berkas);
        await klik('[data-a="dvr"]');
        await p.waitForSelector('#dvPm.ok, #dvPm.err', { state: 'attached', timeout: 120000 });
        return { layar: await p.locator('#dvPm').textContent(), kelas: await p.locator('#dvPm').getAttribute('class'), kirim, galat };
      } finally { await ctx.close(); }
    },
  };

  await jalankan(P, 'EMULATOR (UI asli + rancangan resume)');
  await br.close(); server.close(); await env.cleanup();
})().catch((e) => { console.error(e); process.exit(1); });
