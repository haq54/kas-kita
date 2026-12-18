/* Penganalisis statis untuk "pagar" pemecahan app.js (Tahap pagar tes).
 * Memakai pengurai JavaScript sungguhan (acorn) dan resolusi lingkup, BUKAN pencocokan teks:
 * deklarasi, acuan identifier, bayangan nama (shadowing), dan pernyataan tingkat atas dibaca dari pohon sintaks.
 * Batas yang diketahui (dicatat di README): akses dinamis (window[nama], eval, with) tidak terlihat; fungsi yang dilewatkan sebagai
 * argumen hanya dianggap berjalan saat muat bila dipanggil sinkron oleh metode larik (forEach/map/...) atau berupa IIFE. */
'use strict';
const acorn = require('acorn');

const SINKRON = new Set(['forEach', 'map', 'filter', 'reduce', 'reduceRight', 'some', 'every', 'find', 'findIndex', 'flatMap', 'sort']);

/** Urai sebagai SKRIP KLASIK: 'return' di tingkat atas menjadi galat (penting saat IIFE dilepas). */
function urai(src) { return acorn.parse(src, { ecmaVersion: 'latest', sourceType: 'script', locations: true }); }

function anak(n) {
  const out = [];
  for (const k of Object.keys(n)) {
    if (k === 'loc' || k === 'type' || k === 'start' || k === 'end') continue;
    const v = n[k];
    if (v && typeof v.type === 'string') out.push(v);
    else if (Array.isArray(v)) v.forEach((x) => { if (x && typeof x.type === 'string') out.push(x); });
  }
  return out;
}
const adaFungsi = (n) => n.type === 'FunctionDeclaration' || n.type === 'FunctionExpression' || n.type === 'ArrowFunctionExpression';

function namaPola(p, out) {
  if (!p) return out;
  switch (p.type) {
    case 'Identifier': out.push(p.name); break;
    case 'ObjectPattern': p.properties.forEach((x) => namaPola(x.type === 'RestElement' ? x.argument : x.value, out)); break;
    case 'ArrayPattern': p.elements.forEach((x) => namaPola(x, out)); break;
    case 'RestElement': namaPola(p.argument, out); break;
    case 'AssignmentPattern': namaPola(p.left, out); break;
  }
  return out;
}

/** IIFE: satu pernyataan ekspresi berupa pemanggilan function expression (juga bentuk !function(){}()). */
function fungsiIife(stmt) {
  if (!stmt || stmt.type !== 'ExpressionStatement') return null;
  let e = stmt.expression;
  if (e.type === 'UnaryExpression') e = e.argument;
  return e.type === 'CallExpression' && e.callee.type === 'FunctionExpression' ? e.callee : null;
}

/** Lingkup efektif berkas: isi IIFE bila berkas hanyalah satu IIFE, selain itu program itu sendiri (= lingkup global skrip klasik). */
function efektif(ast) {
  const isi = ast.body.filter((s) => !s.directive);
  const fn = isi.length === 1 ? fungsiIife(isi[0]) : null;
  if (fn) return { iife: true, fn, stmts: fn.body.body.filter((s) => !s.directive), params: fn.params.reduce((a, p) => namaPola(p, a), []) };
  return { iife: false, fn: null, stmts: isi, params: [] };
}

/** var yang terangkat (hoisted) di dalam pernyataan bersarang, tanpa menembus batas fungsi. */
function varBersarang(n, out) {
  if (adaFungsi(n) || n.type === 'StaticBlock') return;
  if (n.type === 'VariableDeclaration' && n.kind === 'var') n.declarations.forEach((d) => namaPola(d.id, []).forEach((x) => out.push({ nama: x, jenis: 'var' })));
  anak(n).forEach((c) => varBersarang(c, out));
}

/** Deklarasi pada lingkup fungsi/program dari daftar pernyataannya. */
function deklarasi(stmts) {
  const out = [];
  stmts.forEach((s) => {
    if (s.type === 'FunctionDeclaration') out.push({ nama: s.id.name, jenis: 'function' });
    else if (s.type === 'ClassDeclaration') out.push({ nama: s.id.name, jenis: 'class' });
    else if (s.type === 'VariableDeclaration') s.declarations.forEach((d) => namaPola(d.id, []).forEach((x) => out.push({ nama: x, jenis: s.kind })));
    else varBersarang(s, out);
    if (s.type === 'VariableDeclaration' && s.kind === 'var') return;
    if (s.type !== 'FunctionDeclaration' && s.type !== 'ClassDeclaration' && s.type !== 'VariableDeclaration') return;
  });
  return out;
}

/** Deklarasi tingkat atas yang ganda dan berbahaya: function/class/let/const diulang, atau function bertabrakan dengan var. */
function duplikat(decl) {
  const per = new Map();
  decl.forEach((d) => { (per.get(d.nama) || per.set(d.nama, []).get(d.nama)).push(d.jenis); });
  const out = [];
  per.forEach((jenis, nama) => { if (jenis.length > 1 && jenis.some((j) => j !== 'var')) out.push({ nama, jenis }); });
  return out;
}

/* Penjaga typeof: acuan ke X dianggap aman HANYA bila tercakup secara leksikal oleh pemeriksaan typeof X yang benar-benar melindunginya:
 *   if (typeof X !== 'undefined' && ...) { ...X... }     (cabang jika, dan operand kanan &&)
 *   typeof X !== 'undefined' ? ...X... : ...             (cabang pertama)
 *   if (typeof X === 'undefined') {...} else { ...X... } (cabang else)
 * Pemeriksaan typeof di tempat lain TIDAK melindungi pemakaian X di luar cakupan itu. Gabungan dengan || tidak dianggap melindungi (konservatif). */
const penjaga = [];
const terjaga = (n) => penjaga.some((set) => set.has(n));
function tipeofNama(n) { return n && n.type === 'UnaryExpression' && n.operator === 'typeof' && n.argument.type === 'Identifier' ? n.argument.name : null; }
const literalTeks = (n) => n && n.type === 'Literal' && typeof n.value === 'string' ? n.value : null;
/** Nama yang pasti ADA bila tes bernilai benar (positif) atau bila tes bernilai salah (negatif = else). */
function garansi(t, positif) {
  const out = new Set();
  if (!t) return out;
  if (t.type === 'LogicalExpression' && t.operator === '&&' && positif) { garansi(t.left, true).forEach((x) => out.add(x)); garansi(t.right, true).forEach((x) => out.add(x)); return out; }
  if (t.type === 'BinaryExpression') {
    const nm = tipeofNama(t.left) || tipeofNama(t.right), lit = literalTeks(t.left) !== null ? literalTeks(t.left) : literalTeks(t.right);
    if (nm && lit !== null) {
      const sama = t.operator === '===' || t.operator === '==', beda = t.operator === '!==' || t.operator === '!=';
      if (positif && ((beda && lit === 'undefined') || (sama && lit !== 'undefined'))) out.add(nm);
      if (!positif && sama && lit === 'undefined') out.add(nm);
    }
  }
  return out;
}
const dalamPenjaga = (set, fn) => { if (!set.size) return fn(); penjaga.push(set); try { return fn(); } finally { penjaga.pop(); } };

const Scope = (induk, names) => ({ induk, names: new Set(names) });
function cari(s, nama) { for (; s; s = s.induk) if (s.names.has(nama)) return s; return null; }
const namaBlok = (stmts) => deklarasi(stmts.filter((s) => s.type === 'ClassDeclaration' || s.type === 'FunctionDeclaration' || (s.type === 'VariableDeclaration' && s.kind !== 'var'))).map((d) => d.nama);

/**
 * Jalan pohon dengan resolusi lingkup. onRef(nama, scopeDitemukan, node, typeofSaja) dipanggil untuk tiap ACUAN identifier
 * (bukan deklarasi, bukan kunci properti). masuk(fn, induk) memutuskan apakah isi sebuah fungsi dijalani.
 */
function jalan(n, scope, onRef, masuk, induk) {
  if (!n) return;
  switch (n.type) {
    case 'Identifier': onRef(n.name, cari(scope, n.name), n, terjaga(n.name)); return;
    case 'IfStatement':
      jalan(n.test, scope, onRef, masuk, n);
      dalamPenjaga(garansi(n.test, true), () => jalan(n.consequent, scope, onRef, masuk, n));
      dalamPenjaga(garansi(n.test, false), () => jalan(n.alternate, scope, onRef, masuk, n));
      return;
    case 'ConditionalExpression':
      jalan(n.test, scope, onRef, masuk, n);
      dalamPenjaga(garansi(n.test, true), () => jalan(n.consequent, scope, onRef, masuk, n));
      dalamPenjaga(garansi(n.test, false), () => jalan(n.alternate, scope, onRef, masuk, n));
      return;
    case 'LogicalExpression':
      jalan(n.left, scope, onRef, masuk, n);
      dalamPenjaga(n.operator === '&&' ? garansi(n.left, true) : new Set(), () => jalan(n.right, scope, onRef, masuk, n));
      return;
    case 'MemberExpression': jalan(n.object, scope, onRef, masuk, n); if (n.computed) jalan(n.property, scope, onRef, masuk, n); return;
    case 'Property': if (n.computed) jalan(n.key, scope, onRef, masuk, n); jalan(n.value, scope, onRef, masuk, n); return;
    case 'MethodDefinition': if (n.computed) jalan(n.key, scope, onRef, masuk, n); jalan(n.value, scope, onRef, masuk, n); return;   // isi metode = fungsi: dilewati bila mode saat-muat
    case 'PropertyDefinition':
      // kunci terhitung dievaluasi saat kelas dideklarasikan; nilai field STATIS juga; nilai field instance baru berjalan saat `new` (dilewati di mode saat-muat)
      if (n.computed) jalan(n.key, scope, onRef, masuk, n);
      if (n.value && (!masuk || n.static)) jalan(n.value, scope, onRef, masuk, n);
      return;
    case 'StaticBlock': { const sc = Scope(scope, deklarasi(n.body).map((d) => d.nama).concat(namaBlok(n.body))); n.body.forEach((st) => jalan(st, sc, onRef, masuk, n)); return; }   // berjalan saat kelas dideklarasikan, lingkupnya sendiri
    case 'LabeledStatement': jalan(n.body, scope, onRef, masuk, n); return;
    case 'BreakStatement': case 'ContinueStatement': return;
    case 'UnaryExpression':
      if (n.operator === 'typeof' && n.argument.type === 'Identifier') { onRef(n.argument.name, cari(scope, n.argument.name), n.argument, true); return; }   // operand typeof itu sendiri aman
      jalan(n.argument, scope, onRef, masuk, n); return;
    case 'VariableDeclaration': n.declarations.forEach((d) => { pola(d.id, scope, onRef, masuk); jalan(d.init, scope, onRef, masuk, d); }); return;
    case 'FunctionDeclaration': case 'FunctionExpression': case 'ArrowFunctionExpression': {
      if (masuk && !masuk(n, induk)) return;
      const names = n.params.reduce((a, p) => namaPola(p, a), ['arguments']);
      if (n.type === 'FunctionExpression' && n.id) names.push(n.id.name);
      let body = [];
      if (n.body.type === 'BlockStatement') { body = n.body.body; deklarasi(body).forEach((d) => names.push(d.nama)); namaBlok(body).forEach((x) => names.push(x)); }
      const sc = Scope(scope, names);
      n.params.forEach((p) => pola(p, sc, onRef, masuk));
      if (n.body.type === 'BlockStatement') body.forEach((s) => jalan(s, sc, onRef, masuk, n.body)); else jalan(n.body, sc, onRef, masuk, n);
      return;
    }
    case 'BlockStatement': { const sc = Scope(scope, namaBlok(n.body)); n.body.forEach((s) => jalan(s, sc, onRef, masuk, n)); return; }
    case 'ForStatement': case 'ForInStatement': case 'ForOfStatement': {
      const init = n.type === 'ForStatement' ? n.init : n.left;
      const nm = init && init.type === 'VariableDeclaration' && init.kind !== 'var' ? init.declarations.reduce((a, d) => namaPola(d.id, a), []) : [];
      const sc = Scope(scope, nm);
      anak(n).forEach((c) => jalan(c, sc, onRef, masuk, n));
      return;
    }
    case 'CatchClause': { const sc = Scope(scope, n.param ? namaPola(n.param, []) : []); if (n.param) pola(n.param, sc, onRef, masuk); jalan(n.body, sc, onRef, masuk, n); return; }
    case 'SwitchStatement': {
      jalan(n.discriminant, scope, onRef, masuk, n);
      const sc = Scope(scope, namaBlok(n.cases.reduce((a, c) => a.concat(c.consequent), [])));
      n.cases.forEach((c) => { jalan(c.test, sc, onRef, masuk, c); c.consequent.forEach((s) => jalan(s, sc, onRef, masuk, c)); });
      return;
    }
    case 'ClassDeclaration': case 'ClassExpression': {
      const sc = Scope(scope, n.id && n.type === 'ClassExpression' ? [n.id.name] : []);
      jalan(n.superClass, scope, onRef, masuk, n); n.body.body.forEach((m) => jalan(m, sc, onRef, masuk, n)); return;
    }
    default: anak(n).forEach((c) => jalan(c, scope, onRef, masuk, n));
  }
}
function pola(p, scope, onRef, masuk) {
  if (!p) return;
  switch (p.type) {
    case 'ObjectPattern': p.properties.forEach((x) => { if (x.type === 'RestElement') pola(x.argument, scope, onRef, masuk); else { if (x.computed) jalan(x.key, scope, onRef, masuk, x); pola(x.value, scope, onRef, masuk); } }); break;
    case 'ArrayPattern': p.elements.forEach((x) => pola(x, scope, onRef, masuk)); break;
    case 'RestElement': pola(p.argument, scope, onRef, masuk); break;
    case 'AssignmentPattern': pola(p.left, scope, onRef, masuk); jalan(p.right, scope, onRef, masuk, p); break;
  }
}

/** Fungsi dijalani saat muat hanya bila dipanggil langsung (IIFE) atau menjadi argumen metode larik sinkron. */
function masukSaatMuat(fn, induk) {
  if (!induk || induk.type !== 'CallExpression') return false;
  if (induk.callee === fn) return true;
  return induk.callee.type === 'MemberExpression' && !induk.callee.computed && SINKRON.has(induk.callee.property.name) && induk.arguments.indexOf(fn) > -1;
}

/* Daftar pernyataan BERPENGARUH untuk fixture urutan muat (var tanpa pemanggilan tidak dicantumkan agar fixture tidak memuat ratusan baris);
 * acuan dari SEMUA initializer tetap dianalisis untuk urutan muat (lihat analisis()). */
function dijalankanSaatMuat(s) {
  switch (s.type) {
    case 'FunctionDeclaration': case 'EmptyStatement': return false;
    case 'ClassDeclaration': return adaPanggilan(s);
    case 'VariableDeclaration': return s.declarations.some((d) => d.init && adaPanggilan(d.init));
    default: return true;
  }
}
function adaPanggilan(n) {
  if (adaFungsi(n)) return false;
  if (n.type === 'CallExpression' || n.type === 'NewExpression' || n.type === 'AwaitExpression') return true;
  if (n.type === 'StaticBlock') return n.body.length > 0;   // blok statis selalu berjalan saat kelas dideklarasikan
  if (n.type === 'PropertyDefinition' && !n.static) return n.computed && adaPanggilan(n.key);   // initializer instance baru berjalan saat new
  return anak(n).some(adaPanggilan);
}

/** Analisis satu berkas: deklarasi, duplikat, pernyataan saat-muat, acuan bebas per fungsi, acuan saat-muat, acuan tak terselesaikan. */
function analisis(src) {
  const ast = urai(src);
  const ef = efektif(ast);
  const decl = deklarasi(ef.stmts);
  const nama = new Set(decl.map((d) => d.nama).concat(ef.params));
  const TOP = Scope(null, [...nama]);
  const fungsi = {}; // nama -> Set nama acuan yang resolusinya sampai ke TOP atau global
  const hit = (set) => (n, found) => { if (found === TOP || found === null) set.add(n); };
  ef.stmts.forEach((s) => {
    if (s.type === 'FunctionDeclaration') { const set = new Set(); jalan(s, TOP, hit(set), null, null); fungsi[s.id.name] = set; }
    else if (s.type === 'VariableDeclaration') s.declarations.forEach((d) => {
      if (d.init && adaFungsi(d.init) && d.id.type === 'Identifier') { const set = new Set(); jalan(d.init, TOP, hit(set), null, null); fungsi[d.id.name] = set; }
    });
  });
  const saatMuat = new Set(), pernyataan = [];
  // Acuan yang BENAR-BENAR dievaluasi saat berkas dimuat: pernyataan berefek DAN seluruh initializer var/let/const
  // (var x = NamaGlobal; var y = a.b; var z = c ? d : e; var { p } = q; isi larik/objek literal), kecuali isi fungsi yang hanya didefinisikan.
  // Kelas: yang dievaluasi saat dideklarasikan = heritage (extends), kunci terhitung ([nama]), initializer field STATIS, dan blok static {};
  // isi metode/konstruktor dan initializer field instance hanya berjalan saat dipanggil/new, jadi tidak dihitung.
  ef.stmts.forEach((s) => {
    if (dijalankanSaatMuat(s)) pernyataan.push(s.type + ': ' + src.slice(s.start, s.end).replace(/\s+/g, ' ').slice(0, 48));
    if (s.type === 'FunctionDeclaration' || s.type === 'EmptyStatement') return;
    jalan(s, TOP, hit(saatMuat), masukSaatMuat, null);
  });
  const tak = new Map();
  // Acuan tak terselesaikan: nama -> true bila SEMUA acuannya aman (operand typeof atau tercakup penjaga typeof yang melindunginya).
  const semua = (n, found, node, aman) => { if (found !== null) return; if (!tak.has(n)) tak.set(n, true); if (!aman) tak.set(n, false); };
  ef.stmts.forEach((s) => jalan(s, TOP, semua, null, null));
  // penugasan tanpa deklarasi (variabel global tak sengaja) juga tak terselesaikan: ikut tertangkap lewat jalan() pada AssignmentExpression.left
  return { iife: ef.iife, deklarasi: decl, nama, duplikat: duplikat(decl), fungsi, saatMuat, pernyataan, takTerselesaikan: tak };
}

/**
 * Analisis gabungan menurut urutan muat. berkas = [{ nama, src }] (urutan = urutan di index.html).
 * Hasil: global (nama -> berkas pemilik; hanya berkas tanpa IIFE), duplikatGlobal, pelanggaranUrutan, pernyataan (urutan), takTerselesaikan.
 */
function gabungan(berkas) {
  const per = berkas.map((b) => Object.assign({ berkas: b.nama }, analisis(b.src)));
  const pemilik = new Map(), dupGlobal = [];
  per.forEach((a, i) => { if (!a.iife) a.nama.forEach((n) => { if (pemilik.has(n) && pemilik.get(n).idx !== i) dupGlobal.push({ nama: n, berkas: [pemilik.get(n).berkas, a.berkas] }); else pemilik.set(n, { berkas: a.berkas, idx: i }); }); });
  const pelanggaran = [];
  per.forEach((a, i) => {
    const kunjung = new Set();
    const telusur = (nama, idxAsal, rantai, ber) => {
      // ber: analisis berkas tempat `nama` dicari
      const sendiri = ber.nama.has(nama);
      const pm = sendiri ? (ber.iife ? null : { berkas: ber.berkas, idx: per.indexOf(ber) }) : pemilik.get(nama);
      const sumber = sendiri ? ber : (pm ? per[pm.idx] : null);
      if (!sumber) return;
      const idx = per.indexOf(sumber);
      if (!sendiri && idx > i) { pelanggaran.push({ dari: a.berkas, nama, dimuatDi: sumber.berkas, rantai }); return; }
      const kunci = sumber.berkas + ':' + nama;
      if (kunjung.has(kunci)) return; kunjung.add(kunci);
      const f = sumber.fungsi[nama];
      if (f) f.forEach((n2) => telusur(n2, idx, rantai.concat(nama), sumber));
    };
    a.saatMuat.forEach((n) => telusur(n, i, [], a));
  });
  const takMap = new Map();
  per.forEach((a) => a.takTerselesaikan.forEach((tipeof, n) => { if (!pemilik.has(n)) { const l = takMap.get(n); takMap.set(n, l === undefined ? { aman: tipeof, berkas: [a.berkas] } : { aman: l.aman && tipeof, berkas: l.berkas.concat(a.berkas) }); } }));
  return { per, global: [...pemilik.keys()], pemilik, duplikatGlobal: dupGlobal, pelanggaranUrutan: pelanggaran, pernyataan: [].concat(...per.map((a) => a.pernyataan)), takTerselesaikan: takMap };
}

module.exports = { urai, efektif, deklarasi, duplikat, analisis, gabungan };
