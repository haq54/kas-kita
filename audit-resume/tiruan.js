'use strict';
/* Pelaksana TIRUAN: pulih-resume.js dijalankan dengan database buatan di memori. Menguji LOGIKA saja;
 * bukan Firestore, bukan Rules asli, bukan UI. Aturan yang ditiru hanya yang relevan. */
const fs = require('fs');
const path = require('path');
const jalankan = require('./skenario');
const src = fs.readFileSync(path.join(__dirname, 'pulih-resume.js'), 'utf8');
const salin = (v) => JSON.parse(JSON.stringify(v));
let db = new Map(), versi = 0, idAudit = 0, sela = null;
const galatKode = (code) => { const e = new Error(code); e.code = code; return e; };
const simpan = (p, d) => db.set(p, { d: salin(d), u: ++versi });
/* isi diambil saat dibaca, seperti snapshot Firestore (tidak ikut berubah kemudian) */
const snap = (p) => { const d = db.has(p) ? salin(db.get(p).d) : undefined; return { exists: d !== undefined, data: () => (d === undefined ? undefined : salin(d)), ref: ref(p) }; };
function ref(p) { return { path: p, id: p.split('/').pop(), get: async () => snap(p), collection: (c) => kol(p + '/' + c) }; }
function kol(c) {
  return {
    doc: (id) => ref(c + '/' + (id || 'idAuto' + ++idAudit)),
    get: async () => {
      const docs = [...db.keys()].filter((p) => p.startsWith(c + '/') && !p.slice(c.length + 1).includes('/')).map(snap);
      if (sela && c.endsWith('/members') && --sela.ke === 0) { const a = sela.aksi; sela = null; await a(); }   // sesudah isi diambil
      return { docs };
    },
  };
}
function izinkan(tulis) {
  const nanti = new Map(db);
  for (const [p, d] of tulis) nanti.set(p, { d });
  for (const [p, d] of tulis) {
    if (db.has(p) && /\/(akses\/pembuat|log\/[^/]+|tautMid\/[^/]+)$|^audit\//.test(p)) return false;
    const m = /^(.*)\/tautMid\/([^/]+)$/.exec(p);
    if (m) { const a = nanti.get(`${m[1]}/akun/${d.uid}`); if (!a || a.d.status !== 'terverifikasi' || a.d.mid !== m[2] || !nanti.has(`${m[1]}/members/${m[2]}`)) return false; }
  }
  return true;
}
function buatPulih(g, kirim) {
  let kena = false, putus = false;
  async function commit(tulis, dibaca) {
    const paths = tulis.map((t) => t[0]), catat = (hasil) => kirim.push({ paths, hasil });
    if (putus) { catat('tak-terkirim'); throw galatKode('unavailable'); }
    const sasaran = g && !kena && paths.some((p) => p.endsWith('/' + g.pada));
    if (sasaran) {
      kena = true; putus = !!g.terus;
      if (g.jenis === 'tak-terkirim') { catat('tak-terkirim'); throw galatKode('unavailable'); }
      if (g.jenis === 'sela') await g.aksi();
    }
    for (const [p, u] of dibaca) if ((db.has(p) ? db.get(p).u : 0) !== u) { catat('ditolak-bentrok'); throw galatKode('aborted'); }
    if (!izinkan(tulis)) { catat('ditolak-rules'); throw galatKode('permission-denied'); }
    for (const [p, d] of tulis) simpan(p, d);
    if (sasaran && g.jenis === 'respons-hilang') { catat('respons-hilang'); throw galatKode('unavailable'); }
    catat('diterapkan');
  }
  return {
    collection: kol,
    runTransaction: async (fn) => {
      for (let coba = 1; ; coba++) {
        const tulis = [], dibaca = new Map();
        await fn({ get: async (r) => { dibaca.set(r.path, db.has(r.path) ? db.get(r.path).u : 0); return snap(r.path); }, set: (r, d) => tulis.push([r.path, salin(d)]) });
        try { return await commit(tulis, dibaca); } catch (e) { if (coba >= 5 || !['aborted', 'unavailable'].includes(e.code)) throw e; }
      }
    },
  };
}
const P = {
  kosongkan: async () => { db = new Map(); sela = null; },
  selaSesudahBaca: (ke, aksi) => { sela = { ke, aksi }; },   // ke = pembacaan members ke-berapa (2 = baca ulang akhir)
  tulis: async (p, d) => simpan(p, d),
  hapus: async (p) => { db.delete(p); },
  baca: async (p) => (db.has(p) ? salin(db.get(p).d) : undefined),
  keadaan: async () => new Map([...db].map(([p, v]) => [p, { d: salin(v.d), u: v.u }])),
  pulih: async (gangguan, berkas) => {
    const kirim = [], el = { className: '', textContent: '' }, galat = [];
    let beres;
    const akhir = new Promise((ok) => { beres = ok; });
    Object.defineProperty(el, 'textContent', { get() { return this.t; }, set(v) { this.t = v; if (this.className === 'ok' || this.className === 'err') beres(); } });
    const lingkungan = {
      dvPulih: salin(berkas || jalankan.cadangan()), fdb: buatPulih(gangguan, kirim), auth: { currentUser: { uid: jalankan.DEV } }, $: () => el,
      simpanRoom: () => {}, DVLIST: [], dvGrup: {}, dvInfo: {}, tampilSemuaRoom: () => {}, muatAudit: () => {},
    };
    new Function(...Object.keys(lingkungan), src + '\npulihRoom();')(...Object.values(lingkungan));
    let waktu;
    await Promise.race([akhir, new Promise((_, no) => { waktu = setTimeout(() => no(new Error('pulihRoom tidak selesai')), 10000); })]);
    clearTimeout(waktu);
    return { layar: el.textContent, kelas: el.className, kirim, galat };
  },
};
jalankan(P, 'TIRUAN (logika saja, bukan Emulator)').catch((e) => { console.error(e); process.exit(1); });
