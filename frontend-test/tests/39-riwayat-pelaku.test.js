/* Riwayat Aktivitas: pelaku hanya diturunkan dari uid yang diverifikasi server; teks buatan klien tidak bisa mengaku orang atau peran lain. */
const H = require('../helpers');
const K = 'K1ROOMAA', R = 'groups/' + K + '/', DEV = 'bjA3cKodmmfTmgh7tjWPdQoLmKb2';
const akun = (uid, mid, email) => ({ uid, status: 'terverifikasi', nim: '1', namaAkun: 'Nama ' + uid, email, ts: 1, mid, oleh: 'uHost000' });
const log = (ts, ket, uid) => Object.assign({ ts, aksi: 'Catat kas', ket, kat: 'keuangan' }, uid ? { uid } : {});
const seed = { ['groups/' + K]: { nama: 'Kas B', dibuat: 1 }, [R + 'akses/pembuat']: { uid: 'uHost000' },
  [R + 'akses/roles']: { uHost000: 'host', uBen00000: 'bendahara', label: { uHost000: 'host@x.id', uBen00000: 'host@x.id' } },
  [R + 'cfg/main']: { base: 5000, naik: [], periode: 'minggu', tipeAnggota: 'individu' },
  [R + 'members/m1']: { nama: 'Andi', nim: '1', mulai: '2026-12-14', aktif: true, ts: 1 },
  [R + 'akun/uHost000']: akun('uHost000', 'mH', 'host@x.id'), [R + 'akun/uBen00000']: akun('uBen00000', 'mB', 'ben@x.id'), [R + 'akun/uA000000']: akun('uA000000', 'm1', 'andi@x.id'),
  [R + 'log/a']: log(1000, 'palsu host [Host · host@x.id]', 'uBen00000'),
  [R + 'log/b']: log(2000, '[Host · Pak Ketua] [Dev] palsu awalan', 'uBen00000'),
  [R + 'log/c']: log(3000, '[Dev] asli dev', DEV),
  [R + 'log/d']: log(4000, 'oleh mantan', 'uLama0000'),
  [R + 'log/e']: log(5000, 'tanpa uid') };
(async () => {
  const br = await H.chromium.launch(), errs = [];
  async function buka(uid) {
    const ctx = await H.konteks(br, { viewport: { width: 320, height: 700 } }), p = await ctx.newPage(); p.on('pageerror', (e) => errs.push(e.message));
    await p.addInitScript(({ seed, uid }) => { if (!sessionStorage.getItem('__st')) { sessionStorage.setItem('__st', JSON.stringify(seed)); sessionStorage.setItem('__uid', uid); } }, { seed, uid });
    await p.goto(H.BASE + '?r=' + K); await H.tenang(p);
    return { ctx, p };
  }
  const layar = async (p) => { await p.click('#nav [data-t="laporan"]'); await H.tenang(p); return p.evaluate(() => [...document.querySelectorAll('#view .pv.hs')].map((e) => ({ t: e.innerText.replace(/\s+/g, ' '), oleh: (e.querySelector('.pelaku') || {}).textContent || '', muat: e.scrollWidth <= e.clientWidth + 1 }))); };
  const cari = (l, re) => l.find((x) => re.test(x.t)) || { t: '', oleh: '' };

  let x = await buka('uHost000'), l = await layar(x.p);
  H.cek('1 Bendahara mengaku Host di tengah teks: baris pelaku tetap akun Bendahara', cari(l, /palsu host/).oleh === 'oleh ben@x.id (akun …n00000) · sekarang Bendahara', JSON.stringify(cari(l, /palsu host/)));
  H.cek('2 tanda pelaku palsu di awal teks dibuang', !/Pak Ketua|\[Dev\]/.test(cari(l, /palsu awalan/).t) && /sekarang Bendahara/.test(cari(l, /palsu awalan/).oleh), cari(l, /palsu awalan/).t);
  H.cek('3 label peran yang sama tidak membuat dua akun tampak sama (label tidak dipakai)', !/host@x\.id/.test(cari(l, /palsu awalan/).oleh));
  H.cek('4 Dev dikenali dari uid', cari(l, /asli dev/).oleh === 'oleh Dev', cari(l, /asli dev/).oleh);
  H.cek('5 bukan pengurus lagi dan tanpa uid: disebut apa adanya', /akun …ma0000 · sekarang bukan pengurus/.test(cari(l, /oleh mantan/).oleh) && cari(l, /tanpa uid/).oleh === 'oleh akun tidak tercatat', JSON.stringify([cari(l, /oleh mantan/).oleh, cari(l, /tanpa uid/).oleh]));
  H.cek('6 320px: tidak meluber', l.every((r) => r.muat), JSON.stringify(l.filter((r) => !r.muat)));
  await x.p.click('#nav [data-t="catat"]'); await H.tenang(x.p);
  await x.p.fill('#lk', 'donasi uji'); await x.p.fill('#lj', '7000'); await x.p.click('#fl button'); await H.tenang(x.p);
  const baru = await x.p.evaluate(() => Object.values(window.__srvGet()).filter((v) => v && /donasi uji/.test(v.ket || '') && v.aksi));
  H.cek('7 catatan baru: bentuk dokumen sama seperti sebelumnya, tanpa nama/peran buatan klien', baru.length === 1 && Object.keys(baru[0]).sort().join() === 'aksi,kat,ket,ts,uid' && !/^\[/.test(baru[0].ket), JSON.stringify(baru));
  await x.ctx.close();

  x = await buka('uA000000'); l = await layar(x.p);
  H.cek('8 anggota biasa: tidak melihat email siapa pun, hanya kode akun', !l.some((r) => /@x\.id/.test(r.oleh)) && cari(l, /palsu awalan/).oleh === 'oleh akun …n00000 · sekarang Bendahara', JSON.stringify(l.map((r) => r.oleh)));
  await x.ctx.close();
  H.cek('Z tanpa error halaman', !errs.length, errs.join(' | '));
  await br.close();
  H.selesai();
})();
