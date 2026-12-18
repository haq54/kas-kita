/* Pagar nama global terhadap lingkungan peramban (Chromium):
 * (1) calon nama global app.js (bila IIFE-nya dilepas) dan nama global nyata tidak boleh bentrok dengan properti window bawaan;
 * (2) setiap nama yang dipakai tapi tidak dideklarasikan di berkas mana pun (kecuali dijaga typeof) harus benar-benar ada di window
 *     (menangkap salah ketik / variabel global tak sengaja / nama yang hilang saat berkas dipecah). */
const fs = require('fs'), path = require('path');
const { BASE, cek, selesai, tenang, buka } = require('../helpers');
const A = require('../static/analisis');
const M = require('../static/muat');
// Berkas yang direncanakan dipecah. Setelah app.js dipecah, tambahkan berkas hasilnya; nama global nyata sudah otomatis ikut diperiksa.
const BERKAS_DIPECAH = ['app.js'];
(async () => {
  const skrip = M.skripLokal().filter((s) => fs.existsSync(path.join(M.ROOT, s.nama)));
  const G = A.gabungan(skrip.map((s) => ({ nama: s.nama, src: M.baca(s.nama) })));
  const calon = new Set(G.global);
  G.per.filter((a) => BERKAS_DIPECAH.indexOf(a.berkas) > -1).forEach((a) => a.nama.forEach((n) => calon.add(n)));
  const takPasti = [...G.takTerselesaikan].filter(([, v]) => !v.tipeof).map(([n]) => n);
  const { br, ctx } = await buka();
  const kosong = await ctx.newPage(); await kosong.goto('about:blank');
  const bentrok = await kosong.evaluate((n) => n.filter((x) => x in window), [...calon]);
  cek('W1 ' + calon.size + ' nama calon global tidak bentrok dengan properti window bawaan', bentrok.length === 0, bentrok.join(', '));
  const p = await ctx.newPage(); await p.addInitScript(() => { sessionStorage.setItem('__uid', 'uHost'); });
  await p.goto(BASE + ''); await tenang(p);
  const hilang = await p.evaluate((n) => n.filter((x) => !(x in window)), takPasti);
  cek('W2 ' + takPasti.length + ' nama yang dipakai tanpa deklarasi semuanya ada di window (peramban atau pustaka)', hilang.length === 0, hilang.join(', '));
  await br.close();
  selesai();
})();
