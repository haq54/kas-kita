/* Atribusi pelaku (logPelaku): dikirim terpisah, gagalnya tidak mengganggu transaksi dan tidak menggandakan; tanpa bukti = "tidak tercatat".
 * Rules-nya sendiri diuji di rules-test (Emulator); di sini hanya perilaku aplikasi. */
const H = require('../helpers');
const K = 'K1ROOMAA', R = 'groups/' + K + '/', DEV = 'bjA3cKodmmfTmgh7tjWPdQoLmKb2';
const akun = (uid, mid) => ({ uid, status: 'terverifikasi', nim: '1', namaAkun: 'Akun ' + uid, email: uid + '@mail.test', ts: 1, mid, oleh: 'uHost000' });
const seed = { ['groups/' + K]: { nama: 'Kas B', dibuat: 1 }, [R + 'akses/pembuat']: { uid: 'uHost000' },
  [R + 'akses/roles']: { uHost000: 'host', uBen00000: 'bendahara', label: {} },
  [R + 'cfg/main']: { base: 5000, naik: [], periode: 'minggu', tipeAnggota: 'individu' },
  [R + 'members/mB']: { nama: 'Bela', nim: '1', mulai: '2026-12-14', aktif: true, ts: 1 },
  [R + 'akun/uBen00000']: akun('uBen00000', 'mB'), [R + 'tautMid/mB']: { uid: 'uBen00000', ts: 1, oleh: 'uHost000' },
  [R + 'akun/uHost000']: akun('uHost000', 'mH'), [R + 'members/mH']: { nama: 'Hana', nim: '1', mulai: '2026-12-14', aktif: true, ts: 1 } };
(async () => {
  const br = await H.chromium.launch(), errs = [];
  async function buka({ uid = 'uBen00000', opt = {}, tambah = {} } = {}) {
    const ctx = await H.konteks(br, { viewport: { width: 360, height: 700 } }), p = await ctx.newPage(); p.on('pageerror', (e) => errs.push(e.message));
    await p.addInitScript(({ s, uid, opt }) => { if (!sessionStorage.getItem('__st')) { sessionStorage.setItem('__st', JSON.stringify(s)); sessionStorage.setItem('__uid', uid); sessionStorage.setItem('__opt', JSON.stringify(opt)); } },
      { s: Object.assign({}, seed, tambah), uid, opt });
    await p.goto(H.BASE + '?r=' + K); await H.tenang(p);
    return { ctx, p };
  }
  const catat = async (p, ket) => { await p.click('#nav [data-t="catat"]'); await H.tenang(p); await p.fill('#lk', ket); await p.fill('#lj', '7000'); await p.click('#fl button'); await H.tenang(p); };
  const server = (p) => p.evaluate((R) => { const s = window.__srvGet(), a = (c) => Object.keys(s).filter((k) => k.indexOf(R + c + '/') === 0).map((k) => Object.assign({ id: k.split('/').pop() }, s[k]));
    return { exp: a('exp'), log: a('log'), pelaku: a('logPelaku') }; }, R);
  const oleh = async (p, ket) => { await p.click('#nav [data-t="laporan"]'); await H.tenang(p); return p.evaluate((ket) => { const e = [...document.querySelectorAll('#view .pv.hs')].find((x) => x.textContent.includes(ket)); return e ? e.querySelector('.pelaku').textContent : ''; }, ket); };
  const layar = (p) => p.evaluate(() => document.body.innerText);
  const commit = (p) => p.evaluate(() => JSON.parse(sessionStorage.getItem('__b') || '[]').length);
  const kunci = (p) => p.evaluate(() => Object.keys(localStorage).filter((k) => k.indexOf('kk-op:') === 0).length);
  const satu = (s) => s.exp.length === 1 && s.log.length === 1;

  let x = await buka(); await catat(x.p, 'uji satu');
  let s = await server(x.p), q = s.pelaku[0] || {}, o = await oleh(x.p, 'uji satu');
  H.cek('1 berhasil: satu logPelaku ber-ID sama dengan log, berisi uid, peran, mid, nama, jam server', satu(s) && s.pelaku.length === 1 && q.id === s.log[0].id && q.uid === 'uBen00000' && q.peran === 'bendahara' && q.mid === 'mB' && q.nama === 'Bela' && typeof q.srv === 'number' && typeof s.log[0].srv === 'number', JSON.stringify(s));
  H.cek('2 tampilan: peran dan nama saat itu', /· saat tercatat di server: Bendahara, di daftar anggota: Bela$/.test(o), o);
  await x.ctx.close();

  x = await buka({ opt: { tolakPelaku: true } }); await catat(x.p, 'uji gagal');
  s = await server(x.p); let t = await layar(x.p);
  H.cek('3 logPelaku ditolak: transaksi dan log tetap tersimpan sekali, tanpa pesan gagal atau kartu tunggu', satu(s) && !s.pelaku.length && !/Gagal|Menunggu konfirmasi/.test(t) && (await kunci(x.p)) === 0 && (await commit(x.p)) === 1, JSON.stringify([s, await commit(x.p)]));
  o = await oleh(x.p, 'uji gagal');
  H.cek('4 tanpa atribusi: "peran tidak tercatat", tanpa menebak peran atau nama', /· peran tidak tercatat$/.test(o) && !/Bendahara|Bela|sekarang/.test(o), o);
  await x.p.reload(); await H.tenang(x.p); s = await server(x.p);
  H.cek('5 muat ulang: tidak ada kirim ulang, tetap satu transaksi', satu(s) && (await commit(x.p)) === 1, JSON.stringify(s));
  await x.ctx.close();

  x = await buka({ opt: { rulesLama: true } }); await catat(x.p, 'uji lama'); s = await server(x.p); t = await layar(x.p);
  H.cek('6 Rules belum di-deploy: transaksi tersimpan, log berbentuk lama (tanpa srv), tanpa logPelaku', satu(s) && !s.pelaku.length && Object.keys(s.log[0]).sort().join() === 'aksi,id,kat,ket,ts,uid' && !/Gagal/.test(t), JSON.stringify(s));
  await x.ctx.close();

  x = await buka(); await x.p.evaluate(() => window.__opt({ tolak: true })); await catat(x.p, 'uji ulang');
  s = await server(x.p);
  H.cek('7 batch utama ditolak: tidak ada data, log, maupun atribusi yatim', !s.exp.length && !s.log.length && !s.pelaku.length && (await kunci(x.p)) === 1, JSON.stringify(s));
  await x.p.evaluate(() => window.__opt({ tolak: false })); await x.p.click('#nav [data-t="catat"]'); await H.tenang(x.p);
  await x.p.click('[data-a="opcek"], [data-a="opkirim"]'); await H.tenang(x.p);
  if (await x.p.locator('[data-a="opkirim"]').count()) { await x.p.click('[data-a="opkirim"]'); await H.tenang(x.p); }
  await H.tungguTeks(x.p, /Tersimpan/); s = await server(x.p);
  H.cek('8 kirim ulang: tepat satu transaksi, satu log, satu atribusi', satu(s) && s.pelaku.length === 1 && s.pelaku[0].id === s.log[0].id, JSON.stringify(s));
  await x.ctx.close();

  x = await buka(); await x.p.evaluate(() => window.__net(false)); await catat(x.p, 'uji offline');
  o = await oleh(x.p, 'uji offline');
  H.cek('9 offline: atribusi yang belum diterima server tidak ditampilkan', /· peran tidak tercatat$/.test(o), o);
  await x.p.evaluate(() => window.__net(true)); await H.tenang(x.p); s = await server(x.p); o = await oleh(x.p, 'uji offline');
  H.cek('10 online lagi: satu transaksi, satu atribusi, baru ditampilkan', satu(s) && s.pelaku.length === 1 && /saat tercatat di server: Bendahara/.test(o), o + ' ' + JSON.stringify(s));
  await x.ctx.close();

  const l = (ket, o) => Object.assign({ ts: Date.now(), aksi: 'Catat kas', ket, kat: 'keuangan', uid: 'uBen00000', srv: 1000000 }, o);
  const pl = (o) => Object.assign({ uid: 'uBen00000', peran: 'host', srv: 1000001, mid: 'mB', nama: 'Pak Ketua' }, o);
  const lama = l('tanpa jam server'); delete lama.srv;
  x = await buka({ tambah: { [R + 'log/a']: lama, [R + 'logPelaku/a']: pl(), [R + 'log/b']: l('uid beda'), [R + 'logPelaku/b']: pl({ uid: 'uHost000' }),
    [R + 'log/c']: l('ditempel belakangan'), [R + 'logPelaku/c']: pl({ srv: 1000000 + 6 * 60000 }), [R + 'log/d']: l('lebih tua dari log'), [R + 'logPelaku/d']: pl({ srv: 999999 }) } });
  const semua = [await oleh(x.p, 'tanpa jam server'), await oleh(x.p, 'uid beda'), await oleh(x.p, 'ditempel belakangan'), await oleh(x.p, 'lebih tua dari log')];
  H.cek('11 atribusi yang tidak terikat sah (log lama, uid beda, terlambat, lebih tua) diabaikan', semua.every((v) => /· peran tidak tercatat$/.test(v)), JSON.stringify(semua));
  await x.ctx.close();

  x = await buka({ uid: DEV, tambah: { [R + 'akses/roles']: { uHost000: 'host', [DEV]: 'bendahara', label: {} } } }); await catat(x.p, 'uji dev'); s = await server(x.p); o = await oleh(x.p, 'uji dev');
  H.cek('12 Dev: tanpa logPelaku, tampil "Dev"', satu(s) && !s.pelaku.length && o === 'oleh Dev', o + ' ' + JSON.stringify(s.pelaku));
  await x.ctx.close();

  const klik = async (sel) => { await x.p.evaluate((q) => document.querySelector(q).click(), sel); await H.tenang(x.p); };
  x = await buka({ uid: 'uHost000' });
  await x.p.click('#role'); await H.tenang(x.p); await klik('[data-go="kelola"]'); await klik('[data-go="anggota"]');
  await x.p.fill('#an', 'Anggota Baru'); await klik('[data-a="aok"]'); s = await server(x.p);
  H.cek('13 jalur simpan() biasa (tambah anggota): log dan atribusi berpasangan', s.log.length === 1 && s.pelaku.length === 1 && s.pelaku[0].id === s.log[0].id && s.pelaku[0].peran === 'host' && s.pelaku[0].nama === 'Hana', JSON.stringify(s));
  await x.ctx.close();

  /* ---- snapshot dibekukan saat tombol pertama, bertahan setelah aplikasi dimulai ulang ---- */
  const entri = (p, f) => p.evaluate((f) => { const k = Object.keys(localStorage).find((x) => x.indexOf('kk-op:') === 0), e = JSON.parse(localStorage.getItem(k)); if (f === 'hapus') { delete e.atr; localStorage.setItem(k, JSON.stringify(e)); } return e.atr; }, f);
  const kirimUlang = async (p) => { await p.click('#nav [data-t="catat"]'); await H.tenang(p); await p.click('[data-a="opcek"], [data-a="opkirim"]'); await H.tenang(p);
    if (await p.locator('[data-a="opkirim"]').count()) { await p.click('[data-a="opkirim"]'); await H.tenang(p); } await H.tungguTeks(p, /Tersimpan/); };
  const gagalDulu = async (ket) => { const x = await buka(); await x.p.evaluate(() => window.__opt({ tolak: true })); await catat(x.p, ket); await x.p.evaluate(() => window.__opt({ tolak: false })); return x; };
  const ubah = (p) => p.evaluate((R) => { window.__srvPut(R + 'akses/roles', { uHost000: 'bendahara', uBen00000: 'host', label: {} }); window.__srvPut(R + 'members/mB', { nama: 'Nama Baru', nim: '1', mulai: '2026-12-14', aktif: true, ts: 1 }); }, R);

  x = await gagalDulu('uji beku');
  const beku = await entri(x.p);
  await ubah(x.p); await x.p.reload(); await H.tenang(x.p);
  const sesudah = await entri(x.p); await kirimUlang(x.p); s = await server(x.p); q = s.pelaku[0] || {};
  const dicoba = await x.p.evaluate(() => (window.__kirimAtr || []).map((d) => [d.uid, d.peran, d.mid, d.nama].join('|')));
  o = await oleh(x.p, 'uji beku');
  H.cek('14 jabatan dan nama berubah lalu aplikasi dimulai ulang: kirim ulang mengirim snapshot lama apa adanya, server MENOLAKNYA, transaksi tetap sekali',
    JSON.stringify(beku) === '{"uid":"uBen00000","peran":"bendahara","mid":"mB","nama":"Bela"}' && JSON.stringify(sesudah) === JSON.stringify(beku) &&
    JSON.stringify(dicoba) === '["uBen00000|bendahara|mB|Bela"]' && satu(s) && !s.pelaku.length && /· peran tidak tercatat$/.test(o), JSON.stringify([beku, sesudah, dicoba, s.pelaku, o]));
  await x.ctx.close();

  x = await gagalDulu('uji tanpa snapshot'); await entri(x.p, 'hapus'); await x.p.reload(); await H.tenang(x.p); await kirimUlang(x.p); s = await server(x.p);
  H.cek('15 entri lama tanpa snapshot: transaksi tetap tersimpan sekali, TIDAK dibuatkan atribusi dari keadaan sekarang', satu(s) && !s.pelaku.length, JSON.stringify(s.pelaku));
  await x.ctx.close();

  /* ---- urutan tulis: batch utama lambat diterima server ---- */
  const percobaan = (p) => p.evaluate(() => (window.__kirimAtr || []).length);
  const lepas = async (p) => { await p.evaluate(() => { window.__opt({ tahanBatch: false }); window.__net(true); }); await H.tenang(p); };
  x = await buka(); await x.p.evaluate(() => window.__opt({ tahanBatch: true })); await catat(x.p, 'uji lambat');
  let n = await percobaan(x.p); s = await server(x.p);
  H.cek('16 batch utama belum diterima server: atribusi belum dikirim sama sekali', n === 0 && !s.log.length && !s.pelaku.length, JSON.stringify([n, s]));
  await lepas(x.p); n = await percobaan(x.p); s = await server(x.p);
  H.cek('17 sesudah diterima: tepat satu atribusi, langsung lolos, satu transaksi', n === 1 && satu(s) && s.pelaku.length === 1 && s.pelaku[0].id === s.log[0].id, JSON.stringify([n, s]));
  await x.ctx.close();

  x = await buka(); await x.p.evaluate(() => window.__opt({ tahanBatch: true })); await catat(x.p, 'uji lambat muat');
  await x.p.evaluate(() => window.__opt({ tahanBatch: false })); await x.p.reload(); await H.tenang(x.p); s = await server(x.p);
  H.cek('18 aplikasi dimulai ulang sebelum konfirmasi: sesudah terkonfirmasi, atribusi menyusul dari snapshot tersimpan, tetap sekali', satu(s) && s.pelaku.length === 1 && (await percobaan(x.p)) === 1 && (await kunci(x.p)) === 0, JSON.stringify(s));
  await x.ctx.close();

  x = await buka({ uid: 'uHost000' });
  await x.p.click('#role'); await H.tenang(x.p); await klik('[data-go="kelola"]'); await klik('[data-go="anggota"]');
  await x.p.evaluate(() => window.__opt({ tahanBatch: true })); await x.p.fill('#an', 'Anggota Lambat'); await klik('[data-a="aok"]');
  n = await percobaan(x.p); await lepas(x.p); s = await server(x.p);
  H.cek('19 jalur simpan() biasa: atribusi juga menunggu log diterima', n === 0 && (await percobaan(x.p)) === 1 && s.log.length === 1 && s.pelaku.length === 1, JSON.stringify([n, s]));
  await x.ctx.close();

  /* ---- pembacaan hemat, berdasarkan ID log yang ditampilkan ---- */
  const baca = (p) => p.evaluate(() => ({ minta: (window.__atr || []).map((m) => Array.isArray(m) ? m.length : 'periksa' + m), aktif: window.__pendengar('/logPelaku') }));
  const tab = async (p, t) => { await p.click('#nav [data-t="' + t + '"]'); await H.tenang(p); };
  x = await buka(); let b = await baca(x.p);
  H.cek('20 pengurus membuka aplikasi: satu pemeriksaan 1 dokumen, langsung dilepas', JSON.stringify(b) === '{"minta":["periksa1"],"aktif":0}', JSON.stringify(b));
  await catat(x.p, 'uji baca'); await tab(x.p, 'laporan'); await tab(x.p, 'home'); await tab(x.p, 'laporan'); await tab(x.p, 'catat'); await tab(x.p, 'laporan'); b = await baca(x.p);
  H.cek('21 Laporan dibuka berkali-kali: ID yang sama tidak diminta ulang', JSON.stringify(b) === '{"minta":["periksa1",1],"aktif":1}', JSON.stringify(b));
  await catat(x.p, 'uji baca dua'); await tab(x.p, 'laporan'); b = await baca(x.p);
  H.cek('22 catatan baru: hanya ID barunya yang diminta, atribusinya tampil', JSON.stringify(b.minta) === '["periksa1",1,1]' && /saat tercatat di server: Bendahara/.test(await oleh(x.p, 'uji baca dua')), JSON.stringify(b));
  await x.ctx.close();

  /* 110 log: urutan ts berlawanan dengan urutan srv. Yang tampil = 100 ts terbaru, dan atribusinya harus ikut walau srv-nya paling tua. */
  const banyak = {}, dulu = Date.now() - 3600000;
  for (let i = 0; i < 110; i++) {
    const id = 'n' + String(i).padStart(3, '0'), srv = dulu - i * 1000;
    banyak[R + 'log/' + id] = l('catatan ' + id, { ts: dulu + i, srv });
    banyak[R + 'logPelaku/' + id] = pl({ srv: srv + 1, peran: 'bendahara', nama: 'Bela' });
  }
  x = await buka({ uid: 'uA000000', tambah: Object.assign({ [R + 'akun/uA000000']: akun('uA000000', 'm1'), [R + 'members/m1']: { nama: 'Andi', nim: '1', mulai: '2026-12-14', aktif: true, ts: 1 } }, banyak) });
  b = await baca(x.p); await tab(x.p, 'laporan');
  const minta = await x.p.evaluate(() => (window.__atr || []).slice()), ids = [].concat(...minta);
  H.cek('23 anggota biasa: tanpa bacaan saat buka; di Laporan dipecah per 30 ID', b.minta.length === 0 && JSON.stringify(minta.map((m) => m.length)) === '[30,30,30,10]', JSON.stringify([b, minta.map((m) => m.length)]));
  const tampil = await x.p.evaluate(() => [...document.querySelectorAll('#view .pv.hs .pelaku')].map((e) => e.textContent));
  H.cek('24 tepat ID yang ditampilkan yang diminta (bukan 100 srv terbaru), semuanya beratribusi', new Set(ids).size === 100 && !ids.includes('n009') && ids.includes('n010') && ids.includes('n109') &&
    tampil.length === 100 && tampil.every((v) => /saat tercatat di server: Bendahara/.test(v)), JSON.stringify([ids.length, tampil.length, tampil.slice(-2)]));
  await x.ctx.close();

  x = await buka({ opt: { rulesLama: true } }); await catat(x.p, 'uji lama baca'); await tab(x.p, 'laporan'); await tab(x.p, 'home'); await tab(x.p, 'laporan'); b = await baca(x.p);
  H.cek('25 Rules lama: hanya satu pemeriksaan, Laporan tidak meminta atribusi', JSON.stringify(b.minta) === '["periksa1"]', JSON.stringify(b));
  await x.ctx.close();

  /* ---- siklus hidup langganan ---- */
  const aktif = async (p) => (await baca(p)).aktif;
  const tambah = (p, awalan, n, umur) => p.evaluate(({ R, awalan, n, umur }) => {
    for (let i = 0; i < n; i++) {
      const id = awalan + String(i).padStart(3, '0'), srv = Date.now() - umur + i;
      window.__srvPut(R + 'log/' + id, { ts: srv, aksi: 'Catat kas', ket: 'catatan ' + id, kat: 'keuangan', uid: 'uBen00000', srv });
      window.__srvPut(R + 'logPelaku/' + id, { uid: 'uBen00000', peran: 'bendahara', srv: srv + 1, mid: 'mB', nama: 'Bela' });
    }
  }, { R, awalan, n, umur });
  const semuaTampil = (p) => p.evaluate(() => { const e = [...document.querySelectorAll('#view .pv.hs .pelaku')]; return { n: e.length, sah: e.filter((x) => /saat tercatat di server: Bendahara/.test(x.textContent)).length }; });
  const awal = {};
  for (let i = 0; i < 100; i++) { const id = 'a' + String(i).padStart(3, '0'), srv = dulu + i; awal[R + 'log/' + id] = l('catatan ' + id, { ts: srv, srv }); awal[R + 'logPelaku/' + id] = pl({ srv: srv + 1, peran: 'bendahara', nama: 'Bela' }); }
  x = await buka({ uid: 'uA000000', tambah: Object.assign({ [R + 'akun/uA000000']: akun('uA000000', 'm1'), [R + 'members/m1']: { nama: 'Andi', nim: '1', mulai: '2026-12-14', aktif: true, ts: 1 } }, awal) });
  await tab(x.p, 'laporan');
  const pertama = await baca(x.p);
  for (let i = 0; i < 15; i++) { await tab(x.p, 'home'); await tab(x.p, 'laporan'); }
  b = await baca(x.p); let v = await semuaTampil(x.p);
  H.cek('26 meninggalkan dan membuka Laporan berulang: langganan tetap 4, tidak ada permintaan ulang, atribusi tetap tampil',
    pertama.aktif === 4 && b.aktif === 4 && b.minta.length === pertama.minta.length && v.n === 100 && v.sah === 100, JSON.stringify([pertama, b, v]));
  await tab(x.p, 'home'); await tambah(x.p, 'b', 100, 60000); await H.tenang(x.p); n = await aktif(x.p);
  H.cek('27 semua ID lama keluar dari 100 catatan: langganannya dilepas, tanpa harus membuka Laporan', n === 0, String(n));
  await tab(x.p, 'laporan'); v = await semuaTampil(x.p); n = await aktif(x.p);
  H.cek('28 dibuka lagi: dilanggani ulang untuk catatan baru (4) dan tampil', n === 4 && v.n === 100 && v.sah === 100, JSON.stringify([n, v]));
  let puncak = 0;
  for (let i = 0; i < 20; i++) { await tab(x.p, 'home'); await tambah(x.p, 'c' + String(i).padStart(2, '0'), 1, 30000 - i * 100); await H.tenang(x.p); await tab(x.p, 'laporan'); puncak = Math.max(puncak, await aktif(x.p)); }
  v = await semuaTampil(x.p);
  H.cek('29 20 catatan baru diselingi navigasi: langganan aktif tidak pernah lebih dari 8, semua atribusi tetap tampil', puncak <= 8 && v.n === 100 && v.sah === 100, JSON.stringify([puncak, v]));
  await x.p.evaluate((R) => { const srv = Date.now(); window.__srvPut(R + 'log/z000', { ts: srv, aksi: 'Catat kas', ket: 'menyusul', kat: 'keuangan', uid: 'uBen00000', srv }); }, R); await H.tenang(x.p);
  o = await oleh(x.p, 'menyusul');
  await x.p.evaluate((R) => { const srv = window.__srvGet()[R + 'log/z000'].srv; window.__srvPut(R + 'logPelaku/z000', { uid: 'uBen00000', peran: 'bendahara', srv: srv + 1 }); }, R); await H.tenang(x.p);
  const o2 = await oleh(x.p, 'menyusul');
  H.cek('30 atribusi yang datang belakangan tetap diterima langganan sesudah penggabungan', /peran tidak tercatat$/.test(o) && /saat tercatat di server: Bendahara$/.test(o2), o + ' | ' + o2);
  await x.p.evaluate(() => { window.__tanda = 1; window.firebase.auth().signOut(); });
  await x.p.waitForFunction(() => !window.__tanda); await H.tenang(x.p); n = await aktif(x.p);
  H.cek('31 keluar akun: halaman dimuat ulang, tidak ada langganan atribusi tersisa', n === 0, String(n));
  await x.ctx.close();

  H.cek('Z tanpa error halaman', !errs.length, errs.join(' | '));
  await br.close();
  H.selesai();
})();
