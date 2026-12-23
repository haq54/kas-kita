/* A3: siapa bisa melihat apa, dan penjelasan kode anggota di tiap kondisi identitas. Keamanan sebenarnya diuji di rules-test. */
const { fs, BASE, cek, selesai, tenang, konteks, chromium } = require('../helpers');
const K = 'K1ROOMAA', R = 'groups/' + K + '/';
const akun = (u, mid, nim) => ({ uid: u, status: 'terverifikasi', nim, namaAkun: 'N ' + u, email: u + '@mail.test', ts: 1, mid, oleh: 'uHost' });
const seed = (cfg, extra) => Object.assign({
  ['groups/' + K]: { nama: 'Room Uji', dibuat: 1 },
  [R + 'akses/pembuat']: { uid: 'uHost' },
  [R + 'akses/roles']: { uHost: 'host', uB: 'bendahara', label: {} },
  [R + 'cfg/main']: Object.assign({ base: 10000, naik: [], periode: 'bulan', tipeAnggota: 'individu' }, cfg || {}),
  [R + 'members/mHost']: { nama: 'Hostina', nim: '1001', mulai: '2026-01', aktif: true, ts: 1 },
  [R + 'members/m1']: { nama: 'Andini', nim: '1003', mulai: '2026-01', aktif: true, ts: 1 },
  [R + 'members/m2']: { nama: 'Zulfikar', nim: '', mulai: '2026-01', aktif: true, ts: 1 },
  [R + 'akun/uHost']: akun('uHost', 'mHost', '1001'), [R + 'tautMid/mHost']: { uid: 'uHost', ts: 1, oleh: 'uHost' },
  [R + 'akun/uA']: akun('uA', 'm1', '1003'), [R + 'tautMid/m1']: { uid: 'uA', ts: 1, oleh: 'uHost' },
  [R + 'akun/uP']: { uid: 'uP', status: 'menunggu', nim: '9999', namaAkun: 'Pemohon', email: 'p@mail.test', ts: 2 },
}, extra || {});

(async () => {
  const br = await chromium.launch();
  const errs = [];
  async function buka(uid, data) {
    const ctx = await konteks(br), p = await ctx.newPage();
    p.on('pageerror', (e) => errs.push(String(e)));
    await p.addInitScript(({ data, uid }) => {
      if (!sessionStorage.getItem('__st')) { sessionStorage.setItem('__st', JSON.stringify(data)); sessionStorage.setItem('__uid', uid); }
    }, { data, uid });
    await p.goto(BASE + '?r=' + K); await tenang(p);
    return { ctx, p };
  }
  const ev = async (p, sel) => { await p.evaluate((s) => { const e = document.querySelector(s); if (e) e.click(); }, sel); await tenang(p); };
  const teks = (p) => p.locator('#view').innerText();
  const set = async (p, sub) => { await p.click('#role'); await tenang(p); await ev(p, '[data-a="sback"]'); await ev(p, '[data-go="' + sub + '"]'); };
  const keSub = async (p, sub) => { await p.click('#role'); await tenang(p); await ev(p, '[data-go="kelola"]'); await ev(p, '[data-go="' + sub + '"]'); };
  const bocor = /Andini|Zulfikar|1003|1001/;

  /* A: hanya punya kode room, dan pemohon yang menunggu: tidak ada nama/kode anggota di layar */
  let x = await buka('uBaru', seed({ kodeLabel: 'NIM' }));
  let t = await teks(x.p);
  cek('A1 belum terhubung: tanpa nama atau kode anggota lain', !bocor.test(t), t);
  cek('A2 belum terhubung: diberi tahu minta kode ke pengurus bila belum punya', /belum (punya|tahu)[^]*pengurus/i.test(t), t);
  await x.ctx.close();
  x = await buka('uP', seed());
  t = await teks(x.p);
  cek('A3 menunggu: tanpa nama atau kode anggota lain', /Menunggu persetujuan/.test(t) && !bocor.test(t), t);
  await x.ctx.close();

  /* B: anggota biasa terverifikasi: melihat nama dan kode (transparansi), tidak melihat penautan */
  x = await buka('uA', seed({ kodeLabel: 'NIM' }));
  await x.p.click('[data-t="anggota"]'); await tenang(x.p);
  t = await teks(x.p);
  cek('B1 anggota: melihat nama dan NIM anggota lain', /Zulfikar/.test(t) && /1001/.test(t), t);
  await set(x.p, 'tentang');
  t = await teks(x.p);
  cek('B2 Tentang: tidak mengaku data bisa dilihat siapa saja yang tahu kode room', !/dilihat siapa saja/.test(t), t);
  cek('B3 Tentang: menyebut siapa yang bisa membaca (pengurus, akun tertaut, pengelola aplikasi)', /pengurus/i.test(t) && /tertaut/.test(t) && /pengelola aplikasi/.test(t), t);
  await set(x.p, 'room');
  t = await teks(x.p);
  cek('B4 halaman Room: kode room saja tidak cukup, anggota perlu menautkan akun', !/supaya bisa melihat kas/.test(t) && /tautkan|menautkan/i.test(t), t);
  await x.ctx.close();

  /* C: pengurus: label room dipakai di penautan, bukan "NIM" */
  x = await buka('uHost', seed({ kodeLabel: 'No. Absen' }));
  await keSub(x.p, 'tautan');
  t = await teks(x.p);
  cek('C1 penautan memakai label room', /No\. Absen diajukan/.test(t) && !/NIM/.test(t), t);
  cek('C2 ada anggota tanpa kode: dijelaskan belum bisa menautkan akun', /1 anggota belum punya No\. Absen/.test(t), t);
  await x.ctx.close();
  x = await buka('uB', seed({ kodeLabel: 'No. Absen' }));
  await x.p.click('#role'); await tenang(x.p); await ev(x.p, '[data-go="akun"]');
  t = await teks(x.p);
  cek('C3 pengurus belum tertaut: form memakai label room', /No\. Absen/.test(t) && !/NIM(?! atau)/.test(t) && (await x.p.locator('#aji').getAttribute('placeholder')) === 'No. Absen', t);
  await x.ctx.close();

  /* D: kolom kode disembunyikan */
  x = await buka('uHost', seed({ kodeTampil: false }));
  await keSub(x.p, 'tautan');
  t = await teks(x.p);
  cek('D1 penautan: diberi tahu kolom kode disembunyikan dan cara menyalakannya', /disembunyikan/.test(t) && /Kelola anggota/.test(t), t);
  await keSub(x.p, 'anggota');
  t = await teks(x.p);
  cek('D2 pengaturan label: menjelaskan tanpa kode anggota tidak bisa menautkan akun', /tidak bisa menautkan akun/.test(t), t);
  await x.ctx.close();


  /* E: alur penautan bagi yang belum tertaut tidak menganggap NIM wajib (label room belum bisa dibaca: pakai label netral) */
  const tanpaNim = (s) => !/NIM/.test(s);
  const attr = (p) => p.evaluate(() => { const e = document.querySelector('#aji'); return e ? e.getAttribute('placeholder') + '|' + e.getAttribute('aria-label') : ''; });
  x = await buka('uBaru', seed({ kodeLabel: 'No. Absen' }));
  t = await teks(x.p);
  cek('E1 form awal: label netral, tanpa NIM di teks maupun placeholder', tanpaNim(t) && /Isi Kode Anggota persis/.test(t) && (await attr(x.p)) === 'Kode Anggota|Kode Anggota', t + ' ' + (await attr(x.p)));
  await x.p.fill('#ajn', 'Baru'); await ev(x.p, '[data-a="ajuan"]');
  t = await x.p.locator('#gmsg').innerText();
  cek('E2 pesan kosong memakai label', t === 'Isi Kode Anggota.', t);
  await x.p.evaluate(() => { const i = document.querySelector('#aji'); i.removeAttribute('maxlength'); i.value = 'x'.repeat(31); }); await ev(x.p, '[data-a="ajuan"]');
  t = await x.p.locator('#gmsg').innerText();
  cek('E3 pesan terlalu panjang memakai label', t === 'Kode Anggota maksimal 30 karakter.', t);
  await x.p.fill('#aji', '55'); await ev(x.p, '[data-a="ajuan"]');
  t = await teks(x.p);
  cek('E4 layar menunggu memakai label', tanpaNim(t) && /Kode Anggota yang kamu isi/.test(t), t);
  await x.ctx.close();
  for (const st of ['ditolak', 'perlu-ulang']) {
    x = await buka('uT', seed({}, { [R + 'akun/uT']: { uid: 'uT', status: st, nim: '5', namaAkun: 'Tono', email: 't@mail.test', ts: 3 } }));
    t = await teks(x.p);
    cek('E5 ' + st + ': tanpa NIM', tanpaNim(t) && /Kode Anggota/.test(t), t);
    await x.ctx.close();
  }
  x = await buka('uHost', seed({ kodeLabel: 'No. Absen' }, { [R + 'akses/roles']: { uHost: 'host', label: {} }, [R + 'akun/uHost']: { uid: 'uHost', status: 'menunggu', nim: '1001', namaAkun: 'Hostina', email: 'h@mail.test', ts: 1 }, [R + 'tautMid/mHost']: undefined }));
  await x.p.click('#role'); await tenang(x.p); await ev(x.p, '[data-go="akun"]');
  t = await teks(x.p);
  cek('E6 petunjuk pengurus tunggal memakai label room', tanpaNim(t) && /harus sudah punya No\. Absen/.test(t), t);
  await x.ctx.close();

  /* F: yang keluar dari aplikasi tanpa kode anggota; tampilan internal pengurus tetap memuatnya */
  const iur = { [R + 'iur/i1']: { nama: 'Kaos', per: 50000, tenggat: '', tutup: false, ts: 1 }, [R + 'ipay/p1']: { iid: 'i1', mid: 'm1', jumlah: 20000, tgl: '2026-12-01', ts: 1 } };
  x = await buka('uHost', seed({ kodeLabel: 'NIM' }, iur));
  const kode = /1001|1003|NIM/;
  await x.p.click('[data-t="home"]'); await tenang(x.p);
  await ev(x.p, '[data-a="rem"]');
  const rt = await x.p.locator('#rt').inputValue();
  const wa = decodeURIComponent((await x.p.locator('a[href^="https://wa.me/"]').getAttribute('href')).split('text=')[1]);
  cek('F1 pengingat (salin dan WhatsApp): nama dan tunggakan ada, kode tidak', /Andini - kurang Rp/.test(rt) && /Zulfikar - kurang/.test(rt) && !kode.test(rt) && wa === rt, rt);
  cek('F1b tanpa metode bayar: hanya ajakan bayar tunai, tanpa tombol transfer', /\n\nSilakan serahkan pembayaran langsung kepada Bendahara\.\n\nTerima kasih\.$/.test(rt) && !/Transfer|Saya sudah bayar/.test(rt), rt);
  const y = await buka('uHost', seed({}, { [R + 'cfg/bayar']: { dompet: 'GoPay', nomor: '0812000111', an: 'Joseph', ts: 1 } }));
  await ev(y.p, '[data-a="rem"]');
  const rt2 = await y.p.locator('#rt').inputValue();
  cek('F1c ada metode bayar: cara tunai dan transfer, nomor tidak ikut tersalin', /• Tunai: Serahkan pembayaran langsung kepada Bendahara\./.test(rt2) && /• Transfer: [^\n]*lihat detail pembayaran pada bagian "Metode pembayaran"[^\n]*"Saya sudah bayar"/.test(rt2) && !/0812000111/.test(rt2), rt2);
  await y.ctx.close();
  /* G: bank dan dompet digital sama-sama tampil, tanpa istilah yang mengunci ke dompet */
  for (const nama of ['GoPay', 'BCA']) {
    const z = await buka('uA', seed({}, { [R + 'cfg/bayar']: { dompet: nama, nomor: '1234567890', an: 'Joseph', ts: 1 } }));
    let k = await z.p.locator('.c-bayar').innerText();
    cek('G1 ' + nama + ': kartu anggota netral', /Metode pembayaran/.test(k) && k.split('Metode pembayaran').length === 2 && k.indexOf('Penyedia: ' + nama) > -1 && !/dompet|rekening/i.test(k), k);
    await ev(z.p, '[data-a="byb"]');
    k = await z.p.locator('.c-bayar').innerText();
    cek('G2 ' + nama + ': pengingat pertama menyebut bank atau dompet digital', /nama bank atau dompet digital/.test(k), k);
    await ev(z.p, '[data-a="byn"]'); await ev(z.p, '[data-a="byn"]');
    k = await z.p.locator('.c-bayar').innerText();
    cek('G2b ' + nama + ': pengingat ketiga mengarahkan ke tombol "Saya sudah bayar"', /3 dari 3[^]*tekan "Saya sudah bayar"/.test(k) && !/langsung ke bendahara/.test(k), k);
    await z.p.check('#bysetuju'); await ev(z.p, '[data-a="byn"]');
    k = await z.p.locator('.c-bayar').innerText();
    cek('G3 ' + nama + ': nomor tampil dengan nama penyedia', k.indexOf('Nomor ' + nama) > -1 && /1234567890/.test(k) && !/rekening/i.test(k) && /kirim lewat "Saya sudah bayar"/.test(k) && (await z.p.locator('#kkirim').count()) === 1, k);
    await z.ctx.close();
  }
  /* akun tanpa anggota tertaut (pengurus) tidak diarahkan ke tombol yang tidak ada */
  const v = await buka('uB', seed({}, { [R + 'cfg/bayar']: { dompet: 'BCA', nomor: '1234567890', an: '', ts: 1 } }));
  await ev(v.p, '[data-a="byb"]'); await ev(v.p, '[data-a="byn"]'); await ev(v.p, '[data-a="byn"]');
  let kv = await v.p.locator('.c-bayar').innerText();
  cek('G3b belum tertaut: pengingat ketiga mengarahkan ke bendahara', /tunjukkan bukti itu ke bendahara/.test(kv) && !/Saya sudah bayar/.test(kv), kv);
  await v.ctx.close();
  const w = await buka('uHost', seed());
  await keSub(w.p, 'bayar');
  let st = await teks(w.p);
  cek('G4 pengaturan: keterangan dan isian mendukung bank dan dompet digital',
    /Metode pembayaran/.test(st) && /bank atau dompet digital/.test(st) && (await w.p.locator('#bd').getAttribute('placeholder')).indexOf('bank atau dompet digital') > -1 && (await w.p.locator('#bn').getAttribute('placeholder')) === 'Nomor pembayaran', st);
  await ev(w.p, '[data-a="bsim"]');
  st = await w.p.locator('#bmsg').innerText();
  cek('G5 pesan isian kosong netral', st === 'Isi nama bank atau dompet digital dan nomor pembayaran (minimal 5 angka).', st);
  await w.p.fill('#bd', 'BCA'); await w.p.fill('#bn', '1234567890'); await ev(w.p, '[data-a="bsim"]');
  const simpanan = await w.p.evaluate((k) => window.__store[k], R + 'cfg/bayar');
  cek('G6 bank tersimpan dengan struktur data yang sama', !!simpanan && Object.keys(simpanan).sort().join() === 'an,dompet,nomor,ts' && simpanan.dompet === 'BCA', JSON.stringify(simpanan));
  await w.ctx.close();
  const unduh = async (aksi, id) => {
    const [dl] = await Promise.all([x.p.waitForEvent('download', { timeout: 4000 }), x.p.evaluate(([a, id]) => { const b = document.createElement('button'); b.dataset.a = a; if (id) b.dataset.id = id; document.querySelector('#view').appendChild(b); b.click(); b.remove(); }, [aksi, id])]);
    return fs.readFileSync(await dl.path(), 'utf8');
  };
  let c = await unduh('xc');
  cek('F2 CSV rekap kas: nama dan kurang ada, kode tidak', /Andini/.test(c) && /"Kurang"/.test(c) && !/"1003"|"1001"|NIM/.test(c), c);
  c = await unduh('ibu', 'i1');
  cek('F3 CSV iuran: nama dan kurang ada, kode tidak', /"Andini","Kurang","20000","30000"/.test(c) && !/"1003"|"1001"|NIM/.test(c), c);
  await x.p.evaluate(() => { window.print = () => { window.__cetak = document.querySelector('#cetak').textContent; }; });
  await x.p.evaluate(() => { const b = document.createElement('button'); b.dataset.a = 'xp'; document.querySelector('#view').appendChild(b); b.click(); b.remove(); }); await x.p.waitForFunction(() => window.__cetak, null, { timeout: 4000 }).catch(() => {});
  c = await x.p.evaluate(() => window.__cetak || '');
  cek('F4 cetak/PDF: nama ada, kode tidak', /Andini/.test(c) && !kode.test(c), c);
  await x.p.click('[data-t="anggota"]'); await tenang(x.p);
  t = await teks(x.p);
  cek('F5 daftar anggota pengurus tetap menampilkan kode', /1001/.test(t) && /1003/.test(t), t);
  await keSub(x.p, 'anggota');
  await x.p.evaluate(() => { navigator.clipboard.writeText = (s) => { window.__salin = s; return Promise.resolve(); }; });
  await ev(x.p, '[data-a="ksalin"]');
  c = await x.p.evaluate(() => window.__salin || '');
  cek('F6 "Salin daftar kode" (alat distribusi kode pengurus) tetap memuat kode', /Andini: 1003/.test(c), c);
  await x.ctx.close();

  cek('Z tanpa error halaman', !errs.length, errs.join(' | '));
  await br.close();
  selesai();
})();
