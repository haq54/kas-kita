var V='kaskita-v96',SHELL=['./','index.html','themes.css?v=80','manifest.json','icon_192x192.png','iuran.js?v=105','kode.js?v=105','app.js?v=105','pemilih.js?v=105','(batch 2) gambar 1.png','(batch 1) gambar 6.png','(batch 2) gambar 7.png','(batch 2) gambar 2.png','(batch 1) gambar 5.png','(batch 1) gambar 7.png','(batch 1) gambar 3.png','(batch 1) gambar 9.png','(batch 2) gambar 5.png','(batch 2) gambar 6.png','(batch 2) gambar 8.png','(batch 1) gambar 2.png'],AWALAN='kaskita-',LENGKAP='__lengkap';
/* STRATEGI PEMBARUAN (pemasangan atomik, cache per versi, tanpa pembaruan paksa)
   1. Pemasangan ATOMIK: semua berkas SHELL diunduh ke cache V yang baru. Bila SATU saja gagal, pemasangan dibatalkan dan cache V yang setengah jadi dihapus;
      service worker lama dan cache lamanya tidak disentuh sama sekali. Cache V dianggap lengkap hanya bila penanda LENGKAP tertulis paling akhir.
   2. Cache-first PER VERSI: halaman hanya menerima berkas situs dari cache V milik service worker yang melayaninya, jadi index.html, app.js, dst. selalu
      berasal dari rilis yang sama (tidak ada campuran versi). Berkas .js/.css/halaman yang tidak ada di cache tidak pernah disimpan dari jaringan.
   3. TIDAK ada skipWaiting otomatis: versi baru menunggu sampai semua tab versi lama ditutup (lalu aktif sendiri), atau sampai pengguna menekan
      banner "Versi baru siap" (halaman mengirim {t:'aktifkan'}). Pembaruan tidak pernah dipaksa di tengah sesi.
   4. Saat aktif, hanya cache berawalan 'kaskita-' selain V yang dihapus (cache aplikasi lain pada origin yang sama tidak disentuh).
   Aturan rilis: nama cache V, nomor ?v= di index.html dan SHELL ini dinaikkan bersama setiap kali isi berkas SHELL berubah (dijaga tes 18). */
function pasang(){
 return caches.open(V).then(function(c){return c.match(LENGKAP)}).then(function(ada){
  if(ada)return; /* cache V ini sudah lengkap */
  return caches.delete(V).then(function(){return caches.open(V)}).then(function(c){
   return Promise.all(SHELL.map(function(u){
    return fetch(new Request(u,{cache:'reload'})).then(function(r){if(!r.ok)throw new Error(u+' '+r.status);return c.put(u,r)});
   })).then(function(){return c.put(LENGKAP,new Response('1'))});
  }).catch(function(err){return caches.delete(V).then(function(){throw err})});
 });
}
self.addEventListener('install',function(e){e.waitUntil(pasang())});
self.addEventListener('activate',function(e){e.waitUntil(caches.keys().then(function(k){return Promise.all(k.filter(function(n){return n.indexOf(AWALAN)===0&&n!==V}).map(function(n){return caches.delete(n)}))}).then(function(){return self.clients.claim()}))});
self.addEventListener('message',function(e){if(e.data&&e.data.t==='aktifkan')self.skipWaiting()});
/* Berkas situs sendiri: dari cache V. Tidak ada di cache: jaringan; hanya aset bukan-kode yang disimpan, dan tanpa jaringan halaman jatuh ke index.html. */
function lokal(r){
 var navi=r.mode==='navigate',kode=navi||/\.(js|css)$/.test(new URL(r.url).pathname);
 return caches.open(V).then(function(c){
  return c.match(r,{ignoreSearch:navi}).then(function(m){
   if(m)return m;
   return fetch(r).then(function(res){if(res&&res.ok&&!kode)c.put(r,res.clone());return res}).catch(function(){return navi?c.match('index.html'):Response.error()});
  });
 });
}
/* SDK Firebase (versi dipatok di URL) dan berkas font tidak berubah: cache dulu. Hanya respons sukses yang disimpan. */
function cf(r){
 return caches.open(V).then(function(c){
  return c.match(r).then(function(m){
   if(m)return m;
   return fetch(r).then(function(res){if(res&&(res.ok||res.type==='opaque'))c.put(r,res.clone());return res});
  });
 });
}
self.addEventListener('fetch',function(e){
 var r=e.request,u=new URL(r.url);
 if(r.method!=='GET')return;
 if(u.origin===location.origin){e.respondWith(lokal(r));return}
 if(u.hostname==='www.gstatic.com'||u.hostname==='fonts.gstatic.com'){e.respondWith(cf(r));return}
 if(u.hostname==='fonts.googleapis.com'){ /* CSS font berubah menurut browser: segarkan di latar belakang */
  e.respondWith(caches.open(V).then(function(c){return c.match(r).then(function(m){var net=fetch(r).then(function(res){if(res&&(res.ok||res.type==='opaque'))c.put(r,res.clone());return res});if(m)return m;return net})}));return}
 /* Firestore & Auth dibiarkan langsung ke jaringan */
});
