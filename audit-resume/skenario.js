'use strict';
/* Matriks skenario resume. Dipakai dua pelaksana: emu.js (UI asli + Emulator) dan tiruan.js (database tiruan).
 * Pelaksana menyediakan: kosongkan(), tulis(path,data), hapus(path), keadaan() -> Map path->{d,u}, pulih(gangguan) -> {layar,kelas,kirim,galat}. */
const C = require('../audit-chunk/cek');
const { DEV, K, room } = require('../audit-chunk/data');
const G = 'groups/' + K;
const N = 100;

/* Sumber: room(100) + satu catatan kas + log ber-srv (jam server tidak bisa dipulihkan dari JSON). */
const S = room(N);
S[G + '/pay/p_0'] = { mid: 'm_0', per: '2026-01', amt: 10000, ts: 1 };
S[G + '/log/l_1'] = { ts: 2, aksi: 'x', ket: 'ber-srv', uid: 'uHost' };
const SRV = { seconds: 1798000000, nanoseconds: 0 };
function cadangan() {
  const kol = (c) => Object.keys(S).filter((p) => p.startsWith(G + '/' + c + '/')).map((p) => ({ id: p.split('/').pop(), d: Object.assign({}, S[p], p.endsWith('/log/l_1') ? { srv: SRV } : {}) }));
  return {
    versi: 4, kode: K, nama: 'Room Uji', pembuat: 'uHost', dibuat: 1, akses: S[G + '/akses/roles'], cfg: S[G + '/cfg/main'], bayar: null, fitur: null,
    members: kol('members'), pay: kol('pay'), exp: [], log: kol('log'), iur: [], ipay: [], iexp: [], akun: kol('akun'), tautMid: kol('tautMid'),
  };
}

const baku = (o) => JSON.stringify(o, (k, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.keys(v).sort().reduce((a, x) => { a[x] = v[x]; return a; }, {}) : v));
const sama = (p, a, b) => {
  const x = Object.assign({}, a), y = Object.assign({}, b);
  if (p.includes('/log/')) { delete x.srv; delete y.srv; }
  if (p.includes('/tautMid/')) { if (x.oleh !== y.oleh && x.oleh !== DEV) return false; delete x.oleh; delete y.oleh; }   // penyetuju asli atau pemulih
  return baku(x) === baku(y);
};
const nomor = (p) => { const m = /\/(?:akun\/u|tautMid\/m)_(\d+)$/.exec(p); return m ? +m[1] : null; };
const dasar = (p) => nomor(p) === null;

function ringkas(k) {
  const dok = [...k.keys()].filter((p) => p.startsWith('groups/'));
  const jml = (c) => dok.filter((p) => p.startsWith(G + '/' + c + '/')).length;
  return {
    hilang: Object.keys(S).filter((p) => !k.has(p)), beda: Object.keys(S).filter((p) => k.has(p) && !sama(p, k.get(p).d, S[p])), lebih: dok.filter((p) => !(p in S)),
    members: jml('members'), akun: jml('akun'), tautMid: jml('tautMid'), audit: [...k.keys()].filter((p) => p.startsWith('audit/')).length,
  };
}
const lengkap = (r) => r.hilang.length === 0 && r.beda.length === 0 && r.lebih.length === 0;
const tetap = (lama, baru) => [...lama].every(([p, v]) => baru.has(p) && baru.get(p).u === v.u);   // tidak ditulis ulang, tidak dihapus
const persis = (lama, baru) => lama.size === baru.size && tetap(lama, baru);
const pasangUtuh = (k, n) => { const r = ringkas(k); return r.akun === n && r.tautMid === n && r.beda.length === 0; };

module.exports = async function jalankan(P, judul) {
  const wajib = [];
  const salin = (p) => (p.includes('/tautMid/') ? Object.assign({}, S[p], { oleh: DEV }) : S[p]);
  const semai = async (boleh) => { await P.kosongkan(); for (const p of Object.keys(S)) if (boleh(p)) await P.tulis(p, salin(p)); };
  const sk = async (nama, fn) => { wajib.push(nama); await C.skenario(nama, fn); };
  async function pulih(label, gangguan, berkas) {
    const sebelum = await P.keadaan();
    const h = await P.pulih(gangguan, berkas);
    const sesudah = await P.keadaan(), a = ringkas(sebelum), b = ringkas(sesudah);
    console.log(`--- ${label}\n[LAYAR] (${h.kelas}) ${h.layar}`);
    h.kirim.forEach((x, i) => console.log(`[KIRIM ${i + 1}] ${x.hasil} dokumen=${x.paths.length} audit=${x.paths.some((p) => p.startsWith('audit/')) ? 1 : 0} pertama=${x.paths[0]}`));
    for (const [n, r] of [['SEBELUM', a], ['SESUDAH', b]]) console.log(`[${n}] members=${r.members} akun=${r.akun} tautMid=${r.tautMid} audit=${r.audit} hilang=${r.hilang.length} beda=${r.beda.length} tambahan=${r.lebih.length}`);
    C.periksa(`${label}: tidak ada galat halaman`, h.galat.length === 0);
    return Object.assign(h, { sebelum, sesudah, a, b, sumber: S });
  }
  const selesai = (label, h) => {
    C.periksa(`${label}: layar berhasil`, h.kelas === 'ok' && h.layar.startsWith(`Room ${K} lengkap:`));
    C.periksa(`${label}: semua dokumen sumber ada dan identik, tanpa tambahan`, lengkap(h.b));
    C.periksa(`${label}: dokumen yang sudah ada tidak ditulis ulang`, tetap(h.sebelum, h.sesudah));
    const rencana = Object.keys(h.sumber), dulu = rencana.filter((p) => h.sebelum.has(p)).length;
    C.periksa(`${label}: angka di pesan = ${rencana.length - dulu} dipulihkan, ${dulu} sudah ada`, h.layar.endsWith(`lengkap: ${rencana.length - dulu} dipulihkan, ${dulu} sudah ada.`));
  };
  const gagal = (label, h) => {
    C.periksa(`${label}: layar menyatakan belum selesai`, h.kelas === 'err' && h.layar.startsWith('Pemulihan belum selesai'));
    C.periksa(`${label}: dokumen sebelumnya tetap utuh`, tetap(h.sebelum, h.sesudah) && h.b.beda.length === 0);
  };
  const konflik = (label, h) => {
    C.periksa(`${label}: konflik dikenali`, h.kelas === 'err' && h.layar.startsWith('Konflik:'));
    C.periksa(`${label}: tidak ada satu pun tulisan (termasuk audit)`, persis(h.sebelum, h.sesudah) && h.kirim.every((x) => !x.paths.length) && !h.layar.includes('mungkin sudah tersimpan'));
  };
  const konflikSusulan = (label, h, p, isi) => {
    C.periksa(`${label}: tidak menyatakan berhasil, konflik dilaporkan beserta dokumen yang sudah ditulis`, h.kelas === 'err' && h.layar.startsWith('Konflik:') && h.layar.includes('mungkin sudah tersimpan'));
    C.periksa(`${label}: perubahan pihak lain tidak ditimpa`, h.sesudah.has(p) && baku(h.sesudah.get(p).d) === baku(isi));
    C.periksa(`${label}: transaksi tidak berhenti di tengah, 100 pasangan tetap tertulis`, h.b.akun === N && h.b.tautMid === N);
  };
  const audit = (label, h, n) => C.periksa(`${label}: dokumen audit = ${n}`, h.b.audit === n);
  const adaGangguan = (label, h, jenis) => C.periksa(`${label}: gangguan benar-benar terjadi (${jenis})`, h.kirim.some((x) => x.hasil === jenis));
  const u = (i) => 'akun/u_' + i;

  await sk('00 cakupan: semua koleksi room di firestore.rules diperiksa', async () => {
    const fs = require('fs'), path = require('path');
    const baca = (f) => fs.readFileSync(path.join(__dirname, f), 'utf8');
    const rules = baca('../firestore.rules');
    const bernama = [...rules.matchAll(/match \/([A-Za-z]+)\/\{/g)].map((m) => m[1]).filter((c) => !['databases', 'groups', 'bukti', 'audit'].includes(c));
    const bebas = [...rules.match(/allow read: if col in \[([^\]]*)\]/)[1].matchAll(/'(\w+)'/g)].map((m) => m[1]);
    const harus = [...new Set(bernama.concat(bebas, 'akun', 'tautMid'))].filter((c) => c !== 'akses');
    console.log('[CAKUPAN] koleksi di Rules: ' + harus.sort().join(', '));
    for (const [f, re] of [['pulih-resume.js', /KOL_R = \[([^\]]*)\]/], ['emu.js', /const KOL = \[([^\]]*)\]/]]) {
      const ada = [...baca(f).match(re)[1].matchAll(/'(\w+)'/g)].map((m) => m[1]);
      C.periksa(`${f} mencakup semua koleksi room`, harus.every((c) => ada.includes(c)));
    }
  });
  await sk('01 pemulihan pertama tanpa gangguan', async () => {
    await P.kosongkan();
    const h = await pulih('pertama'); selesai('pertama', h); audit('pertama', h, 1);
  });
  await sk('02 gagal sebelum batch identitas pertama dikirim, lalu lanjut', async () => {
    await P.kosongkan();
    let h = await pulih('pertama', { pada: u(0), jenis: 'tak-terkirim', terus: true });
    adaGangguan('pertama', h, 'tak-terkirim'); gagal('pertama', h); audit('pertama', h, 1);
    C.periksa('pertama: data dasar tersimpan, 0 pasangan', h.b.hilang.length === 2 * N && pasangUtuh(h.sesudah, 0));
    h = await pulih('lanjut'); selesai('lanjut', h); audit('lanjut', h, 2);
  });
  await sk('03 gagal dua kali berturut sesudah beberapa batch, lalu lanjut', async () => {
    await P.kosongkan();
    let h = await pulih('percobaan 1', { pada: u(30), jenis: 'tak-terkirim', terus: true });
    adaGangguan('percobaan 1', h, 'tak-terkirim'); gagal('percobaan 1', h); audit('percobaan 1', h, 1);
    C.periksa('percobaan 1: tepat 30 pasangan', pasangUtuh(h.sesudah, 30));
    h = await pulih('percobaan 2', { pada: u(60), jenis: 'tak-terkirim', terus: true });
    adaGangguan('percobaan 2', h, 'tak-terkirim'); gagal('percobaan 2', h); audit('percobaan 2', h, 2);
    C.periksa('percobaan 2: tepat 60 pasangan', pasangUtuh(h.sesudah, 60));
    h = await pulih('percobaan 3'); selesai('percobaan 3', h); audit('percobaan 3', h, 3);
  });
  await sk('04 diulang dua kali sesudah berhasil', async () => {
    await P.kosongkan();
    selesai('pertama', await pulih('pertama'));
    for (const n of [1, 2]) { const h = await pulih('ulang ' + n); selesai('ulang ' + n, h); C.periksa(`ulang ${n}: tidak ada tulisan sama sekali`, persis(h.sebelum, h.sesudah)); audit('ulang ' + n, h, 1); }
  });
  await sk('05 dokumen dasar sudah ada dan identik (log punya srv asli)', async () => {
    await semai(dasar); await P.tulis(G + '/log/l_1', Object.assign({}, S[G + '/log/l_1'], { srv: new Date(SRV.seconds * 1000) }));
    const h = await pulih('lanjut'); selesai('lanjut', h); audit('lanjut', h, 1);
  });
  const bedaDasar = [['dokumen room', G], ['akses/pembuat', G + '/akses/pembuat'], ['akses/roles', G + '/akses/roles'], ['cfg/main', G + '/cfg/main'], ['members/m_5', G + '/members/m_5'], ['log/l_0', G + '/log/l_0'], ['pay/p_0', G + '/pay/p_0']];
  const lain = { [G]: { nama: 'Nama Lain', dibuat: 1 }, [G + '/akses/pembuat']: { uid: 'uLain' }, [G + '/akses/roles']: { uHost: 'host', uLain: 'bendahara', label: {} }, [G + '/cfg/main']: { base: 99000, naik: [] } };
  for (const [nama, p] of bedaDasar) {
    await sk(`06 dasar berbeda: ${nama}`, async () => {
      await semai(dasar); await P.tulis(p, lain[p] || Object.assign({}, S[p], { ts: 999 }));
      const h = await pulih('lanjut'); konflik('lanjut', h);
    });
  }
  await sk('07 sebagian pasangan sudah ada, termasuk akun tanpa tautMid', async () => {
    await semai((p) => dasar(p) || nomor(p) < 15 || (nomor(p) >= 40 && nomor(p) < 45) || p === G + '/' + u(15));
    const h = await pulih('lanjut'); selesai('lanjut', h); audit('lanjut', h, 1);
  });
  const bedaIdent = [
    ['akun berisi lain', (p) => dasar(p) || nomor(p) < 10, async () => P.tulis(G + '/' + u(3), Object.assign({}, S[G + '/' + u(3)], { namaAkun: 'Diubah' }))],
    ['tautMid milik uid lain', (p) => dasar(p) || nomor(p) < 10, async () => P.tulis(G + '/tautMid/m_3', { uid: 'u_99', ts: 1, oleh: 'uHost' })],
    ['akun menunjuk anggota lain', (p) => dasar(p), async () => P.tulis(G + '/' + u(3), Object.assign({}, S[G + '/' + u(3)], { mid: 'm_4' }))],
    ['tautMid.oleh pihak ketiga', (p) => dasar(p) || nomor(p) < 10, async () => P.tulis(G + '/tautMid/m_3', Object.assign({}, S[G + '/tautMid/m_3'], { oleh: 'uLain' }))],
    ['tautMid ada tanpa akun', (p) => dasar(p), async () => P.tulis(G + '/tautMid/m_3', { uid: 'u_3', ts: 1, oleh: 'uHost' })],
  ];
  for (const [nama, boleh, ubah] of bedaIdent) {
    await sk(`08 identitas berbeda: ${nama}`, async () => { await semai(boleh); await ubah(); konflik('lanjut', await pulih('lanjut')); });
  }
  await sk('09 room dipakai sesudah parsial (ada log baru)', async () => {
    await semai((p) => dasar(p) || nomor(p) < 30);
    await P.hapus(G + '/members/m_50'); await P.tulis(G + '/log/l_baru', { ts: 9, aksi: 'Hapus anggota', ket: 'Anggota 50', uid: 'uHost' });
    konflik('lanjut', await pulih('lanjut'));
  });
  await sk('10 tulisan lain menyela di antara baca dan kirim, isinya BERBEDA', async () => {
    await P.kosongkan();
    const lainnya = Object.assign({}, S[G + '/' + u(20)], { namaAkun: 'Ditulis pihak lain' });
    const h = await pulih('pertama', { pada: u(20), jenis: 'sela', aksi: () => P.tulis(G + '/' + u(20), lainnya) });
    C.periksa('pertama: aplikasi tidak menyatakan berhasil', h.kelas === 'err');
    C.periksa('pertama: tulisan pihak lain tidak ditimpa', h.sesudah.has(G + '/' + u(20)) && h.sesudah.get(G + '/' + u(20)).d.namaAkun === 'Ditulis pihak lain');
    C.periksa('pertama: batch yang disela tidak tersimpan sebagian', h.b.tautMid === 20 && h.b.akun === 21);
    konflik('lanjut', await pulih('lanjut'));
  });
  await sk('11 tulisan lain menyela, isinya IDENTIK', async () => {
    await P.kosongkan();
    const pr = [G + '/' + u(20), G + '/tautMid/m_20'];
    let h = await pulih('pertama', { pada: u(20), jenis: 'sela', aksi: async () => { for (const p of pr) await P.tulis(p, salin(p)); } });
    const disela = await P.keadaan();
    console.log(`[AMATAN] percobaan pertama ${h.kelas === 'ok' ? 'selesai sendiri' : 'berhenti, perlu diulang'}`);
    C.periksa('pertama: tidak ada dokumen berbeda', h.b.beda.length === 0);
    if (h.kelas !== 'ok') h = await pulih('lanjut');
    selesai('akhir', h);
    C.periksa('akhir: tulisan pihak lain tidak ditulis ulang', pr.every((p) => h.sesudah.get(p) && h.sesudah.get(p).u === disela.get(p).u));
  });
  for (const [nama, pada] of [['batch data', 'members/m_0'], ['batch identitas', u(20)]]) {
    await sk(`12 commit tersimpan, respons hilang SEKALI (${nama})`, async () => {
      await P.kosongkan();
      const h = await pulih('pertama', { pada, jenis: 'respons-hilang' });
      adaGangguan('pertama', h, 'respons-hilang'); selesai('pertama', h); audit('pertama', h, 1);
    });
    await sk(`13 commit tersimpan, respons hilang lalu jaringan putus (${nama})`, async () => {
      await P.kosongkan();
      let h = await pulih('pertama', { pada, jenis: 'respons-hilang', terus: true });
      adaGangguan('pertama', h, 'respons-hilang'); gagal('pertama', h); audit('pertama', h, 1);
      C.periksa('pertama: server sudah menyimpan batch yang dianggap gagal', nama === 'batch data' ? h.b.members === N : pasangUtuh(h.sesudah, 30));
      h = await pulih('lanjut'); selesai('lanjut', h); audit('lanjut', h, 2);
    });
  }
  await sk('14 KETERBATASAN: pasangan dihapus tanpa jejak sesudah parsial', async () => {
    await semai((p) => dasar(p) || nomor(p) < 30);
    await P.hapus(G + '/' + u(3)); await P.hapus(G + '/tautMid/m_3');
    const h = await pulih('lanjut'); selesai('lanjut', h);
    C.periksa('keterbatasan terbukti: pasangan yang sengaja dihapus DIBUAT KEMBALI', h.sesudah.has(G + '/' + u(3)) && h.sesudah.has(G + '/tautMid/m_3'));
  });

  await sk('15 dokumen yang sudah ditulis dihapus pihak lain saat restore berjalan', async () => {
    await P.kosongkan();
    let h = await pulih('pertama', { pada: u(20), jenis: 'sela', aksi: () => P.hapus(G + '/pay/p_0') });
    C.periksa('pertama: aplikasi tidak menyatakan berhasil', h.kelas === 'err' && !h.sesudah.has(G + '/pay/p_0'));
    h = await pulih('lanjut'); selesai('lanjut', h);
  });

  for (const [kol, isi] of [['klaim', { uid: 'u_1', status: 'pending' }], ['klaimArsip', { uid: 'u_1', status: 'disetujui' }], ['logPelaku', { uid: 'uHost' }]]) {
    await sk(`16 dokumen tambahan di ${kol} sebelum restore`, async () => {
      await semai(dasar); await P.tulis(`${G}/${kol}/x_1`, isi);
      konflik('lanjut', await pulih('lanjut'));
    });
  }
  const bukanSasaran = [
    ['anggota yang sudah ada diubah', G + '/members/m_5', Object.assign({}, S[G + '/members/m_5'], { nama: 'Diubah pihak lain' })],
    ['dokumen baru muncul (klaim)', G + '/klaim/m_1', { uid: 'u_1', status: 'pending' }],
  ];
  for (const [nama, p, isi] of bukanSasaran) {
    await sk(`17 bukan sasaran transaksi, saat restore berjalan: ${nama}`, async () => {
      await semai(dasar);
      const h = await pulih('pertama', { pada: u(20), jenis: 'sela', aksi: () => P.tulis(p, isi) });
      konflikSusulan('pertama', h, p, isi);
      konflik('lanjut', await pulih('lanjut'));
    });
  }
  await sk('18 pasangan sudah ada dengan tautMid.oleh asli (bukan hasil pemulihan)', async () => {
    await P.kosongkan();
    for (const p of Object.keys(S)) if (dasar(p) || nomor(p) < 10) await P.tulis(p, S[p]);
    const h = await pulih('lanjut'); selesai('lanjut', h);
  });
  if (P.selaSesudahBaca) {   // hanya pelaksana tiruan: pembacaan server di Emulator tidak bisa disela dengan tepat
    await sk('19 BATAS JAMINAN: berubah sesudah dibaca ulang terakhir', async () => {
      await P.kosongkan();
      const p = G + '/members/m_5';
      P.selaSesudahBaca(2, () => P.tulis(p, Object.assign({}, S[p], { nama: 'Diubah sesudah dibaca' })));
      const h = await pulih('pertama');
      C.periksa('batas terbukti: aplikasi menyatakan berhasil padahal satu dokumen sudah berbeda', h.kelas === 'ok' && h.b.beda.join() === p);
    });
  }

  /* Relasi akun <-> tautMid di FILE cadangan: tidak utuh = ditolak sebelum ada perubahan apa pun. */
  const t3 = (f) => f.tautMid.find((t) => t.id === 'm_3'), a3 = (f) => f.akun.find((a) => a.id === 'u_3');
  const fileCacat = [
    ['akun pasangannya tidak ada', (f) => { f.akun = f.akun.filter((a) => a.id !== 'u_3'); }],
    ['uid tautMid tidak cocok dengan akun mana pun', (f) => { t3(f).d = { uid: 'u_999', ts: 1, oleh: 'uHost' }; }],
    ['uid tautMid milik akun lain', (f) => { t3(f).d = { uid: 'u_4', ts: 1, oleh: 'uHost' }; }],
    ['akun terverifikasi tanpa tautMid', (f) => { f.tautMid = f.tautMid.filter((t) => t.id !== 'm_3'); }],
    ['akun menunjuk anggota lain', (f) => { a3(f).d = Object.assign({}, a3(f).d, { mid: 'm_4' }); }],
    ['tautMid menunjuk akun yang belum terverifikasi', (f) => { a3(f).d = Object.assign({}, a3(f).d, { status: 'menunggu' }); }],
    ['anggota dari relasi tidak ada di file', (f) => { f.members = f.members.filter((m) => m.id !== 'm_3'); }],
    ['entri tautMid ganda', (f) => { f.tautMid.push({ id: 'm_3', d: { uid: 'u_3', ts: 1, oleh: 'uHost' } }); }],
  ];
  for (const [nama, ubah] of fileCacat) {
    await sk(`20 file cadangan tidak utuh: ${nama}`, async () => {
      for (const [label, siapkan] of [['room kosong', () => P.kosongkan()], ['room parsial', () => semai((p) => dasar(p) || nomor(p) < 30)]]) {
        await siapkan();
        const f = cadangan(); ubah(f);
        const h = await pulih(label, null, f);
        C.periksa(`${label}: ditolak sebagai file tidak utuh`, h.kelas === 'err' && h.layar.startsWith('File cadangan tidak utuh:'));
        C.periksa(`${label}: tidak ada perubahan apa pun (termasuk audit)`, persis(h.sebelum, h.sesudah) && h.kirim.length === 0);
      }
    });
  }
  await sk('21 kontrol: akun yang belum terverifikasi (tanpa tautMid) tetap diterima', async () => {
    await P.kosongkan();
    const f = cadangan(), d = { uid: 'u_baru', status: 'menunggu', nim: '9', namaAkun: 'Baru', email: 'u_baru@mail.test', ts: 1 };
    f.akun.push({ id: 'u_baru', d });
    const h = await pulih('pertama', null, f);
    C.periksa('pertama: layar berhasil, 308 dipulihkan', h.kelas === 'ok' && h.layar.endsWith('lengkap: 308 dipulihkan, 0 sudah ada.'));
    C.periksa('pertama: akun menunggu tertulis, 100 pasangan utuh', h.sesudah.has(G + '/akun/u_baru') && h.b.tautMid === N && h.b.akun === N + 1);
  });

  /* Lebih dari 400 dokumen: batch data terbagi. Sumber = S + 400 catatan kas tambahan + 30 akun menunggu. */
  const B = Object.assign({}, S);
  for (let i = 1; i <= 400; i++) B[`${G}/pay/p_${i}`] = { mid: 'm_' + (i % N), per: '2026-01', amt: 1000 + i, ts: i };
  for (let i = 0; i < 30; i++) B[`${G}/akun/w_${i}`] = { uid: 'w_' + i, status: 'menunggu', nim: String(i), namaAkun: 'W' + i, email: `w_${i}@mail.test`, ts: 1 };
  const fileBesar = () => {
    const f = cadangan(), kol = (c) => Object.keys(B).filter((p) => p.startsWith(`${G}/${c}/`)).map((p) => ({ id: p.split('/').pop(), d: B[p] }));
    f.pay = kol('pay'); f.akun = kol('akun'); return f;
  };
  const jumlahB = Object.keys(B).length;
  const besar = (label, h) => {
    C.periksa(`${label}: semua ${jumlahB} dokumen ada dan identik`, Object.keys(B).every((p) => h.sesudah.has(p) && sama(p, h.sesudah.get(p).d, B[p])));
    C.periksa(`${label}: tidak ada tambahan`, [...h.sesudah.keys()].every((p) => !p.startsWith('groups/') || p in B));
    C.periksa(`${label}: dokumen yang sudah ada tidak ditulis ulang`, tetap(h.sebelum, h.sesudah));
    const dulu = Object.keys(B).filter((p) => h.sebelum.has(p)).length;
    C.periksa(`${label}: angka di pesan = ${jumlahB - dulu} dipulihkan, ${dulu} sudah ada`, h.kelas === 'ok' && h.layar.endsWith(`lengkap: ${jumlahB - dulu} dipulihkan, ${dulu} sudah ada.`));
  };
  const transaksiData = (h) => h.kirim.filter((x) => x.paths.some((p) => /\/(pay|members)\//.test(p)));
  await sk('22 lebih dari 400 dokumen: pemulihan pertama', async () => {
    await P.kosongkan();
    const h = await pulih('pertama', null, fileBesar()); besar('pertama', h); audit('pertama', h, 1);
    C.periksa('pertama: batch data terbagi dua, yang pertama > 400 penulisan termasuk audit', transaksiData(h).length === 2 && transaksiData(h)[0].paths.length === 401);
  });
  for (const [nama, gg] of [['tak terkirim', { jenis: 'tak-terkirim', terus: true }], ['tersimpan, respons hilang, lalu putus', { jenis: 'respons-hilang', terus: true }]]) {
    await sk(`23 lebih dari 400 dokumen: batch data kedua ${nama}`, async () => {
      await P.kosongkan();
      let h = await pulih('percobaan 1', Object.assign({ pada: 'pay/p_400' }, gg), fileBesar());
      adaGangguan('percobaan 1', h, gg.jenis); gagal('percobaan 1', h); audit('percobaan 1', h, 1);
      h = await pulih('lanjut', null, fileBesar()); besar('lanjut', h);
      audit('lanjut', h, 2);
    });
  }
  await sk('24 lebih dari 400 dokumen: batch data kedua, respons hilang sekali', async () => {
    await P.kosongkan();
    const h = await pulih('pertama', { pada: 'pay/p_400', jenis: 'respons-hilang' }, fileBesar());
    adaGangguan('pertama', h, 'respons-hilang'); besar('pertama', h); audit('pertama', h, 1);
  });

  /* Subkoleksi bukti: rancangan sengaja tidak membacanya. */
  const foto = { data: 'x'.repeat(200), ts: 1 };
  await sk('25 bukti dengan induk klaim: konflik lewat induknya', async () => {
    await semai(dasar); await P.tulis(G + '/klaim/m_1', { mid: 'm_1', uid: 'u_1', status: 'pending' }); await P.tulis(G + '/klaim/m_1/bukti/foto', foto);
    konflik('lanjut', await pulih('lanjut'));
    C.periksa('lanjut: bukti tidak diubah', baku((await P.baca(G + '/klaim/m_1/bukti/foto'))) === baku(foto));
  });
  /* Bukti klaim aktif tanpa induk: harus terdeteksi (ID apa pun), tidak boleh dilaporkan berhasil. */
  const M1 = G + '/klaim/m_1/bukti/foto';
  for (const [nama, jalur] of [['ID foto', M1], ['ID selain foto', G + '/klaim/m_2/bukti/lain']]) {
    await sk(`26 bukti klaim tanpa induk (${nama}): ditolak sebelum menulis`, async () => {
      for (const [label, siapkan] of [['room kosong', () => P.kosongkan()], ['room parsial', () => semai((p) => dasar(p) || nomor(p) < 30)]]) {
        await siapkan(); await P.tulis(jalur, foto);
        const h = await pulih(label); konflik(label, h);
        C.periksa(`${label}: path bukti disebut di layar`, h.layar.includes(jalur));
        C.periksa(`${label}: bukti tidak dihapus atau diubah`, baku(await P.baca(jalur)) === baku(foto));
      }
    });
  }
  await sk('27 bukti klaim muncul SAAT restore berjalan: tidak dilaporkan berhasil', async () => {
    await P.kosongkan();
    const h = await pulih('pertama', { pada: 'members/m_1', jenis: 'sela', aksi: () => P.tulis(M1, foto) });
    C.periksa('pertama: gangguan benar-benar terjadi (bukti tertulis saat restore berjalan)', !h.sebelum.has(M1) && baku(await P.baca(M1)) === baku(foto));
    C.periksa('pertama: konflik, bukan berhasil', h.kelas === 'err' && h.layar.startsWith('Konflik:') && h.layar.includes(M1));
    C.periksa('pertama: pesan memberi tahu sebagian mungkin tersimpan', h.layar.includes('mungkin sudah tersimpan'));
  });
  const ARSIP = G + '/klaimArsip/a-m_2-lama/bukti/foto', LUAR = G + '/klaim/m_999/bukti/foto';
  await sk('28 BATAS: bukti arsip tanpa induk dan bukti anggota di luar file tidak terdeteksi', async () => {
    await P.kosongkan(); await P.tulis(ARSIP, foto); await P.tulis(LUAR, foto);
    const h = await pulih('pertama');
    C.periksa('pertama: dilaporkan lengkap, 307 dipulihkan', h.kelas === 'ok' && h.layar.endsWith('lengkap: 307 dipulihkan, 0 sudah ada.'));
    C.periksa('pertama: semua dokumen sumber ada dan identik; tambahan hanya bukti yang ditanam', h.b.hilang.length === 0 && h.b.beda.length === 0 && h.b.lebih.every((x) => x === ARSIP || x === LUAR));
    C.periksa('batas terbukti: kedua bukti tetap ada', baku(await P.baca(ARSIP)) === baku(foto) && baku(await P.baca(LUAR)) === baku(foto));
  });

  if (P.sebagai) {   // butuh Rules asli: hanya Emulator
    const klaim = (uid, mid) => P.coba(`ajukan klaim ${uid}`, (db) => {
      const b = db.batch(), aid = 'a-' + mid + '-baru1';
      b.set(db.doc(`${G}/klaim/${mid}`), { mid, uid, jumlah: 10000, tgl: '2026-12-27', ts: 1, status: 'pending', aid });
      b.set(db.doc(`${G}/klaim/${mid}/bukti/foto`), { data: 'y'.repeat(200), ts: 2 });
      return b.commit();
    }, uid);
    /* Persetujuan oleh u_0 (dijadikan bendahara, sudah tertaut): sama dengan batch putuskanKlaim di aplikasi. */
    const setujui = (uid, mid) => P.coba(`setujui klaim ${mid}`, (db) => {
      const b = db.batch(), aid = 'a-' + mid + '-baru1', ra = db.doc(`${G}/klaimArsip/${aid}`), rk = db.doc(`${G}/klaim/${mid}`);
      b.set(ra, { mid, jumlah: 10000, tgl: '2026-12-27', ts: 1, status: 'disetujui', putus: 3, foto: true, uid, oleh: 'u_0' });
      b.set(ra.collection('bukti').doc('foto'), { data: 'y'.repeat(200), ts: 3 });
      b.delete(rk.collection('bukti').doc('foto')); b.delete(rk);
      return b.commit();
    }, 'u_0');
    const bendahara = () => P.tulis(G + '/akses/roles', { uHost: 'host', u_0: 'bendahara', label: { uHost: 'Host' } });

    await sk('29 dampak bukti tanpa induk, dan pembersihan oleh pengurus sesuai Rules', async () => {
      await semai(() => true); await P.tulis(M1, foto);
      C.periksa('dampak: anggota dengan bukti tertinggal tidak bisa mengajukan klaim', (await klaim('u_1', 'm_1')) === 'permission-denied');
      await semai(() => true); await P.tulis(M1, foto);
      konflik('restore', await pulih('restore'));
      C.periksa('pengurus boleh menghapus bukti yatim', (await P.coba('hapus bukti yatim', (db) => db.doc(M1).delete(), 'uHost')) === 'diterima');
      const h = await pulih('restore ulang'); selesai('restore ulang', h);
      await bendahara();
      C.periksa('sesudah dibersihkan: klaim bisa diajukan', (await klaim('u_1', 'm_1')) === 'diterima');
      C.periksa('sesudah dibersihkan: klaim bisa disetujui', (await setujui('u_1', 'm_1')) === 'diterima');
    });
    await sk('30 alur klaim penuh sesudah restore dengan bukti arsip dan bukti luar file tertinggal', async () => {
      await P.kosongkan(); await P.tulis(ARSIP, foto); await P.tulis(LUAR, foto);
      const r = await pulih('restore');
      C.periksa('restore: berhasil', r.kelas === 'ok'); await bendahara();
      for (const i of [1, 2]) {
        C.periksa(`m_${i}: klaim diajukan`, (await klaim('u_' + i, 'm_' + i)) === 'diterima');
        C.periksa(`m_${i}: klaim disetujui`, (await setujui('u_' + i, 'm_' + i)) === 'diterima');
      }
    });
    await sk('31 bukti arsip tanpa induk hanya menghalangi bila aid-nya SAMA', async () => {
      await semai(() => true); await bendahara(); await P.tulis(G + '/klaimArsip/a-m_3-baru1/bukti/foto', foto);
      C.periksa('klaim diajukan', (await klaim('u_3', 'm_3')) === 'diterima');
      C.periksa('persetujuan ditolak bila aid sama persis dengan bukti arsip yang tertinggal', (await setujui('u_3', 'm_3')) === 'permission-denied');
    });
    await sk('32 cara bukti tanpa induk bisa (tidak bisa) terbentuk menurut Rules', async () => {
      await semai(() => true); await bendahara();
      C.periksa('klaim diajukan', (await klaim('u_1', 'm_1')) === 'diterima');
      C.periksa('pengurus tidak bisa menghapus klaim dan meninggalkan buktinya', (await P.coba('hapus klaim saja', (db) => db.doc(G + '/klaim/m_1').delete(), 'u_0')) === 'permission-denied');
      C.periksa('pengurus tidak bisa membuat bukti tanpa klaim', (await P.coba('bukti tanpa klaim', (db) => db.doc(G + '/klaim/m_2/bukti/foto').set(foto), 'u_0')) === 'permission-denied');
      C.periksa('klien tidak bisa membuat bukti ber-ID selain foto', (await P.coba('bukti ID lain', (db) => db.doc(G + '/klaim/m_1/bukti/lain').set(foto), 'u_1')) === 'permission-denied');
      C.periksa('collectionGroup bukti ditolak bahkan untuk Dev (tidak bisa mendaftar bukti arsip yatim)', (await P.coba('collectionGroup', (db) => db.collectionGroup('bukti').get(), DEV)) === 'permission-denied');
      C.periksa('Dev BISA menghapus klaim tanpa buktinya (sumber bukti yatim)', (await P.coba('Dev hapus klaim saja', (db) => db.doc(G + '/klaim/m_1').delete(), DEV)) === 'diterima' && !!(await P.baca(M1)));
    });
  }

  C.tutup(judul, wajib);
};
module.exports.cadangan = cadangan;
module.exports.DEV = DEV;
