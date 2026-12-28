'use strict';
/* Pembantu uji integrasi: SDK asli dari npm, Emulator, pemblokir jaringan luar, proxy pemutus respons. Lihat RANCANGAN.md. */
const http = require('http');
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const { initializeTestEnvironment } = require('@firebase/rules-unit-testing');

const ROOT = path.resolve(__dirname, '..');
const PROJECT = 'demo-kaskita';
const SDK_VER = '10.12.2';
const SANDI = 'sandi-uji-123';
const PRODUKSI = /(firestore|identitytoolkit|securetoken)\.googleapis\.com|firebaseio\.com|firebaseapp\.com|kas-kelas-b3e65/;

function hostPort(nama) {
  const v = process.env[nama];
  if (!v) throw new Error(nama + ' tidak diset: jalankan lewat "firebase emulators:exec --only firestore,auth"');
  const m = v.match(/^\[?([^\]]+?)\]?:(\d+)$/);
  if (!m) throw new Error(nama + ' tidak dikenali: ' + v);
  return { host: m[1], port: +m[2] };
}

/** Server statis untuk berkas aplikasi (akar repo). */
function servis() {
  const TIPE = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
  const s = http.createServer((req, res) => {
    let p = decodeURIComponent(req.url.split('?')[0]);
    if (p.endsWith('/')) p += 'index.html';
    const f = path.join(ROOT, p);
    if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'Content-Type': TIPE[path.extname(f)] || 'application/octet-stream' });
    fs.createReadStream(f).pipe(res);
  });
  return new Promise((ok) => s.listen(0, '127.0.0.1', () => ok({ s, base: 'http://127.0.0.1:' + s.address().port + '/' })));
}

/**
 * Proxy HTTP di depan Emulator Firestore. Saat "dipersenjatai", semua byte respons pada saluran
 * /Write/channel (jalur konfirmasi tulis) ditahan (dibuang, dihitung). putus() menghancurkan soket saluran itu.
 * Saluran Listen dan lainnya selalu diteruskan.
 */
function buatProxy(up) {
  const st = { armed: false, byteDitahan: 0, soket: new Set(), tulisSetelahPutus: 0, sudahPutus: false, blokirTulis: false, ditolakBlokir: 0, log: [] };
  const srv = http.createServer((req, res) => {
    const tulis = /\/Write\/channel/.test(req.url);
    if (tulis && st.blokirTulis) { st.ditolakBlokir++; req.socket.destroy(); return; }   // tahap 2: saluran Write ditutup sementara
    if (tulis) {
      if (!st.soket.has(req.socket)) { const so = req.socket; st.soket.add(so); so.once('close', () => st.soket.delete(so)); }
      if (st.sudahPutus && req.method === 'POST') st.tulisSetelahPutus++;   // hanya hitungan POST baru; bisa handshake buka ulang stream, isi tidak diperiksa
    }
    const hreq = http.request({ host: up.host, port: up.port, method: req.method, path: req.url, headers: req.headers }, (ur) => {
      res.writeHead(ur.statusCode, ur.headers);
      if (!tulis) { ur.pipe(res); return; }
      ur.on('data', (c) => { if (st.armed) st.byteDitahan += c.length; else res.write(c); });
      ur.on('end', () => { if (!st.armed) res.end(); });
    });
    hreq.on('error', () => { try { res.destroy(); } catch (e) {} });
    res.on('close', () => hreq.destroy());
    req.pipe(hreq);
  });
  return new Promise((ok) => srv.listen(0, '127.0.0.1', () => ok({
    port: srv.address().port, st,
    arm() { st.armed = true; st.byteDitahan = 0; },
    /* hanya soket Write yang MASIH AKTIF saat ini yang dihitung dan dihancurkan (soket lama yang sudah tertutup sudah dibuang oleh listener 'close') */
    blokir(on) { st.blokirTulis = !!on; },
    putus(tetapBlokir) { if (tetapBlokir) st.blokirTulis = true; const aktif = Array.from(st.soket).filter((s) => !s.destroyed); st.armed = false; st.sudahPutus = true; aktif.forEach((s) => s.destroy()); st.soket.clear(); return aktif.length; },
    tutup() { srv.close(); srv.closeAllConnections && srv.closeAllConnections(); },
  })));
}

/** Tambalan yang ditempel di akhir firebase-auth-compat.js (dimuat terakhir). Tidak mengubah app.js. */
const TAMBALAN = `
;(function () {
  var C = window.__INTEG, fb = firebase;
  window.__komit = 0;
  var ia = fb.initializeApp;
  fb.initializeApp = function (cfg, nama) { return ia.call(fb, Object.assign({}, cfg, { projectId: C.project, apiKey: 'kunci-uji', authDomain: 'localhost', appId: '1:0:web:uji' }), nama); };
  function bungkus(nama, hook) {
    var asli = fb[nama];
    var w = function () { var i = asli.apply(this, arguments); hook(i); return i; };
    Object.getOwnPropertyNames(asli).forEach(function (k) {
      if (['length', 'name', 'prototype', 'caller', 'arguments'].indexOf(k) < 0) { try { Object.defineProperty(w, k, Object.getOwnPropertyDescriptor(asli, k)); } catch (e) {} }
    });
    fb[nama] = w;
  }
  bungkus('firestore', function (f) {
    if (f.__emu) return; f.__emu = 1;
    f.useEmulator('127.0.0.1', C.fsPort);
    var b0 = f.batch.bind(f);
    f.batch = function () { var b = b0(), c = b.commit.bind(b); b.commit = function () { window.__komit++; return c(); }; return b; };
  });
  bungkus('auth', function (a) {
    if (a.__emu) return; a.__emu = 1;
    a.useEmulator(C.authUrl, { disableWarnings: true });
    if (a.app.name !== '[DEFAULT]') return;   // instance tambahan (mis. skrip audit) tidak diisi masuk otomatis
    a.signInWithEmailAndPassword(C.email, C.sandi).catch(function (e) { console.error('MASUK-GAGAL ' + e.code); });
  });
})();
`;

/** Konteks peramban: SDK asli, semua jaringan luar diblokir dan dicatat. */
async function konteks(br, cfg) {
  const ctx = await br.newContext({ serviceWorkers: 'block' });
  const keluar = [];
  await ctx.route('**/*', (r) => {
    const u = new URL(r.request().url());
    if (u.hostname === '127.0.0.1' || u.hostname === 'localhost') return r.continue();
    keluar.push(r.request().url());
    return r.abort();
  });
  const dir = path.join(__dirname, 'node_modules', 'firebase');
  await ctx.route(new RegExp('gstatic\\.com/firebasejs/' + SDK_VER.replace(/\./g, '\\.') + '/firebase-(app|firestore|auth)-compat\\.js'), (r) => {
    const m = r.request().url().match(/firebase-(app|firestore|auth)-compat\.js/)[1];
    const f = path.join(dir, 'firebase-' + m + '-compat.js');
    let body = fs.readFileSync(f, 'utf8');
    if (m === 'auth') body += '\n' + TAMBALAN;
    r.fulfill({ contentType: 'application/javascript', body });
  });
  await ctx.addInitScript((c) => { window.__INTEG = c; }, cfg);
  return { ctx, keluar };
}

async function envAdmin() {
  return initializeTestEnvironment({ projectId: PROJECT, firestore: { rules: fs.readFileSync(path.join(ROOT, 'firestore.rules'), 'utf8') } });
}

/** Buat pengguna di Auth Emulator dengan uid tertentu (sesuai data seed). */
async function buatPengguna(auth, uid, email) {
  const r = await fetch('http://' + auth.host + ':' + auth.port + '/identitytoolkit.googleapis.com/v1/projects/' + PROJECT + '/accounts', {
    method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer owner' },
    body: JSON.stringify({ localId: uid, email, password: SANDI, emailVerified: true }),
  });
  if (!r.ok) throw new Error('buat pengguna gagal: ' + r.status + ' ' + (await r.text()));
}

/** Hapus semua pengguna di Auth Emulator (agar beberapa berkas uji bisa memakai uid yang sama). */
async function bersihkanPengguna(auth) {
  await fetch('http://' + auth.host + ':' + auth.port + '/emulator/v1/projects/' + PROJECT + '/accounts', { method: 'DELETE' });
}

module.exports = { bersihkanPengguna, chromium, PROJECT, SANDI, PRODUKSI, hostPort, servis, buatProxy, konteks, envAdmin, buatPengguna };
