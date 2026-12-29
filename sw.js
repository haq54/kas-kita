var V='kaskita-v141',SHELL=['./','index.html','themes.css?v=82','manifest.json','icon_192x192.png','iuran.js?v=150','kode.js?v=150','login.js?v=150','laporan.js?v=150','catat.js?v=150','cadangan.js?v=150','app.js?v=150','pemilih.js?v=150','(batch 2) gambar 1.png','(batch 1) gambar 6.png','(batch 2) gambar 7.png','(batch 2) gambar 2.png','(batch 1) gambar 5.png','(batch 1) gambar 7.png','(batch 1) gambar 3.png','(batch 1) gambar 9.png','(batch 2) gambar 5.png','(batch 2) gambar 6.png','(batch 2) gambar 8.png','(batch 1) gambar 2.png'],AWALAN='kaskita-',LENGKAP='__lengkap';
/* STRATEGI PEMBARUAN (pemasangan atomik, cache per versi, tanpa pembaruan paksa)
   1. Pemasangan ATOMIK: semua berkas SHELL diunduh ke cache V yang baru. Bila SATU saja gagal, pemasangan dibatalkan dan cache V yang setengah jadi dihapus;
      service worker lama dan cache lamanya tidak disentuh sama sekali. Cache V dianggap lengkap hanya bila penanda LENGKAP tertulis paling akhir.
   2. Cache-first PER VERSI: halaman hanya menerima berkas situs dari cache V milik service worker yang melayaninya, jadi index.html, app.js, dst. selalu
      berasal dari rilis yang sama (tidak ada campuran versi). Berkas .js/.css/halaman yang tidak ada di cache tidak pernah disimpan dari jaringan.
   3. TIDAK ada skipWaiting otomatis: versi baru menunggu sampai semua tab versi lama ditutup (lalu aktif sendiri), atau sampai pengguna menekan
      banner "Versi baru siap" (halaman mengirim {t:'aktifkan'}). Pembaruan tidak pernah dipaksa di tengah sesi.
   4. Saat aktif, hanya cache berawalan 'kaskita-' selain V yang dihapus (cache aplikasi lain pada origin yang sama tidak disentuh).
   5. Cache V rusak (berkas .js/.css/halaman milik SHELL hilang walau penanda LENGKAP ada): TIDAK pernah diambil dari jaringan (itu bisa mencampur
      versi). Online: cache kaskita- dihapus, service worker mendaftar-batal, halaman dimuat ulang dari server sebagai satu rilis, lalu aplikasi memasang
      versi baru dengan bersih. Offline: tidak ada yang dihapus; halaman cache dipakai bila ada, selain itu pesan. Seluruhnya di sw.js (tidak bergantung app.js).
      Bila registrasi masih dipegang tab lain, worker lama tetap hidup dengan cache yang sudah kosong (tanpa penanda dan tanpa satu pun berkas kritis):
      berkas kritis lalu langsung dari jaringan (tidak disimpan, tidak ada yang bisa tercampur). Penanda hilang tetapi berkas kritis masih ada: tetap jalur pemulihan.
   Aturan rilis: nama cache V, nomor ?v= di index.html dan SHELL ini dinaikkan bersama setiap kali isi berkas SHELL berubah (dijaga tes 18). */
function pasang(){
 return caches.open(V).then(function(c){return c.match(LENGKAP)}).then(function(ada){
  if(ada)return; /* cache V ini sudah lengkap */
  return caches.delete(V).then(function(){return caches.open(V)}).then(function(c){
   /* allSettled: semua unduhan/penulisan SELESAI dulu, baru diputuskan; tidak ada penulisan yang masih berjalan saat cache gagal dihapus. */
   return Promise.allSettled(SHELL.map(function(u){
    return fetch(new Request(u,{cache:'reload'})).then(function(r){if(!r.ok)throw new Error(u+' '+r.status);return c.put(u,r)});
   })).then(function(h){
    var gagal=h.filter(function(x){return x.status==='rejected'});
    if(gagal.length)throw gagal[0].reason;
    return c.put(LENGKAP,new Response('1'));
   });
  }).catch(function(err){return caches.delete(V).then(function(){throw err})});
 });
}
self.addEventListener('install',function(e){e.waitUntil(pasang())});
self.addEventListener('activate',function(e){e.waitUntil(caches.keys().then(function(k){return Promise.all(k.filter(function(n){return n.indexOf(AWALAN)===0&&n!==V}).map(function(n){return caches.delete(n)}))}).then(function(){return self.clients.claim()}))});
self.addEventListener('message',function(e){if(e.data&&e.data.t==='aktifkan')self.skipWaiting()});
/* Berkas situs sendiri: dari cache V. Berkas KRITIS (halaman utama, .js/.css milik SHELL) yang tidak ada di cache V berarti cache rusak: tidak pernah diambil
   dari jaringan (mencegah campuran versi), melainkan dipulihkan (lihat perbaiki). Selain itu: jaringan; hanya aset bukan-kode yang disimpan (gambar yang hilang
   pulih sendiri), dan tanpa jaringan halaman jatuh ke index.html. */
var PULIH='pulih-kaskita',JEDA=60000,sedangPulih=null,diarahkan={};
function mutlak(u){return new URL(u,self.registration.scope).href}
function halamanUtama(u){var h=u.origin+u.pathname;return h===self.registration.scope||h===mutlak('index.html')}
function berkasKode(href){return /\.(js|css)$/.test(new URL(href).pathname)&&SHELL.some(function(x){return mutlak(x)===href})}
function kritis(r){return r.mode==='navigate'?halamanUtama(new URL(r.url)):berkasKode(r.url)}
/* Adakah satu pun berkas kritis tersimpan di cache c? (penanda hilang + masih ada = rusak sebagian; penanda hilang + tidak ada = sudah dikosongkan pemulihan) */
function adaKritis(c){return c.keys().then(function(k){return k.some(function(q){return halamanUtama(new URL(q.url))||berkasKode(q.url)})})}
function halaman(judul,isi,muatUlang){
 return new Response('<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Kaskita</title><body style="font:16px system-ui,sans-serif;padding:2rem;text-align:center"><h3>'+judul+'</h3><p>'+isi+'</p>'+(muatUlang?'<script>setTimeout(function(){location.replace(location.href)},300)</script>':''),{status:muatUlang?200:503,headers:{'Content-Type':'text/html; charset=utf-8'}});
}
/* Satu pemulihan sekaligus. Hasil: 'pulih' (cache dihapus, sw didaftar-batalkan), 'luring' (tidak ada jaringan: tidak ada yang diubah), 'tahan' (baru saja memulihkan: cegah putaran). */
function perbaiki(){
 if(sedangPulih)return sedangPulih;
 var p=caches.open(PULIH).then(function(m){
  return m.match('terakhir').then(function(t){return t?t.text():null}).then(function(t){
   if(t&&Date.now()-Number(t)<JEDA)return 'tahan';
   return fetch(new Request('index.html',{cache:'reload'})).then(function(r){
    if(!r.ok)return 'luring';
    return m.put('terakhir',new Response(String(Date.now()))).then(function(){return caches.keys()}).then(function(k){
     return Promise.all(k.filter(function(n){return n.indexOf(AWALAN)===0}).map(function(n){return caches.delete(n)}));
    }).then(function(){return self.registration.unregister()}).then(function(){return 'pulih'});
   },function(){return 'luring'});
  });
 }).catch(function(){return 'luring'}).then(function(h){if(h!=='pulih')sedangPulih=null;return h});
 sedangPulih=p;return p;
}
function rusak(e,r){
 var navi=r.mode==='navigate',p=perbaiki();
 try{e.waitUntil(p)}catch(x){}
 return p.then(function(h){
  if(h==='pulih'){
   if(navi)return halaman('Memperbaiki aplikasi…','Berkas di perangkat ini tidak lengkap. Memuat ulang dari server.',true);
   if(e.clientId&&!diarahkan[e.clientId]){diarahkan[e.clientId]=1;try{e.waitUntil(self.clients.get(e.clientId).then(function(c){if(c)return c.navigate(c.url)}).catch(function(){}))}catch(x){}}
   return Response.error();
  }
  if(navi)return halaman('Aplikasi belum lengkap di perangkat ini',h==='luring'?'Sambungkan internet, lalu buka Kaskita lagi.':'Pemulihan baru saja dicoba. Tutup lalu buka Kaskita lagi.',false);
  return Response.error();
 });
}
function lokal(e,r){
 var navi=r.mode==='navigate',kode=navi||/\.(js|css)$/.test(new URL(r.url).pathname);
 return caches.open(V).then(function(c){
  return c.match(r,{ignoreSearch:navi}).then(function(m){
   if(m)return m;
   if(!kritis(r))return fetch(r).then(function(res){
    if(res&&res.ok&&!kode){var cp=res.clone();c.match(LENGKAP).then(function(ada){if(ada)return c.put(r,cp)})} /* cache yang sudah dikosongkan tidak diisi lagi */
    return res;
   }).catch(function(){return navi?c.match('index.html'):Response.error()});
   return c.match(LENGKAP).then(function(ada){
    if(ada)return rusak(e,r);
    return adaKritis(c).then(function(sisa){
     if(sisa)return rusak(e,r); /* penanda hilang tetapi sebagian berkas kritis masih ada: jangan campur cache dan jaringan, pulihkan */
     /* cache sudah dikosongkan oleh pemulihan (worker lama masih dipegang tab lain): jaringan saja, tanpa menyimpan */
     return fetch(r).catch(function(){return navi?halaman('Aplikasi belum lengkap di perangkat ini','Sambungkan internet, lalu buka Kaskita lagi.',false):Response.error()});
    });
   });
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
 if(u.origin===location.origin){e.respondWith(lokal(e,r));return}
 if(u.hostname==='www.gstatic.com'||u.hostname==='fonts.gstatic.com'){e.respondWith(cf(r));return}
 if(u.hostname==='fonts.googleapis.com'){ /* CSS font berubah menurut browser: segarkan di latar belakang */
  e.respondWith(caches.open(V).then(function(c){return c.match(r).then(function(m){var net=fetch(r).then(function(res){if(res&&(res.ok||res.type==='opaque'))c.put(r,res.clone());return res});if(m)return m;return net})}));return}
 /* Firestore & Auth dibiarkan langsung ke jaringan */
});
