const { fs, BASE, cek, selesai, tenang, tungguTeks, buka, konteks } = require('../helpers');
const URL = BASE;
const K = 'K1ROOMAA';

(async () => {
  const { br, ctx } = await buka();
  const errs = [];
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errs.push(String(e)));
  const teks = async () => (await page.locator('body').innerText());
  const subs = () => page.evaluate(() => window.__subs.slice());
  const tunggu = () => tenang(page);

  // ---------- Skenario 1: anggota baru ----------
  await page.addInitScript(({ K }) => {
    if (!sessionStorage.getItem('__st')) sessionStorage.setItem('__st', JSON.stringify({ ['groups/' + K]: { nama: 'Room Uji', dibuat: 1 } }));
  }, { K });
  await page.goto(URL + '?r=' + K);
  await tunggu();
  let t = await teks();
  cek('1a tanpa login: layar "Masuk dengan Google"', /Masuk dengan Google/.test(t));
  cek('1a tanpa login: tidak ada langganan data room', !(await subs()).some((s) => /members|pay|klaim/.test(s)), JSON.stringify(await subs()));

  await page.click('button[data-a="lg"]');
  await tunggu();
  t = await teks();
  cek('1b login tanpa akun: formulir ajuan tampil', (await page.locator('#aji').count()) === 1 && /Ajukan penautan/.test(t));
  cek('1b belum terverifikasi: data room TIDAK dilangganan', !(await subs()).some((s) => /\/(members|pay|exp|log|cfg|klaim)/.test(s)), JSON.stringify(await subs()));

  await page.click('button[data-a="ajuan"]');
  await tunggu();
  cek('1c ajuan kosong ditolak di sisi klien', /Isi NIM|Isi nama/.test(await teks()) || (await page.locator('#gmsg').innerText()).length > 0);
  await page.fill('#aji', '  123  ');
  await page.click('button[data-a="ajuan"]');
  await tunggu();
  const akun1 = await page.evaluate((K) => window.__store['groups/' + K + '/akun/uNew'], K);
  cek('1d dokumen akun hanya berisi 6 field yang diizinkan Rules', akun1 && Object.keys(akun1).sort().join() === 'email,namaAkun,nim,status,ts,uid', JSON.stringify(akun1));
  cek('1d status menunggu, NIM di-trim, uid/email dari sesi', akun1 && akun1.status === 'menunggu' && akun1.nim === '123' && akun1.uid === 'uNew' && akun1.email === 'uNew@mail.test');
  cek('1e layar "Menunggu persetujuan"', /Menunggu persetujuan/.test(await teks()));
  cek('1e masih tanpa langganan data room', !(await subs()).some((s) => /\/(members|pay|exp|log|cfg|klaim)/.test(s)));

  // pengurus menolak -> pengguna melihat pesan dan bisa mengajukan ulang
  await page.evaluate((K) => { const a = window.__store['groups/' + K + '/akun/uNew']; a.status = 'ditolak'; a.oleh = 'uHost'; window.__notify(); }, K);
  await tunggu();
  t = await teks();
  cek('1f ditolak: pesan dan formulir ajuan ulang', /Ajuanmu ditolak/.test(t) && (await page.locator('#aji').count()) === 1);
  cek('1f isian NIM lama terisi kembali', (await page.inputValue('#aji')) === '123');
  await page.fill('#aji', '456');
  await page.click('button[data-a="ajuan"]');
  await tunggu();
  const akun2 = await page.evaluate((K) => window.__store['groups/' + K + '/akun/uNew'], K);
  cek('1g ajukan ulang: kembali menunggu dengan NIM baru, tanpa field oleh', akun2.status === 'menunggu' && akun2.nim === '456' && !('oleh' in akun2));

  // batalkan ajuan
  page.once('dialog', (d) => d.accept());
  await page.click('button[data-a="ajb"]');
  await tunggu();
  cek('1h batalkan ajuan: dokumen akun terhapus, kembali ke formulir', (await page.evaluate((K) => window.__store['groups/' + K + '/akun/uNew'], K)) === undefined && (await page.locator('#aji').count()) === 1);

  // ajukan lagi lalu disetujui pengurus
  await page.fill('#aji', '123');
  await page.click('button[data-a="ajuan"]');
  await tunggu();
  await page.evaluate((K) => {
    const s = window.__store;
    s['groups/' + K + '/members/m1'] = { nama: 'Budi', nim: '123', mulai: '2026-01', aktif: true, ts: 1 };
    s['groups/' + K + '/akun/uNew'] = { uid: 'uNew', status: 'terverifikasi', nim: '123', namaAkun: 'Budi Santoso', email: 'uNew@mail.test', ts: 1, mid: 'm1', oleh: 'uHost' };
    window.__notify();
  }, K);
  await tunggu();
  const s2 = await subs();
  cek('1i disetujui: data room mulai dilangganan', s2.some((s) => /\/members$/.test(s)) && s2.some((s) => /\/klaim$/.test(s)), JSON.stringify(s2.filter((s) => /\//.test(s)).slice(0, 12)));
  cek('1i identitas anggota (akuId) dari akun terverifikasi: tidak ada tombol "Ini aku"', !/Ini aku/.test(await teks()));
  cek('1i tidak ada kunci identitas di LocalStorage', await page.evaluate(() => !Object.keys(localStorage).some((k) => /^kk-aku-/.test(k))));

  // ---------- Skenario 2: Host membuat room ----------
  await page.evaluate(() => { sessionStorage.clear(); localStorage.clear(); });
  const p2 = await ctx.newPage();
  p2.on('pageerror', (e) => errs.push(String(e)));
  await p2.addInitScript(() => { sessionStorage.setItem('__uid', 'uHost'); });
  await p2.goto(URL);
  await tenang(p2);
  let t2 = await p2.locator('body').innerText();
  cek('2a tanpa room aktif tetap bisa ke layar Room (login sudah ada)', /Buat room baru/.test(t2) || (await p2.locator('#rn').count()) === 1, t2.slice(0, 120).replace(/\n/g, ' | '));
  await p2.fill('#rn', 'Kas Fisika A');
  await p2.selectOption('#rp', 'bulan'); await p2.selectOption('#rta', 'individu'); await p2.fill('#rb', '10000');
  await p2.click('button[data-a="br"]');
  await tenang(p2);
  const st = await p2.evaluate(() => ({ store: window.__store, batches: JSON.parse(sessionStorage.getItem('__b') || '[]') }));
  const rk = Object.keys(st.store).filter((k) => /^groups\/[A-Z0-9]{8}$/.test(k))[0];
  cek('2b room dibuat dengan kode 8 karakter', !!rk, rk);
  if (rk) {
    const room = st.store[rk];
    cek('2c dokumen room hanya nama + dibuat (tanpa pembuat)', Object.keys(room).sort().join() === 'dibuat,nama', JSON.stringify(room));
    cek('2c akses/pembuat = {uid}', JSON.stringify(st.store[rk + '/akses/pembuat']) === JSON.stringify({ uid: 'uHost' }));
    const roles = st.store[rk + '/akses/roles'];
    cek('2c akses/roles: Host = pembuat', roles && roles.uHost === 'host');
    const akun = st.store[rk + '/akun/uHost'];
    cek('2d akun Host: terverifikasi, punya mid, oleh = diri sendiri, 8 field persis', akun && akun.status === 'terverifikasi' && akun.oleh === 'uHost' && !!akun.mid && Object.keys(akun).sort().join() === 'email,mid,namaAkun,nim,oleh,status,ts,uid', JSON.stringify(akun));
    const mem = akun && st.store[rk + '/members/' + akun.mid];
    cek('2d anggota Host dibuat baru dengan NIM sama dengan akun ("")', mem && mem.nim === '' && akun.nim === '' && Object.keys(mem).sort().join() === 'aktif,mulai,nama,nim,ts', JSON.stringify(mem));
    cek('2d tautMid ada, uid = Host, oleh = Host', akun && JSON.stringify(Object.keys(st.store[rk + '/tautMid/' + akun.mid] || {}).sort()) === '["oleh","ts","uid"]');
    const log = Object.keys(st.store).filter((k) => k.indexOf(rk + '/log/') === 0).map((k) => st.store[k])[0];
    cek('2e log "Room dibuat" menyertakan uid', log && log.uid === 'uHost', JSON.stringify(log));
    const urut = st.batches.map((b) => b.map((x) => x.replace(rk, 'ROOM').replace(/\/[A-Za-z0-9]{20}$/, '/ID')).join(' ; '));
    console.log('       urutan batch:\n         ' + urut.join('\n         '));
    await tenang(p2);
    const sub2 = await p2.evaluate(() => window.__subs.slice());
    cek('2f setelah buat room (muat ulang): Host langsung masuk, data dimuat', sub2.some((s) => /\/members$/.test(s)), (await p2.locator('body').innerText()).slice(0, 100).replace(/\n/g, ' | '));
  }
  cek('tidak ada galat JavaScript selama uji', errs.length === 0, errs.join(' || '));
  await br.close();
  selesai();
})();
