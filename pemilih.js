/* =========================================================
 * pemilih.js · Pemilih <select> (sebelumnya BAGIAN 18 di app.js, dipindah pada Tahap B)
 * Pengganti daftar pilihan bawaan HP: lembar bawah bertema.
 * Tidak berbagi state dengan app.js; hanya menyentuh DOM. Kodenya dipindah apa adanya (tanpa 'use strict', seperti sebelumnya).
 * Membungkus setter HTMLSelectElement.value/selectedIndex (prototype) agar label tombol ikut sinkron saat nilai diubah lewat kode.
 * Dimuat dengan <script defer> SESUDAH app.js (urutan sama seperti ketika masih satu berkas). Pada saat dimuat ia langsung memasang
 * diri pada semua <select> yang sudah ada dan memantau yang muncul kemudian, jadi tidak peduli kapan app.js merender layar.
 * Nomor ?v= di index.html, SHELL di sw.js, dan nama cache V dinaikkan bersama app.js.
 * ========================================================= */
(function () {
  var sheet = null, aktifSel = null, tombolAsal = null;
  function teks(o) { return o ? (o.getAttribute('data-lbl') || o.text) : ''; }
  function sinkron(sel) {
    var b = sel._btn; if (!b) return;
    var o = sel.options[sel.selectedIndex], t = teks(o);
    b.firstChild.textContent = t || '';
    b.classList.toggle('kosong', !sel.value);
  }
  function pasang(sel) {
    if (sel.getAttribute('data-e')) return;
    sel.setAttribute('data-e', '1'); sel.tabIndex = -1;
    var w = document.createElement('div'); w.className = 'selw';
    sel.parentNode.insertBefore(w, sel); w.appendChild(sel);
    var b = document.createElement('button'); b.type = 'button'; b.className = 'selbtn';
    b.innerHTML = '<span></span><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>';
    b.addEventListener('click', function () { buka(sel, b); });
    w.appendChild(b); sel._btn = b; sinkron(sel);
    new MutationObserver(function () { sinkron(sel); }).observe(sel, { childList: true });
  }
  function semua() { Array.prototype.forEach.call(document.querySelectorAll('select:not([data-e])'), pasang); }

  function bangun() {
    sheet = document.createElement('div'); sheet.id = 'sht'; sheet.hidden = true;
    sheet.innerHTML = '<div class="shp" role="dialog" aria-modal="true"><div class="shh"><b></b><button type="button" class="lnk" data-x>Tutup</button></div><input class="shq" type="search" placeholder="Cari…" autocomplete="off"><div class="shl" role="listbox"></div></div>';
    sheet.addEventListener('click', function (e) { if (e.target === sheet || e.target.hasAttribute('data-x')) tutup(); });
    sheet.querySelector('.shq').addEventListener('input', function () { isi(this.value); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !sheet.hidden) tutup(); });
    document.body.appendChild(sheet);
  }
  function isi(q) {
    var l = sheet.querySelector('.shl'); l.innerHTML = '';
    q = (q || '').toLowerCase();
    var n = 0;
    Array.prototype.forEach.call(aktifSel.options, function (o) {
      if (o.value === '' && aktifSel.required) return;   // placeholder tidak ditampilkan sebagai pilihan
      /* anggota: cari di nama dan kodenya saja (label di keterangan tidak ikut dicocokkan); daftar lain: nama dan keterangan */
      var anggota = /^(pm|qm)$/.test(aktifSel.id);
      var t = (o.getAttribute('data-lbl') || o.text) + ' ' + (o.getAttribute(anggota ? 'data-kode' : 'data-sub') || '');
      if (q && t.toLowerCase().indexOf(q) < 0) return;
      n++;
      var b = document.createElement('button'); b.type = 'button'; b.className = 'sho';
      b.setAttribute('role', 'option'); b.setAttribute('aria-selected', String(o.value === aktifSel.value));
      var kiri = document.createElement('span'), nm = document.createElement('span');
      nm.textContent = o.getAttribute('data-lbl') || o.text; kiri.appendChild(nm);
      var sub = o.getAttribute('data-sub');
      if (sub) { var s = document.createElement('small'); s.textContent = sub; kiri.appendChild(s); }
      b.appendChild(kiri);
      var tag = o.getAttribute('data-tag');
      if (tag) { var g = document.createElement('span'); g.className = 'st' + (/^lunas/i.test(tag) ? ' ok' : ''); g.textContent = tag; b.appendChild(g); }
      b.addEventListener('click', function () {
        aktifSel.value = o.value;
        aktifSel.dispatchEvent(new Event('input', { bubbles: true }));
        aktifSel.dispatchEvent(new Event('change', { bubbles: true }));
        sinkron(aktifSel); tutup();
      });
      l.appendChild(b);
    });
    if (!n) { var k = document.createElement('p'); k.className = 'sm'; k.style.padding = '12px'; k.textContent = 'Tidak ada yang cocok.'; l.appendChild(k); }
  }
  function buka(sel, btn) {
    if (!sheet) bangun();
    aktifSel = sel; tombolAsal = btn;
    var judul = sel.getAttribute('aria-label') || sel.getAttribute('data-judul') || (sel.options[0] && sel.options[0].value === '' ? sel.options[0].text : 'Pilih');
    sheet.querySelector('b').textContent = judul;
    var q = sheet.querySelector('.shq'); q.value = ''; q.hidden = sel.options.length < 9;
    var berkode = Array.prototype.filter.call(sel.options, function (o) { return o.getAttribute('data-cari'); })[0];
    q.placeholder = berkode ? berkode.getAttribute('data-cari') : 'Cari\u2026';
    /* Bila ada kolom cari, tinggi lembar dikunci: kolom cari tetap di tempatnya (di atas keyboard) walau hasil tinggal satu */
    sheet.querySelector('.shp').style.height = q.hidden ? '' : '78vh';
    isi('');
    sheet.hidden = false; document.documentElement.style.overflow = 'hidden';
    var cur = sheet.querySelector('[aria-selected="true"]'); if (cur && cur.scrollIntoView) cur.scrollIntoView({ block: 'center' });
  }
  function tutup() {
    sheet.hidden = true; document.documentElement.style.overflow = '';
    if (tombolAsal) tombolAsal.focus();
  }
  new MutationObserver(semua).observe(document.body, { childList: true, subtree: true });
  /* Perubahan lewat kode (select.value = ..., selectedIndex = ...) tidak memicu event; setter dibungkus agar label tombol ikut sinkron tanpa polling. */
  ['value', 'selectedIndex'].forEach(function (nm) {
    var d = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, nm); if (!d || !d.set) return;
    Object.defineProperty(HTMLSelectElement.prototype, nm, { configurable: true, enumerable: d.enumerable, get: d.get, set: function (v) { d.set.call(this, v); if (this._btn) sinkron(this); } });
  });
  semua();
})();
