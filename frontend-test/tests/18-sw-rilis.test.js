/* Aturan rilis untuk strategi sw.js (cache-first per versi): karena berkas situs dilayani dari cache versi, isi berkas yang tersimpan baru
 * berganti bila nama cache V naik. Tes ini menjaga: (1) semua berkas yang dipakai index.html ada di SHELL (offline lengkap),
 * (2) isi berkas SHELL berubah => V WAJIB naik (fixtures/rilis.json), (3) skipWaiting hanya dari pesan pengguna.
 * Memperbarui fixture sesudah menaikkan V: ULANG_SNAPSHOT=1 node tests/18-sw-rilis.test.js (ditolak bila isi berubah tetapi V sama). */
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const { cek, selesai } = require('../helpers');
const A = require('../static/analisis');
const M = require('../static/muat');

const html = M.baca('index.html'), sw = M.baca('sw.js');
const shellLengkap = (sw.match(/SHELL=\[([^\]]*)\]/) || [, ''])[1].match(/'[^']+'/g).map((x) => x.slice(1, -1));
const acuan = [...html.matchAll(/\b(?:src|href)="([^"#]+)"/g)].map((m) => m[1]).filter((u) => !/^(https?:|data:|mailto:|\/\/)/.test(u) && !/['+<>]/.test(u));
const tidakAda = acuan.filter((u) => shellLengkap.indexOf(u) < 0);
cek('R1 semua berkas lokal yang dirujuk index.html ada di SHELL sw.js (' + acuan.length + ' acuan)', acuan.length > 0 && tidakAda.length === 0, 'tidak ada di SHELL: ' + tidakAda.join(', '));
const hilang = shellLengkap.filter((u) => u !== './' && !fs.existsSync(path.join(M.ROOT, u.split('?')[0])));
cek('R2 setiap entri SHELL benar-benar ada di repo', hilang.length === 0, hilang.join(', '));

const V = (sw.match(/var V='([^']+)'/) || [])[1];
const h = crypto.createHash('sha256');
shellLengkap.forEach((u) => { const n = u === './' ? 'index.html' : u.split('?')[0]; h.update(n + '\0'); h.update(fs.readFileSync(path.join(M.ROOT, n))); h.update('\0'); });
const hash = h.digest('hex');
const fx = path.join(__dirname, '..', 'fixtures', 'rilis.json');
let tersimpan = null; try { tersimpan = JSON.parse(fs.readFileSync(fx, 'utf8')); } catch (e) { /* belum ada */ }
if (process.env.ULANG_SNAPSHOT) {
  if (tersimpan && tersimpan.V === V && tersimpan.hash !== hash) { console.log('DITOLAK: isi berkas SHELL berubah tetapi V masih ' + V + '. Naikkan V (dan ?v= di index.html dan SHELL) dulu.'); process.exitCode = 1; return; }
  fs.writeFileSync(fx, JSON.stringify({ V, hash }, null, 1) + '\n'); tersimpan = { V, hash };
}
let pesan = '';
if (!tersimpan) pesan = 'fixtures/rilis.json belum ada (ULANG_SNAPSHOT=1)';
else if (tersimpan.V === V && tersimpan.hash !== hash) pesan = 'isi berkas SHELL berubah tetapi nama cache V masih ' + V + ': naikkan V (dan ?v=), lalu ULANG_SNAPSHOT=1';
else if (tersimpan.V !== V || tersimpan.hash !== hash) pesan = 'fixture rilis belum diperbarui untuk V=' + V + ' (ULANG_SNAPSHOT=1)';
cek('R3 isi berkas SHELL berubah => nama cache V naik (V=' + V + ')', pesan === '', pesan);

const ast = A.urai(sw), panggilan = [];
(function jalan(n, ind) { if (!n || typeof n.type !== 'string') return; if (n.type === 'CallExpression' && n.callee.type === 'MemberExpression' && n.callee.property.name === 'skipWaiting') panggilan.push(ind.slice()); const baru = (n.type === 'FunctionExpression' || n.type === 'FunctionDeclaration') ? ind.concat([n]) : ind; Object.keys(n).forEach((k) => { const v = n[k]; if (Array.isArray(v)) v.forEach((x) => jalan(x, baru)); else if (v && typeof v.type === 'string') jalan(v, baru); }); })(ast, []);
const dalam = panggilan.length === 1 ? sw.slice(panggilan[0][panggilan[0].length - 1].start, panggilan[0][panggilan[0].length - 1].end) : '';
cek('R4 skipWaiting() hanya ada satu, di dalam penangan pesan yang memeriksa t===\'aktifkan\' (tidak pernah otomatis)', panggilan.length === 1 && /t==='aktifkan'/.test(dalam), 'panggilan: ' + panggilan.length);
cek('R5 jenis pesan sama di app.js dan sw.js', /t: 'aktifkan'/.test(M.baca('app.js')) && /t==='aktifkan'/.test(sw));
selesai();
