/* Menjalankan semua uji frontend: server statis (Node, tanpa Python), tiap berkas uji dalam proses terpisah, ringkasan + waktu. */
const http = require('http');
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');

/* Proses anak dijalankan tak-serempak: spawnSync akan memblokir server statis di proses yang sama. */
function jalankan(berkas, base) {
  return new Promise((resolve) => {
    const c = spawn(process.execPath, [berkas], { env: Object.assign({}, process.env, { BASE_URL: base }) });
    let out = '';
    const batas = setTimeout(() => { out += '\nBATAS WAKTU 180 detik terlampaui\n'; c.kill('SIGKILL'); }, 180000);
    c.stdout.on('data', (d) => { out += d; }); c.stderr.on('data', (d) => { out += d; });
    c.on('close', (status) => { clearTimeout(batas); resolve({ status, out }); });
  });
}

const ROOT = path.resolve(__dirname, '..');
const TIPE = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const filter = process.argv[2];            // opsional: bagian nama berkas, mis. "kode-acak"

const server = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]);
  if (p.endsWith('/')) p += 'index.html';
  const f = path.join(ROOT, p);
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': TIPE[path.extname(f)] || 'application/octet-stream' });
  fs.createReadStream(f).pipe(res);
});

server.listen(0, '127.0.0.1', async () => {
  const base = 'http://127.0.0.1:' + server.address().port + '/';
  const berkas = fs.readdirSync(path.join(__dirname, 'tests')).filter((n) => n.endsWith('.test.js') && (!filter || n.includes(filter))).sort();
  const hasil = [], mulai = Date.now();
  for (const n of berkas) {
    const t0 = Date.now();
    const r = await jalankan(path.join(__dirname, 'tests', n), base);
    const out = r.out;
    const lulus = (out.match(/^LULUS /gm) || []).length, gagal = (out.match(/^GAGAL /gm) || []).length;
    const ok = r.status === 0 && gagal === 0 && lulus > 0;
    hasil.push({ n, ok, lulus, gagal, ms: Date.now() - t0 });
    if (!ok) console.log('\n===== ' + n + ' =====\n' + out.split('\n').filter((l) => !/^LULUS /.test(l) && !/fonts\.googleapis|\[agent-proxy\]/.test(l)).join('\n'));
  }
  server.close();
  console.log('\nBerkas uji'.padEnd(46) + 'lulus  gagal  detik');
  hasil.forEach((h) => console.log((h.ok ? 'OK    ' : 'GAGAL ') + h.n.padEnd(40) + String(h.lulus).padStart(5) + String(h.gagal).padStart(7) + String((h.ms / 1000).toFixed(1)).padStart(8)));
  const jml = hasil.reduce((a, h) => ({ l: a.l + h.lulus, g: a.g + h.gagal }), { l: 0, g: 0 });
  console.log('\nTotal: ' + jml.l + ' lulus, ' + jml.g + ' gagal, ' + ((Date.now() - mulai) / 1000).toFixed(1) + ' detik');
  process.exit(hasil.every((h) => h.ok) && hasil.length ? 0 : 1);
});
