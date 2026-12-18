/* Uji penganalisis statis itu sendiri dengan contoh sintetis: pagar yang tidak terbukti bisa gagal tidak berguna.
 * Setiap pemeriksaan memastikan sebuah pelanggaran BENAR-BENAR terdeteksi, dan bentuk yang sah TIDAK menimbulkan alarm palsu. */
const { cek, selesai } = require('../helpers');
const A = require('../static/analisis');
const G = (...src) => A.gabungan(src.map((s, i) => ({ nama: 'f' + (i + 1) + '.js', src: s })));
const melempar = (s) => { try { A.urai(s); return false; } catch (e) { return /return/.test(e.message); } };

cek('Z1 return di tingkat atas skrip klasik ditolak; di dalam fungsi/IIFE diterima', melempar('var a = 1; return;') && !melempar('(function(){ if (!x) { return; } })();'));
cek('Z2 IIFE dikenali (juga !function(){}() dan dengan argumen); dua pernyataan bukan IIFE',
  A.efektif(A.urai('(function(){ var a; })();')).iife && A.efektif(A.urai("'use strict'; (function(r){ var a; })(this);")).iife && A.efektif(A.urai('!function(){ var a; }();')).iife &&
  !A.efektif(A.urai('(function(){})(); var b;')).iife && !A.efektif(A.urai('function f(){}')).iife);
let a = A.analisis('function f(){} function f(){}');
cek('Z3 function ganda terdeteksi', a.duplikat.length === 1 && a.duplikat[0].nama === 'f');
a = A.analisis('var x = 1; function x(){}');
cek('Z4 function bertabrakan dengan var terdeteksi', a.duplikat.length === 1 && a.duplikat[0].nama === 'x');
a = A.analisis('var x = 1; var x = 2; if (1) { var y; } var y;');
cek('Z5 var ganda murni tidak dianggap berbahaya; var di dalam blok ikut terhitung sebagai deklarasi', a.duplikat.length === 0 && a.nama.has('y'));
a = A.analisis('let q = 1; { let q = 2; } function g(){ let q = 3; }');
cek('Z6 let bersarang yang menutupi (shadowing) bukan duplikat', a.duplikat.length === 0);

let g = G('var s = 1; function a(){}', 'function a(){} var t;');
cek('Z7 nama global ganda antar dua berkas (tanpa IIFE) terdeteksi', g.duplikatGlobal.length === 1 && g.duplikatGlobal[0].nama === 'a');
g = G('(function(){ function a(){} })();', '(function(){ function a(){} })();');
cek('Z8 nama sama di dua IIFE bukan nama global ganda (lingkupnya terpisah)', g.duplikatGlobal.length === 0 && g.global.length === 0);

g = G('b();', 'function b(){}');
cek('Z9 acuan saat-muat langsung ke berkas yang dimuat lebih akhir = pelanggaran', g.pelanggaranUrutan.length === 1 && g.pelanggaranUrutan[0].nama === 'b');
g = G('function b(){}', 'b();');
cek('Z10 urutan yang benar (dimuat lebih dulu) tidak menimbulkan pelanggaran', g.pelanggaranUrutan.length === 0);
g = G('function a(){ b(); } a();', 'function b(){}');
cek('Z11 pelanggaran transitif (fungsi yang dipanggil saat muat memakai nama dari berkas akhir) terdeteksi', g.pelanggaranUrutan.length === 1 && g.pelanggaranUrutan[0].nama === 'b' && g.pelanggaranUrutan[0].rantai.join() === 'a');
g = G("function a(){ b(); } document.addEventListener('click', function(){ a(); });", 'function b(){}');
cek('Z12 pemakaian di dalam fungsi yang hanya didaftarkan sebagai penangan tidak dihitung (jalan setelah semua dimuat)', g.pelanggaranUrutan.length === 0);
g = G('[1].forEach(function(){ b(); });', 'function b(){}');
cek('Z13 callback sinkron larik dihitung berjalan saat muat', g.pelanggaranUrutan.length === 1);
g = G('(function(){ b(); })();', 'function b(){}');
cek('Z14 IIFE di dalam berkas dihitung berjalan saat muat', g.pelanggaranUrutan.length === 1);
g = G('function a(b){ return b; } a(1); var u = function(){ var b = 1; return b; }; u();', 'function b(){}');
cek('Z15 parameter dan variabel lokal yang kebetulan bernama sama dengan global di berkas akhir tidak menimbulkan alarm palsu', g.pelanggaranUrutan.length === 0);
g = G('(function(){ var r = b; })();', '(function(){ function b(){} })();');
cek('Z16 nama di dalam IIFE berkas lain tidak terlihat sebagai global (tak terselesaikan, bukan pelanggaran urutan)', g.pelanggaranUrutan.length === 0 && g.takTerselesaikan.has('b'));

a = A.analisis('var o = { k: 1, m: function(){ return z; } }; o.k; o.w = q; lab: for (;;) { break lab; } var { s1, s2: s3 } = o; ({ t1 }); function p({ d1 = e1 }){ return d1; }');
const tak = [...a.takTerselesaikan.keys()].sort().join();
cek('Z17 kunci properti, anggota (o.k), label, dan nama yang dideklarasikan bukan acuan; acuan sungguhan (z, q, t1, e1) tertangkap', tak === 'e1,q,t1,z', tak);
a = A.analisis("if (typeof module !== 'undefined') { module.exports = 1; } else { root = 2; } implisit = 3;");
cek('Z18 pemakaian yang dilindungi typeof aman; penugasan ke variabel tak terdeklarasi (implisit) dan nama tanpa penjaga tertangkap', a.takTerselesaikan.get('module') === true && a.takTerselesaikan.get('implisit') === false && a.takTerselesaikan.get('root') === false);
a = A.analisis("var x = 1; function f(){} function h(){} var y = f(); var k = [1].map(function(){ return 1; }); document.addEventListener('c', h); if (x) { y = 2; } try { f(); } catch (e) {}");
cek('Z19 pernyataan saat-muat: deklarasi fungsi dan var tanpa panggilan dikecualikan; var berpanggilan, ekspresi, if, try dihitung',
  a.pernyataan.length === 5 && /^VariableDeclaration: var y/.test(a.pernyataan[0]) && /^VariableDeclaration: var k/.test(a.pernyataan[1]) && /^ExpressionStatement/.test(a.pernyataan[2]) && /^IfStatement/.test(a.pernyataan[3]) && /^TryStatement/.test(a.pernyataan[4]), JSON.stringify(a.pernyataan));

/* ---- Perbaikan 1: initializer yang berjalan saat muat ---- */
const langgar = (k1, k2) => G(k1, k2).pelanggaranUrutan.map((p) => p.nama).join();
cek('I1 var x = NamaGlobal (referensi langsung) dari berkas yang lebih akhir = pelanggaran', langgar('var x = Gb;', 'var Gb = 1;') === 'Gb');
cek('I2 akses properti pada initializer: var x = Gb.prop;', langgar('var x = Gb.prop;', 'var Gb = {};') === 'Gb');
cek('I3 ekspresi kondisional di initializer: var x = c ? Gb : 1;', langgar('var c = 1; var x = c ? Gb : 1;', 'var Gb = 1;') === 'Gb' && langgar('var c = 1; var x = c ? 1 : Gb;', 'var Gb = 1;') === 'Gb');
cek('I4 destructuring: var { a } = Gb; var [p] = Gb; dan nilai bawaan var { a = Gb } = o;', langgar('var { a } = Gb;', 'var Gb = {};') === 'Gb' && langgar('var [p] = Gb;', 'var Gb = [];') === 'Gb' && langgar('var o = {}; var { a = Gb } = o;', 'var Gb = 1;') === 'Gb');
cek('I5 literal larik/objek/templat/operator di initializer', langgar('var a = [Gb];', 'var Gb = 1;') === 'Gb' && langgar('var a = { k: Gb };', 'var Gb = 1;') === 'Gb' && langgar('var a = `x${Gb}`;', 'var Gb = 1;') === 'Gb' && langgar('var a = Gb || 1;', 'var Gb = 1;') === 'Gb' && langgar('var a = -Gb;', 'var Gb = 1;') === 'Gb');
cek('I6 let dan const sama dengan var', langgar('let a = Gb;', 'var Gb = 1;') === 'Gb' && langgar('const a = Gb;', 'var Gb = 1;') === 'Gb');
cek('I7 isi fungsi yang HANYA didefinisikan tidak dianggap berjalan (function expression, arrow, metode objek)',
  langgar('var f = function(){ return Gb; };', 'var Gb = 1;') === '' && langgar('var f = () => Gb;', 'var Gb = 1;') === '' && langgar('var o = { m: function(){ return Gb; }, n() { return Gb; } };', 'var Gb = 1;') === '');
cek('I8 IIFE dan callback sinkron di dalam initializer dihitung berjalan', langgar('var x = (function(){ return Gb; })();', 'var Gb = 1;') === 'Gb' && langgar('var x = [1].map(function(){ return Gb; });', 'var Gb = 1;') === 'Gb');
cek('I9 initializer yang memanggil fungsi yang memakai nama akhir (transitif)', langgar('function a(){ return Gb; } var x = a();', 'var Gb = 1;') === 'Gb');
cek('I10 tanpa alarm palsu: initializer ke nama dari berkas lebih awal, lokal, parameter, dan literal', langgar('var Gb = 1;', 'var x = Gb; var y = 5; var z = { k: y }; var [p, q] = [1, 2]; function f(Gb2){ var w = Gb2; return w; } var u = f(1);') === '');
cek('I11 heritage kelas (class A extends Gb) berjalan saat muat; isi metodenya tidak', langgar('class A extends Gb {}', 'var Gb = class {};') === 'Gb' && langgar('class A { m(){ return Gb; } }', 'var Gb = 1;') === '');
cek('I12 var yang menutupi (shadow) nama global akhir di dalam IIFE tidak memicu alarm', langgar('(function(){ var Gb = 1; var x = Gb; })();', 'var Gb = 2;') === '');
cek('I13 pernyataan var tanpa panggilan tetap tidak masuk daftar snapshot, tetapi initializernya dianalisis', A.analisis('var a = b; var c = d();').pernyataan.length === 1 && A.analisis('var a = b;').saatMuat.has('b'));

/* ---- Perbaikan 2: pengecualian typeof hanya untuk acuan yang benar-benar dilindungi ---- */
const aman = (src, nm) => A.analisis(src).takTerselesaikan.get(nm);
cek('T1 contoh dari catatan: typeof lalu pemakaian tanpa penjaga TIDAK aman', aman("if (typeof KaskitaConfig !== 'undefined') {} KaskitaConfig.init();", 'KaskitaConfig') === false);
cek('T2 pemakaian di dalam cabang if yang dilindungi aman', aman("if (typeof K !== 'undefined') { K.init(); }", 'K') === true);
cek('T3 operand kanan && yang dilindungi aman; operand kiri tanpa penjaga tidak', aman("typeof K !== 'undefined' && K.x;", 'K') === true && aman("K.x && typeof K !== 'undefined';", 'K') === false);
cek('T4 ekspresi kondisional: cabang pertama aman, cabang kedua tidak', aman("var r = typeof K !== 'undefined' ? K : null;", 'K') === true && aman("var r = typeof K !== 'undefined' ? 0 : K;", 'K') === false);
cek('T5 bentuk negatif: cabang else dari typeof === "undefined" aman, cabang then tidak', aman("if (typeof K === 'undefined') { var a = 1; } else { K.f(); }", 'K') === true && aman("if (typeof K === 'undefined') { K.f(); }", 'K') === false);
cek('T6 penjaga tidak bocor ke cabang else dari penjaga positif', aman("if (typeof K !== 'undefined') {} else { K.x; }", 'K') === false);
cek('T7 penjaga untuk nama lain tidak melindungi: typeof A tidak melindungi B', aman("if (typeof A !== 'undefined') { B.x; }", 'B') === false);
cek('T8 penjaga bergabung dengan || tidak dianggap melindungi (konservatif)', aman("if (typeof K !== 'undefined' || z) { K.x; }", 'K') === false);
cek('T9 typeof === "function"/"object" (bukan "undefined") melindungi pada cabang jika', aman("if (typeof K === 'function') { K(); }", 'K') === true && aman("if (typeof K === 'object') { K.a; }", 'K') === true);
cek('T10 satu pemakaian tak terlindungi cukup menandai nama tidak aman, di antara banyak yang aman', aman("if (typeof K !== 'undefined') { K.a; } if (typeof K !== 'undefined') { K.b; } K.c;", 'K') === false);
cek('T11 pola berkas dual Node/browser (module.exports) tetap aman; nama dengan typeof sendirian (hanya operand) aman', aman("if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.X = api;", 'module') === true && aman("var t = typeof K;", 'K') === true);
cek('T12 pemakaian tak aman muncul di analisis gabungan (dipakai tes W2)', G("if (typeof K !== 'undefined') {} K.init();").takTerselesaikan.get('K').aman === false && G("if (typeof K !== 'undefined') { K.init(); }").takTerselesaikan.get('K').aman === true);
cek('T13 nama yang dideklarasikan di berkas lain bukan tak terselesaikan walau typeof-nya dipakai', !G("if (typeof K !== 'undefined') { K.init(); } K.y;", 'var K = {};').takTerselesaikan.has('K'));

/* ---- Perbaikan 3: bagian kelas yang dievaluasi saat deklarasi ---- */
const L = (k1, k2) => langgar(k1, k2 === undefined ? 'var Gb = 1;' : k2);
cek('K1 kunci terhitung metode: class A { [Gb]() {} } dan static [Gb]() {} = pelanggaran', L('class A { [Gb]() {} }') === 'Gb' && L('class A { static [Gb]() {} }') === 'Gb' && L('class A { get [Gb]() { return 1; } }') === 'Gb');
cek('K2 kunci terhitung field: class A { [Gb] = 1; } dan static [Gb] = 1 = pelanggaran (kunci dievaluasi saat deklarasi, juga untuk instance)', L('class A { [Gb] = 1; }') === 'Gb' && L('class A { static [Gb] = 1; }') === 'Gb');
cek('K3 initializer field statis: static x = Gb; static y = Gb.z; static w = c ? Gb : 1;', L('class A { static x = Gb; }') === 'Gb' && L('class A { static y = Gb.z; }') === 'Gb' && L('var c = 1; class A { static w = c ? Gb : 1; }') === 'Gb');
cek('K4 blok statis: class A { static { Gb.init(); } } = pelanggaran', L('class A { static { Gb.init(); } }') === 'Gb');
cek('K5 blok statis memakai fungsi berefek transitif (static { f(); } dengan f memakai nama akhir)', L('function f(){ return Gb; } class A { static { f(); } }') === 'Gb');
cek('K6 isi metode, konstruktor, getter/setter, dan metode statis TIDAK dihitung', L('class A { m() { return Gb; } constructor() { Gb; } get g() { return Gb; } set s(v) { Gb = v; } static sm() { return Gb; } async am() { return Gb; } *gen() { yield Gb; } }') === '');
cek('K7 initializer field instance TIDAK dihitung (x = Gb; #p = Gb; arrow dan fungsi sebagai nilai)', L('class A { x = Gb; #p = Gb; f = () => Gb; g = function(){ return Gb; }; }') === '');
cek('K8 nilai field statis berupa fungsi/arrow hanya didefinisikan: tidak dihitung', L('class A { static f = () => Gb; static g = function(){ return Gb; }; }') === '');
cek('K9 var lokal di dalam blok statis menutupi nama global akhir: tidak ada alarm palsu', L('class A { static { var Gb = 1; Gb.toString(); } }') === '' && L('class A { static { let Gb = 1; Gb; } }') === '');
cek('K10 kunci terhitung dari nama lokal/berkas lebih awal: tidak ada alarm palsu', langgar('var Gb = 1;', 'var k = "m"; class A { [k]() {} static x = k; static { k; } }') === '' && L('var k = "m"; class A { [k]() {} static x = k; static { k; } }') === '');
cek('K11 kelas menyebut dirinya di initializer statis (static x = A) bukan pelanggaran', L('class A { static x = A; }') === '');
cek('K12 ekspresi kelas dalam initializer var: static field berjalan, field instance tidak', L('var A = class { static x = Gb; };') === 'Gb' && L('var A = class { x = Gb; };') === '' && L('var A = class { static { Gb; } };') === 'Gb' && L('var A = class { [Gb]() {} };') === 'Gb');
cek('K13 kelas di dalam fungsi: baru berjalan bila fungsinya dipanggil saat muat', L('function f(){ class A { static x = Gb; } } ') === '' && L('function f(){ class A { static x = Gb; } } f();') === 'Gb' && L('function f(){ return class { static { Gb; } }; } var C = f();') === 'Gb');
cek('K14 heritage tetap diperiksa (extends Gb, extends mixin(Gb)); extends lokal sah', L('class A extends Gb {}') === 'Gb' && L('function mixin(x){ return x; } class A extends mixin(Gb) {}') === 'Gb' && L('class B {} class A extends B {}') === '');
cek('K15 blok statis tidak membocorkan var-nya sebagai deklarasi tingkat atas dan tidak menimbulkan acuan tak terselesaikan', (() => { const r = A.analisis('class A { static { var q = 1; q++; } }'); return !r.nama.has('q') && !r.takTerselesaikan.has('q'); })());
cek('K16 daftar snapshot: kelas dengan blok statis atau pemanggilan statis dicantumkan; kelas yang hanya berisi metode/field instance tidak', A.analisis('class A { static { init(); } }').pernyataan.length === 1 && A.analisis('class A { static x = f(); }').pernyataan.length === 1 && A.analisis('class A { [k()]() {} }').pernyataan.length === 1 && A.analisis('class B { m() { f(); } x = f(); y = new Z(); }').pernyataan.length === 0);
cek('K17 kelas bersarang di dalam metode kelas tidak dihitung berjalan saat muat', L('class A { m() { class B { static x = Gb; } } }') === '');
selesai();
