/* Firebase tiruan (dalam memori) untuk uji frontend. BUKAN pengganti emulator: tidak menegakkan Firestore Rules. */
(function () {
  var store = {}, watchers = [], authCbs = [];
  try { store = JSON.parse(sessionStorage.getItem('__st') || '{}'); } catch (e) {}
  window.__subs = []; window.__store = store; window.__antrian = 0;
  function later(fn) { window.__antrian++; setTimeout(function () { try { fn(); } finally { window.__antrian--; } }, 0); }
  function saveS() { try { sessionStorage.setItem('__st', JSON.stringify(store)); } catch (e) {} }
  function clone(d) { return JSON.parse(JSON.stringify(d)); }
  function sDoc(p) { var d = store[p]; return { exists: d !== undefined, data: function () { return d; }, id: p.split('/').pop(), metadata: { fromCache: false } }; }
  function keys(p) { var pre = p + '/'; return Object.keys(store).filter(function (k) { return k.indexOf(pre) === 0 && k.slice(pre.length).indexOf('/') < 0; }); }
  function sCol(p) { var ks = keys(p); return { docs: ks.map(function (k) { return { id: k.split('/').pop(), data: function () { return store[k]; }, ref: { path: k } }; }), empty: !ks.length, size: ks.length, metadata: { fromCache: false }, docChanges: function () { return ks.length ? [1] : []; } }; }
  function notify() { watchers.slice().forEach(function (w) { w.cb(w.kind === 'doc' ? sDoc(w.path) : sCol(w.path)); }); }
  window.__notify = notify;
  function Doc(p) {
    return {
      path: p, id: p.split('/').pop(),
      collection: function (c) { return Col(p + '/' + c); },
      get: function () { return Promise.resolve(sDoc(p)); },
      set: function (d) { store[p] = clone(d); saveS(); later(notify); return Promise.resolve(); },
      delete: function () { delete store[p]; saveS(); later(notify); return Promise.resolve(); },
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
      orderBy: function () { return self; }, limit: function () { return self; }, where: function (f, o, v) { try { var w = JSON.parse(sessionStorage.getItem('__w') || '[]'); w.push(p + '|' + f + o + v); sessionStorage.setItem('__w', JSON.stringify(w)); } catch (e) {} return self; },
      onSnapshot: function (a, b) {
        var cb = typeof a === 'function' ? a : b; window.__subs.push(p);
        var w = { path: p, kind: 'col', cb: cb }; watchers.push(w);
        later(function () { cb(sCol(p)); });
        return function () { var i = watchers.indexOf(w); if (i > -1) watchers.splice(i, 1); };
      }
    };
    return self;
  }
  var fs = {
    enablePersistence: function () { return Promise.resolve(); },
    collection: function (c) { return Col(c); }, doc: function (p) { return Doc(p); },
    batch: function () {
      var ops = [];
      return {
        set: function (r, d) { ops.push(['s', r.path, d]); }, update: function (r, d) { ops.push(['u', r.path, d]); }, delete: function (r) { ops.push(['d', r.path]); },
        commit: function () { try { var bb = JSON.parse(sessionStorage.getItem('__b') || '[]'); bb.push(ops.map(function (o) { return o[0] + ' ' + o[1]; })); sessionStorage.setItem('__b', JSON.stringify(bb)); } catch (e) {}
          ops.forEach(function (o) { if (o[0] === 's') store[o[1]] = clone(o[2]); else if (o[0] === 'u') { if (!store[o[1]]) throw new Error('update pada dokumen yang tidak ada'); store[o[1]] = Object.assign({}, store[o[1]], clone(o[2])); } else delete store[o[1]]; });
          saveS(); later(notify); return Promise.resolve(); }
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
    initializeApp: function () {}, firestore: function () { return fs; },
    auth: Object.assign(function () { return authObj; }, { GoogleAuthProvider: function () { this.setCustomParameters = function () {}; } })
  };
})();
