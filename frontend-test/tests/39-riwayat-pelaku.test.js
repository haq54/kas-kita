/* Riwayat Aktivitas: setiap catatan baru menyimpan akun dan peran pelaku saat itu; catatan lama tidak ditebak perannya. */
const H = require('../helpers');
const K = 'K1ROOMAA', R = 'groups/' + K + '/', DEV = 'bjA3cKodmmfTmgh7tjWPdQoLmKb2';
const seed = (roles) => ({ ['groups/' + K]: { nama: 'Kas B', dibuat: 1 }, [R + 'akses/pembuat']: { uid: 'uHost' }, [R + 'akses/roles']: Object.assign({ label: { uHost: 'host@x.id', uBen: 'ben@x.id' } }, roles),
  [R + 'cfg/main']: { base: 5000, naik: [], periode: 'minggu', tipeAnggota: 'individu' },
  [R + 'members/m1']: { nama: 'Andi', nim: '1', mulai: '2026-12-14', aktif: true, ts: 1 },
  [R + 'log/lama1']: { ts: 1000, aksi: 'Catat kas', ket: 'lama tanpa tanda', kat: 'keuangan', uid: 'uHost' },
  [R + 'log/lama2']: { ts: 2000, aksi: 'Catat kas', ket: '[Dev] lama dari dev', kat: 'keuangan', uid: DEV } });
(async () => {
  const br = await H.chromium.launch(), errs = [];
  async function catat(uid, roles, nama) {
    const ctx = await H.konteks(br), p = await ctx.newPage(); p.on('pageerror', (e) => errs.push(e.message));
    await p.addInitScript(({ seed, uid, nama }) => { if (!sessionStorage.getItem('__st')) { sessionStorage.setItem('__st', JSON.stringify(seed)); sessionStorage.setItem('__uid', uid); } window.__namaUji = nama; }, { seed: seed(roles), uid, nama });
    await p.goto(H.BASE + '?r=' + K); await H.tenang(p);
    await p.evaluate((n) => { Object.defineProperty(window.firebase.auth().currentUser, 'displayName', { value: n, configurable: true }); }, nama);
    if (uid === DEV) { await p.click('#nav [data-t="home"]'); const b = await p.$('[data-a="dve"]'); if (b) await b.click(); await H.tenang(p); }
    await p.click('#nav [data-t="catat"]'); await H.tenang(p);
    await p.fill('#lk', 'donasi uji'); await p.fill('#lj', '7000'); await p.click('#fl button'); await H.tenang(p);
    const log = await p.evaluate(() => Object.entries(window.__srvGet()).filter(([k]) => k.includes('/log/') && !k.includes('lama')).map(([, v]) => v).filter((v) => /donasi uji/.test(v.ket)));
    await p.click('#nav [data-t="laporan"]'); await H.tenang(p);
    const layar = await p.evaluate(() => [...document.querySelectorAll('#view .pv.hs')].map((e) => e.innerText.replace(/\s+/g, ' ')));
    await ctx.close();
    return { log, layar };
  }
  const baris = (x, re) => x.layar.find((t) => re.test(t)) || '';
  let x = await catat('uHost', { uHost: 'host' }, 'Haqi [Ketua]');
  H.cek('1 Host: tersimpan peran dan nama akun (tanda kurung dibuang, tanpa email)', x.log.length === 1 && x.log[0].ket.startsWith('[Host · Haqi Ketua] ') && !/@/.test(x.log[0].ket) && Object.keys(x.log[0]).sort().join() === 'aksi,kat,ket,ts,uid', JSON.stringify(x.log));
  H.cek('2 Host: Riwayat menampilkan pelaku di baris sendiri, tanda tidak tampil mentah', /donasi uji.*oleh Haqi Ketua · Host/.test(baris(x, /donasi uji/)) && !/\[Host/.test(x.layar.join()), baris(x, /donasi uji/));
  H.cek('3 catatan lama tanpa tanda: peran tidak ditebak', /lama tanpa tanda oleh host@x.id · peran tidak tercatat/.test(baris(x, /lama tanpa/)), baris(x, /lama tanpa/));
  H.cek('4 catatan lama Dev: tetap dikenali Dev', /lama dari dev oleh Dev$/.test(baris(x, /lama dari dev/)), baris(x, /lama dari dev/));
  x = await catat('uBen', { uHost: 'host', uBen: 'bendahara' }, 'Siti');
  H.cek('5 Bendahara: tercatat sebagai Bendahara', x.log[0] && x.log[0].ket.startsWith('[Bendahara · Siti] ') && x.log[0].uid === 'uBen' && /oleh Siti · Bendahara/.test(baris(x, /donasi uji/)), JSON.stringify(x.log));
  x = await catat(DEV, { uHost: 'host', [DEV]: 'bendahara' }, 'Ziana');
  H.cek('6 Dev (walau juga pengurus room): tercatat sebagai Dev', x.log[0] && x.log[0].ket.startsWith('[Dev · Ziana] ') && /oleh Ziana · Dev/.test(baris(x, /donasi uji/)), JSON.stringify(x.log));
  H.cek('Z tanpa error halaman', !errs.length, errs.join(' | '));
  await br.close();
  H.selesai();
})();
