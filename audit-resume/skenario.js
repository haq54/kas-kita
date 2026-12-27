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
    return Object.assign(h, { sebelum, sesudah, a, b });
  }
  const selesai = (label, h) => {
    C.periksa(`${label}: layar berhasil`, h.kelas === 'ok' && h.layar.startsWith(`Room ${K} lengkap:`));
    C.periksa(`${label}: semua dokumen sumber ada dan identik, tanpa tambahan`, lengkap(h.b));
    C.periksa(`${label}: dokumen yang sudah ada tidak ditulis ulang`, tetap(h.sebelum, h.sesudah));
  };
  const gagal = (label, h) => {
    C.periksa(`${label}: layar menyatakan belum selesai`, h.kelas === 'err' && h.layar.startsWith('Pemulihan belum selesai'));
    C.periksa(`${label}: dokumen sebelumnya tetap utuh`, tetap(h.sebelum, h.sesudah) && h.b.beda.length === 0);
  };
  const konflik = (label, h) => {
    C.periksa(`${label}: konflik dikenali`, h.kelas === 'err' && h.layar.startsWith('Konflik:'));
    C.periksa(`${label}: tidak ada satu pun tulisan (termasuk audit)`, persis(h.sebelum, h.sesudah));
  };
  const konflikSusulan = (label, h, p, isi) => {
    C.periksa(`${label}: tidak menyatakan berhasil, konflik dilaporkan beserta dokumen yang sudah ditulis`, h.kelas === 'err' && h.layar.startsWith('Konflik:') && h.layar.includes('sudah ditulis'));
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

  /* Entri tautMid di FILE cadangan yang tidak berpasangan. Kriteria aman: dikenali, bukan dilaporkan lengkap. */
  const tanpaPasangan = [
    ['akun pasangannya tidak ada di file', (f) => { f.akun = f.akun.filter((a) => a.id !== 'u_3'); }],
    ['uid tautMid tidak cocok dengan akun mana pun', (f) => { f.tautMid.find((t) => t.id === 'm_3').d = { uid: 'u_999', ts: 1, oleh: 'uHost' }; }],
  ];
  for (const [nama, ubah] of tanpaPasangan) {
    await sk(`20 tautMid di cadangan: ${nama}`, async () => {
      await P.kosongkan();
      const f = cadangan(); ubah(f);
      const h = await pulih('pertama', null, f);
      console.log(`[AMATAN] file: akun=${f.akun.length} tautMid=${f.tautMid.length} | tersimpan: akun=${h.b.akun} tautMid=${h.b.tautMid} | akun/u_3=${h.sesudah.has(G + '/' + u(3))} tautMid/m_3=${h.sesudah.has(G + '/tautMid/m_3')}`);
      C.periksa('entri tautMid tanpa pasangan tidak ditulis', !h.sesudah.has(G + '/tautMid/m_3'));
      C.periksa('entri tautMid tanpa pasangan dikenali (tidak dilaporkan lengkap)', h.kelas === 'err');
    });
  }

  C.tutup(judul, wajib);
};
module.exports.cadangan = cadangan;
module.exports.DEV = DEV;
