/* Firebase tiruan (dalam memori) untuk uji frontend. BUKAN pengganti emulator: tidak menegakkan Firestore Rules (kecuali opsi rl, lihat bawah).
 *
 * Model tulis (dipakai uji idempotensi; perilaku bawaan tidak berubah: commit langsung terterapkan dan selesai):
 *   store = tampilan LOKAL (yang dibaca aplikasi, termasuk tulisan tertunda), srv = keadaan SERVER, queue = batch yang belum diack.
 *   Opsi (sessionStorage __opt, ubah lewat window.__opt({...})):
 *     net:true/false  online atau offline; offline: batch menunggu di antrean dan snapshot bertanda fromCache.
 *     ackLost:true    batch DITERAPKAN ke server tetapi ack tidak pernah tiba (promise menggantung, dokumen tetap hasPendingWrites) sampai window.__ack().
 *     tolak:true      commit berikutnya ditolak (permission-denied) tanpa diterapkan.
 *     tolakSetelah:true  batch DITERAPKAN ke server tetapi pemanggil menerima galat (kegagalan ambigu: diterapkan lalu ditolak).
 *     rl:true         meniru satu aturan Rules: log dan audit hanya boleh DIBUAT; set pada ID yang sudah ada di server menolak SELURUH batch (atomik).
 *     lambatLog:ms    pembacaan dokumen log dari SERVER ditunda ms milidetik; gagalLog:true membuat pembacaan itu gagal (unavailable).
 *     lambatLogSeq:[ms,...]  penundaan per pembacaan log dari server, berurutan (jawaban dibekukan saat permintaan dikirim); window.__getLog = jumlah pembacaan.
 *     tolakPelaku:true  tulisan logPelaku ditolak; rulesLama:true server belum mengenal logPelaku/field srv.
 *     tahanBatch:true   server lambat: batch utama belum diterima (tidak diterapkan, promise menggantung) sampai opsi dimatikan lalu window.__net(true).
 *                       Tulisan tunggal (set) tetap langsung diterima, jadi atribusi yang dikirim terlalu dini akan terlihat ditolak.
 *   logPelaku: syarat utama Rules ditiru (lihat atribusiDitolakServer); setiap percobaan dicatat di window.__kirimAtr. Ini tiruan, bukti Rules ada di rules-test.
 *     shared:true     server dibagi antartab lewat localStorage (uji multi-tab pada satu konteks peramban).
 *   Antrean dan server bertahan setelah muat ulang (meniru Persistence): batch tertunda dikirim ulang dengan ID yang sama saat online.
 *   Pembantu uji: window.__net(on), __opt(o), __ack(), __srvGet(), __antrianTulis(). */
(function () {
  var store = {}, srv = null, queue = [], waiters = {}, watchers = [], authCbs = [], seq = 0;
  var opt = { net: true, ackLost: false, tolak: false, tolakSetelah: false, rl: false, shared: false };
  function jget(s, k) { try { return JSON.parse(s.getItem(k) || 'null'); } catch (e) { return null; } }
  function clone(d) { return JSON.parse(JSON.stringify(d)); }
  function isi(d) { var c = clone(d); Object.keys(c).forEach(function (k) { if (c[k] && c[k].__jam) c[k] = Date.now(); }); return c; }   // tiruan serverTimestamp
  /* opt.rulesLama: server belum mengenal atribusi (koleksi logPelaku dan field srv ditolak) */
  function ditolakAturan(path, d) { return (opt.tolakPelaku && path.indexOf('logPelaku/') >= 0) || (opt.rulesLama && (path.indexOf('logPelaku/') >= 0 || (d && d.srv !== undefined))); }
  /** Tiruan syarat create logPelaku di Rules: log sudah di server, uid sama, ada srv, belum 5 menit, peran dan nama cocok keadaan SAAT INI, hanya-buat. */
  function atribusiDitolakServer(path, d) {
    var akar = path.replace(/logPelaku\/[^\/]+$/, ''), log = srv[path.replace('logPelaku/', 'log/')], roles = srv[akar + 'akses/roles'];
    if (srv[path] !== undefined || !log || log.uid !== d.uid || !log.srv || Date.now() - log.srv >= 300000) return true;
    if (!user || user.uid !== d.uid || !roles || roles[d.uid] !== d.peran) return true;
    if (d.mid === undefined && d.nama === undefined) return false;
    var a = srv[akar + 'akun/' + d.uid], m = srv[akar + 'members/' + d.mid];
    return !a || a.mid !== d.mid || !m || m.nama !== d.nama;
  }
  function denied() { return Object.assign(new Error('permission-denied'), { code: 'permission-denied' }); }
  store = jget(sessionStorage, '__st') || {};
  queue = jget(sessionStorage, '__q') || [];
  Object.assign(opt, jget(sessionStorage, '__opt') || {});
  srv = opt.shared ? jget(localStorage, '__srv_sh') : jget(sessionStorage, '__srv');
  if (!srv) srv = clone(store);
  queue.forEach(function (b) { b.macet = false; });   // setelah muat ulang semuanya dikirim ulang (replay Persistence)
  window.__subs = []; window.__store = store; window.__pendengar = function (akhir) { return watchers.filter(function (w) { return w.path.slice(-akhir.length) === akhir; }).length; }; window.__antrian = 0;
  function later(fn) { window.__antrian++; setTimeout(function () { try { fn(); } finally { window.__antrian--; } }, 0); }
  function saveS() {
    try {
      sessionStorage.setItem('__st', JSON.stringify(store));
      sessionStorage.setItem('__q', JSON.stringify(queue.map(function (b) { return { id: b.id, ops: b.ops, macet: b.macet }; })));
      sessionStorage.setItem('__opt', JSON.stringify(opt));
      if (opt.shared) localStorage.setItem('__srv_sh', JSON.stringify(srv)); else sessionStorage.setItem('__srv', JSON.stringify(srv));
    } catch (e) {}
  }
  function pend(p) { return queue.some(function (b) { return b.ops.some(function (o) { return o[1] === p; }); }); }
  function meta(p) { return { fromCache: !opt.net, hasPendingWrites: p ? pend(p) : queue.length > 0 }; }
  function sDoc(p) { var d = store[p]; return { exists: d !== undefined, data: function () { return d; }, id: p.split('/').pop(), metadata: meta(p) }; }
  function sDocSrv(p) {
    if (opt.shared) { var s = jget(localStorage, '__srv_sh'); if (s) srv = s; }
    var d = srv[p];
    return { exists: d !== undefined, data: function () { return d; }, id: p.split('/').pop(), metadata: { fromCache: false, hasPendingWrites: false } };
  }
  function keys(p) { var pre = p + '/'; return Object.keys(store).filter(function (k) { return k.indexOf(pre) === 0 && k.slice(pre.length).indexOf('/') < 0; }); }
  function colPend(p) { return queue.some(function (b) { return b.ops.some(function (o) { return o[1].indexOf(p + '/') === 0 && o[1].slice(p.length + 1).indexOf('/') < 0; }); }); }
  function sCol(p) { var ks = keys(p); return { docs: ks.map(function (k) { return { id: k.split('/').pop(), data: function () { return store[k]; }, ref: { path: k }, metadata: { hasPendingWrites: pend(k) } }; }), empty: !ks.length, size: ks.length, metadata: { fromCache: !opt.net, hasPendingWrites: colPend(p) }, docChanges: function () { return ks.length ? [1] : []; } }; }
  function notify() { watchers.slice().forEach(function (w) { w.cb(w.kind === 'doc' ? sDoc(w.path) : sCol(w.path)); }); }
  window.__notify = notify;
  function terapkan(map, o, ketat) {
    if (o[0] === 's') map[o[1]] = isi(o[2]);
    else if (o[0] === 'u') { if (!map[o[1]]) { if (ketat) throw new Error('update pada dokumen yang tidak ada'); return; } map[o[1]] = Object.assign({}, map[o[1]], clone(o[2])); }
    else delete map[o[1]];
  }
  /** Satu-satunya aturan Rules yang ditiru (opsi rl): log dan audit hanya-buat. false = seluruh batch ditolak. */
  function kePeladen(b) {
    if (opt.shared) { var s = jget(localStorage, '__srv_sh'); if (s) srv = s; }
    if (opt.rl) {
      for (var i = 0; i < b.ops.length; i++) {
        var o = b.ops[i];
        if (o[0] === 's' && /(^|\/)(log|audit)\/[^\/]+$/.test(o[1]) && srv[o[1]] !== undefined) return false;
      }
    }
    b.ops.forEach(function (o) { terapkan(srv, o, false); });
    return true;
  }
  function keluarAntrean(b) { var i = queue.indexOf(b); if (i > -1) queue.splice(i, 1); }
  function selesai(b) { keluarAntrean(b); var w = waiters[b.id]; if (w) { delete waiters[b.id]; w.res(); } }
  function gagalkan(b) {
    keluarAntrean(b);
    b.ops.forEach(function (o) { if (srv[o[1]] !== undefined) store[o[1]] = clone(srv[o[1]]); else delete store[o[1]]; });
    var w = waiters[b.id]; if (w) { delete waiters[b.id]; w.rej(Object.assign(new Error('permission-denied'), { code: 'permission-denied' })); }
  }
  function flush() {
    if (!opt.net) return;
    queue.slice().forEach(function (b) {
      if (b.macet || (opt.tahanBatch && !b.tunggal)) return;
      var ok = kePeladen(b);
      if (!ok) { gagalkan(b); return; }
      if (opt.ackLost && waiters[b.id]) { b.macet = true; return; }   // diterapkan di server, ack hilang
      if (opt.tolakSetelah && waiters[b.id]) {   // diterapkan di server, tetapi pemanggil menerima galat (mis. batas waktu pembungkus)
        keluarAntrean(b); var w = waiters[b.id]; delete waiters[b.id]; w.rej(Object.assign(new Error('deadline-exceeded'), { code: 'deadline-exceeded' })); return;
      }
      selesai(b);
    });
    saveS();
  }
  window.__net = function (on) { opt.net = !!on; if (opt.net) flush(); saveS(); later(notify); };
  window.__opt = function (o) { Object.assign(opt, o || {}); saveS(); };
  window.__ack = function () {
    queue.slice().forEach(function (b) { if (b.macet) selesai(b); });
    saveS(); later(notify);
  };
  window.__srvGet = function () { if (opt.shared) { var s = jget(localStorage, '__srv_sh'); if (s) srv = s; } return clone(srv); };
  window.__srvPut = function (p, d) { srv[p] = clone(d); store[p] = clone(d); saveS(); later(notify); };   // pembantu uji: pihak lain menulis ke server
  window.__antrianTulis = function () { return queue.length; };
  if (opt.shared) {
    window.addEventListener('storage', function (ev) {
      if (ev.key !== '__srv_sh') return;
      var s = jget(localStorage, '__srv_sh'); if (!s) return;
      srv = s;
      var tunda = {}; queue.forEach(function (b) { b.ops.forEach(function (o) { tunda[o[1]] = 1; }); });
      Object.keys(srv).forEach(function (k) { if (!tunda[k]) store[k] = clone(srv[k]); });
      Object.keys(store).forEach(function (k) { if (srv[k] === undefined && !tunda[k]) delete store[k]; });
      saveS(); later(notify);
    });
  }
  function Doc(p) {
    return {
      path: p, id: p.split('/').pop(),
      collection: function (c) { return Col(p + '/' + c); },
      get: function (o) {
        if (o && o.source === 'server') {
          if (!opt.net) return Promise.reject(Object.assign(new Error('unavailable'), { code: 'unavailable' }));
          if (/(^|\/)log\//.test(p)) {   // pembacaan log dari server: bisa diperlambat (lambatLog, ms) atau digagalkan (gagalLog)
            if (opt.gagalLog) return Promise.reject(Object.assign(new Error('unavailable'), { code: 'unavailable' }));
            window.__getLog = (window.__getLog || 0) + 1;
            var ms = (opt.lambatLogSeq && opt.lambatLogSeq.length) ? opt.lambatLogSeq.shift() : opt.lambatLog;   // lambatLogSeq: penundaan per pembacaan, berurutan
            if (ms) { var snap = sDocSrv(p); window.__antrian++; return new Promise(function (res) { setTimeout(function () { window.__antrian--; res(snap); }, ms); }); }   // jawaban = keadaan SAAT permintaan dikirim
          }
          return Promise.resolve(sDocSrv(p));
        }
        return Promise.resolve(sDoc(p));
      },
      // Offline: seperti SDK asli, tulisan tunggal diterapkan lokal, menunggu di antrean, dan baru selesai setelah server menerimanya.
      set: function (d) { var atr = /logPelaku\//.test(p); if (atr) (window.__kirimAtr = window.__kirimAtr || []).push(clone(d)); if (ditolakAturan(p, d) || (atr && atribusiDitolakServer(p, d))) return Promise.reject(denied()); if (!opt.net) { var b = fs.batch(); b.tunggal = true; b.set({ path: p }, d); return b.commit(); } store[p] = isi(d); srv[p] = isi(d); saveS(); later(notify); return Promise.resolve(); },
      delete: function () { if (!opt.net) { var b = fs.batch(); b.delete({ path: p }); return b.commit(); } delete store[p]; delete srv[p]; saveS(); later(notify); return Promise.resolve(); },
      onSnapshot: function (a, b) {
        var cb = typeof a === 'function' ? a : b; window.__subs.push(p);
        var w = { path: p, kind: 'doc', cb: cb }; watchers.push(w);
        later(function () { cb(sDoc(p)); });
        return function () { var i = watchers.indexOf(w); if (i > -1) watchers.splice(i, 1); };
      }
    };
  }
  function Col(p) {
    var self = {
      path: p,
      doc: function (id) { return Doc(p + '/' + (id || ('auto' + Math.random().toString(36).slice(2, 12)))); },
      get: function () { return Promise.resolve(sCol(p)); },
      orderBy: function (f, arah) { self.urut = [f, arah]; return self; }, limit: function (n) { self.lim = n; return self; }, where: function (f, o, v) { if (f === '__id__') return Saring(p, v); try { var w = JSON.parse(sessionStorage.getItem('__w') || '[]'); w.push(p + '|' + f + o + v); sessionStorage.setItem('__w', JSON.stringify(w)); } catch (e) {} return self; },
      onSnapshot: function (a, b, c) {
        var cb = typeof a === 'function' ? a : b; window.__subs.push(p);
        if (opt.rulesLama && /logPelaku$/.test(p)) { (window.__atr = window.__atr || []).push(self.lim); var gagal = typeof a === 'function' ? b : c; later(function () { gagal(denied()); }); return function () {}; }
        if (/logPelaku$/.test(p)) (window.__atr = window.__atr || []).push(self.lim);
        var kirim = /\/log$/.test(p) && self.urut && self.lim ? function (s) { cb(potong(s, self.urut, self.lim)); } : cb;   // riwayat: urutan dan batas seperti server
        var w = { path: p, kind: 'col', cb: kirim }; watchers.push(w);
        later(function () { kirim(sCol(p)); });
        return function () { var i = watchers.indexOf(w); if (i > -1) watchers.splice(i, 1); };
      }
    };
    return self;
  }
  function potong(s, urut, n) {
    var f = urut[0], k = urut[1] === 'desc' ? -1 : 1;
    var docs = s.docs.slice().sort(function (a, b) { var x = a.data()[f], y = b.data()[f]; return x < y ? -k : x > y ? k : 0; }).slice(0, n);
    return Object.assign({}, s, { docs: docs, empty: !docs.length, size: docs.length });
  }
  /** Kueri berdasarkan ID dokumen ('in', maksimal 30 seperti Firestore). window.__atr mencatat daftar ID yang diminta untuk logPelaku. */
  function Saring(p, ids) {
    if (ids.length > 30) throw new Error("kueri 'in' maksimal 30 nilai");
    return {
      onSnapshot: function (a, b, c) {
        var cb = typeof a === 'function' ? a : b; window.__subs.push(p);
        if (/logPelaku$/.test(p)) (window.__atr = window.__atr || []).push(ids.slice());
        var saring = function (s) { var docs = s.docs.filter(function (d) { return ids.indexOf(d.id) >= 0; }); return Object.assign({}, s, { docs: docs, empty: !docs.length, size: docs.length }); };
        var w = { path: p, kind: 'col', cb: function (s) { cb(saring(s)); } }; watchers.push(w);
        later(function () { if (watchers.indexOf(w) >= 0) w.cb(sCol(p)); });   // sudah dilepas = tidak dipanggil, seperti SDK
        return function () { var i = watchers.indexOf(w); if (i > -1) watchers.splice(i, 1); };
      }
    };
  }
  var fs = {
    enablePersistence: function () { return Promise.resolve(); },
    collection: function (c) { return Col(c); }, doc: function (p) { return Doc(p); },
    batch: function () {
      var ops = [];
      return {
        set: function (r, d) { ops.push(['s', r.path, d]); }, update: function (r, d) { ops.push(['u', r.path, d]); }, delete: function (r) { ops.push(['d', r.path]); },
        commit: function () {
          if (!this.tunggal) try { var bb = JSON.parse(sessionStorage.getItem('__b') || '[]'); bb.push(ops.map(function (o) { return o[0] + ' ' + o[1]; })); sessionStorage.setItem('__b', JSON.stringify(bb)); } catch (e) {}
          if (opt.tolak || ops.some(function (o) { return ditolakAturan(o[1], o[2]); }) || (opt.tolakPath && ops.some(function (o) { return o[1].indexOf(opt.tolakPath) >= 0; }))) return Promise.reject(Object.assign(new Error('permission-denied'), { code: 'permission-denied' }));
          var b = { id: 'b' + (++seq) + '-' + Date.now(), ops: ops.slice(), macet: false };
          ops.forEach(function (o) { terapkan(store, o, true); });
          queue.push(b);
          var p = new Promise(function (res, rej) { waiters[b.id] = { res: res, rej: rej }; });
          flush();
          saveS(); later(notify);
          return p;
        }
      };
    }
  };
  var user = null;
  try { var su = sessionStorage.getItem('__uid'); if (su) user = { uid: su, email: su + '@mail.test', displayName: 'Budi Santoso', emailVerified: true }; } catch (e) {}
  var authObj = {
    get currentUser() { return user; },
    onAuthStateChanged: function (cb) { authCbs.push(cb); later(function () { cb(user); }); },
    signInWithPopup: function () { window.__login(window.__nextUid || 'uNew'); return Promise.resolve(); },
    signOut: function () { user = null; try { sessionStorage.removeItem('__uid'); } catch (e) {} authCbs.forEach(function (cb) { cb(null); }); return Promise.resolve(); }
  };
  window.__login = function (uid) {
    user = { uid: uid, email: uid + '@mail.test', displayName: 'Budi Santoso', emailVerified: true };
    try { sessionStorage.setItem('__uid', uid); } catch (e) {}
    authCbs.forEach(function (cb) { cb(user); });
  };
  window.firebase = {
    initializeApp: function () {}, firestore: Object.assign(function () { return fs; }, { FieldValue: { serverTimestamp: function () { return { __jam: 1 }; } }, FieldPath: { documentId: function () { return '__id__'; } } }),
    auth: Object.assign(function () { return authObj; }, { GoogleAuthProvider: function () { this.setCustomParameters = function () {}; } })
  };
  if (queue.length) { flush(); later(notify); }   // replay antrean tersimpan (hanya bila online)
})();
