'use strict';
/* HASIL FITUR ASLI: pulihRoom() lewat UI Dev, SDK asli + Emulator, room baru, 100 pasang. Tidak ada tulisan buatan tes. */
const fs = require('fs');
const os = require('os');
const path = require('path');
const H = require('../integrasi-test/harness');
const { DEV, K, room } = require('./data');
const { appBerukuran } = require('./tambal');
const C = require('./cek');
const V = require('./nilai');
const { periksaData } = require('./bersama');
const G = V.G;
const terapkan = (awalan, daftar) => { for (const [label, v] of daftar) { if (v === null) C.belum(awalan + label, 'ambigu'); else C.periksa(awalan + label, v); } };

function cadangan(s) {
  const kol = (c) => Object.keys(s).filter((p) => p.startsWith(G + '/' + c + '/')).map((p) => ({ id: p.split('/').pop(), d: s[p] }));
  return {
    versi: 4, kode: K, nama: 'Room Uji', pembuat: 'uHost', dibuat: 1,
    akses: s[G + '/akses/roles'], cfg: s[G + '/cfg/main'], bayar: null, fitur: null,
    members: kol('members'), pay: [], exp: [], log: kol('log'), iur: [], ipay: [], iexp: [],
    akun: kol('akun'), tautMid: kol('tautMid'),
  };
}

(async () => {
  const fsUp = H.hostPort('FIRESTORE_EMULATOR_HOST'), auth = H.hostPort('FIREBASE_AUTH_EMULATOR_HOST');
  const env = await H.envAdmin();
  const { s: server, base } = await H.servis();
  const br = await H.chromium.launch();
  await H.bersihkanPengguna(auth);
  await H.buatPengguna(auth, DEV, DEV + '@mail.test');

  async function kosongkan() {
    await env.clearFirestore();
    await env.withSecurityRulesDisabled(async (c) => { await c.firestore().doc('groups/K2ROOMBB').set({ nama: 'Room Lain', dibuat: 1 }); });
  }

  /* Satu kali tekan "Pulihkan" di konteks peramban baru. gagalKe = SIMULASI: batch.commit() identitas ke-n ditolak di klien (tidak dikirim). */
  async function pulihkan(ukuran, isiCadangan, gagalKe = 0) {
    const { ctx } = await H.konteks(br, { project: H.PROJECT, fsPort: fsUp.port, authUrl: 'http://' + auth.host + ':' + auth.port, email: DEV + '@mail.test', sandi: H.SANDI });
    try {
      const isiApp = appBerukuran(ukuran);
      let disajikan = 0;
      const galatHalaman = [];
      await ctx.route(/\/app\.js(\?|$)/, (r) => { disajikan++; r.fulfill({ contentType: 'application/javascript', body: isiApp }); });
      const p = await ctx.newPage();
      p.on('pageerror', (e) => { galatHalaman.push(String(e)); console.log('[PAGEERROR] ' + e); });
      const tunggu = (sel) => p.waitForSelector(sel, { state: 'attached', timeout: 30000 });
      const klik = async (sel) => { await tunggu(sel); await p.evaluate((s) => document.querySelector(s).click(), sel); await p.waitForTimeout(500); };
      await p.goto(base + '?r=K2ROOMBB');
      await tunggu('#role.dev');
      if (!disajikan) throw new Error('app.js bertambalan tidak tersaji');
      await klik('#role');
      await klik('[data-go="semua"]');
      await p.evaluate((gagalKe) => {
        window.__rekam = [];
        let ident = 0;
        const f = firebase.firestore(), asli = f.batch.bind(f);
        f.batch = function () {
          const b = asli(), paths = [], set = b.set.bind(b), commit = b.commit.bind(b);
          b.set = function (ref, d, o) { paths.push(ref.path); return o ? set(ref, d, o) : set(ref, d); };
          b.commit = function () {
            const r = { paths, dikirim: false }; window.__rekam.push(r);
            const gagal = (e) => { r.ok = false; r.code = e.code; r.pesan = String(e.message); throw e; };
            if (paths.some((x) => x.includes('/tautMid/')) && ++ident === gagalKe) {
              const e = new Error('SIMULASI: batch tidak dikirim'); e.code = 'unavailable';
              return Promise.reject(e).catch(gagal);
            }
            r.dikirim = true;
            return commit().then((v) => { r.ok = true; return v; }, gagal);
          };
          return b;
        };
      }, gagalKe);
      const berkas = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'chunk-')), 'cadangan.json');
      fs.writeFileSync(berkas, JSON.stringify(isiCadangan));
      await tunggu('#dvf');
      await p.setInputFiles('#dvf', berkas);
      await tunggu('[data-a="dvr"]');
      const pratinjau = (await p.locator('#dvPv').textContent()).replace(/\s+/g, ' ');
      await klik('[data-a="dvr"]');
      await p.waitForSelector('#dvPm.ok, #dvPm.err', { state: 'attached', timeout: 180000 });
      const layar = await p.locator('#dvPm').textContent();
      const kelas = await p.locator('#dvPm').getAttribute('class');
      const rekam = await p.evaluate(() => window.__rekam);
      console.log(`[PRATINJAU] ${pratinjau}`);
      console.log(`[LAYAR] (${kelas}) ${layar}`);
      rekam.forEach((r, i) => {
        const jenis = {};
        r.paths.forEach((x) => { const c = x.startsWith('audit/') ? 'audit' : x.split('/')[2] || 'room'; jenis[c] = (jenis[c] || 0) + 1; });
        console.log(`[BATCH ${i + 1}] ${r.ok === true ? 'BERHASIL' : r.ok === false ? 'DITOLAK/GAGAL' : 'TANPA-HASIL'} dikirim=${r.dikirim} ${JSON.stringify(jenis)}${r.ok === false ? ' :: code=' + r.code + ' message=' + r.pesan : ''}`);
      });
      C.periksa('tidak ada galat halaman', galatHalaman.length === 0);
      return { pratinjau, layar, kelas, rekam };
    } finally { await ctx.close(); }
  }

  const s = room(V.N);
  const wajib = [];
  const jalankan = async (nama, fn) => { wajib.push(nama); await C.skenario(nama, fn); };

  for (const u of [10, 20]) {
    await jalankan(`UTUH ukuran=${u}`, async () => {
      await kosongkan();
      const h = await pulihkan(u, cadangan(s));
      terapkan('', V.utuh({ u, ...h, data: await periksaData(env, s) }));
    });
  }
  await jalankan('KONTROL ukuran=21 (diharapkan ditolak)', async () => {
    await kosongkan();
    const h = await pulihkan(21, cadangan(s));
    terapkan('', V.kontrol21({ ...h, data: await periksaData(env, s) }));
  });
  for (const u of [10, 20]) {
    await jalankan(`SIMULASI-KLIEN batch.commit() gagal ukuran=${u}, lalu pulih ulang`, async () => {
      await kosongkan();
      console.log('[BATAS] Simulasi di klien: batch identitas ke-3 tidak dikirim. Gangguan jaringan/galat Firestore sungguhan TIDAK diuji; batch yang sudah dikirim tetapi konfirmasinya hilang juga tidak.');
      const h = await pulihkan(u, cadangan(s), 3);
      terapkan('', V.sementara({ u, ...h, data: await periksaData(env, s) }));
      console.log('--- pulih ulang dengan file yang sama, tanpa gangguan ---');
      const h2 = await pulihkan(u, cadangan(s));
      terapkan('', V.ulang({ u, ...h2, data: await periksaData(env, s) }));
    });
  }
  await jalankan('ANGGOTA-HILANG ukuran=10 (m_24 tidak ada di file)', async () => {
    await kosongkan();
    const c = cadangan(s); c.members = c.members.filter((m) => m.id !== 'm_24');
    const isiFile = { members: c.members.length, adaM24: c.members.some((m) => m.id === 'm_24'), akun: c.akun.length, tautMid: c.tautMid.length };
    const h = await pulihkan(10, c);
    terapkan('', V.anggotaHilang({ isiFile, ...h, data: await periksaData(env, s) }));
  });

  C.tutup('pulihRoom() ASLI', wajib);
  await br.close(); server.close(); await env.cleanup();
})().catch((e) => { console.error(e); process.exit(1); });
