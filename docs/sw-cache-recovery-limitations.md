# Keterbatasan pemulihan cache Service Worker (`sw.js` identik, registrasi masih dipegang tab lain)

Status: **keterbatasan yang diketahui**. Dokumen ini hanya menjelaskan; tidak ada perubahan perilaku aplikasi. Ditulis setelah analisis 2026-12-21 (main `24de728`).

Label kepastian yang dipakai di seluruh dokumen:

- **[K]** terbaca langsung dari kode repo ini.
- **[E]** diamati dalam eksperimen (Chromium 158.0.8127.107 milik Playwright, **satu kali jalan**, skrip scratch yang tidak disimpan di repo).
- **[S-ED]** tertulis di spesifikasi W3C versi terbaru (Editor's Draft, `w3c.github.io/ServiceWorker`, salinan yang dibaca 2026-12-20).
- **[S-WD]** tertulis di Working Draft W3C 2017 (hanya sebagai sejarah; bukan dasar utama).
- **[C]** tertulis di kode sumber Chromium (potongan yang dirujuk di bagian Sumber).

## 1. Ringkasan

Jika cache aplikasi rusak, pemulihan `sw.js` berjalan sambil **tab lain masih dikontrol worker yang sama**, dan **byte `sw.js` tidak berubah**, maka cache aplikasi dapat tetap kosong. Pada eksperimen Chromium, kekosongan itu bertahan walau semua tab ditutup lalu aplikasi dibuka kembali, dan walau `reg.update()` dipanggil manual. Aplikasi tetap berjalan saat online (berkas diambil dari jaringan), tetapi app shell offline bisa tidak tersedia.

## 2. Koreksi dan penegasan catatan PR #11

Bagian "Keterbatasan yang diketahui" di [PR #11](https://github.com/haq54/kas-kita/pull/11) menyatakan cache "pulih sendiri saat rilis berikutnya menaikkan versi (`sw.js` berubah), atau bila pengguna menghapus data situs", dan menggambarkan hasilnya seolah terbatas pada saat tab kedua masih dipegang. Penegasan:

1. **Pulih pada rilis berikutnya bukan jaminan.** Satu-satunya jalur otomatis yang teruji adalah `sw.js` berubah byte-nya sehingga worker baru melalui event `install` (tes 17, G4a). Di proyek ini itu terjadi bila isi berkas `SHELL` berubah (aturan rilis, dijaga tes 18). Kapan rilis berikutnya terjadi, dan apakah pengguna membuka aplikasi sesudahnya, tidak dijamin.
2. **Menutup semua tab tidak otomatis memperbaiki.** [E] Pada skenario Chromium yang diuji: setelah pemulihan, tab kedua ditutup, tab pertama dimuat ulang, lalu semua tab ditutup dan tab baru dibuka; cache aplikasi tetap tanpa penanda lengkap dan tanpa `app.js`. Jadi keadaan ini tidak hanya berlaku "selama tab lain hidup".
3. Penghapusan data situs oleh pengguna tetap disebut di catatan PR #11 sebagai jalur pemulihan. Jalur itu **tidak diuji ulang** dalam eksperimen ini.

## 3. Kondisi

1. Cache versi aktif (`V`) rusak: berkas kritis hilang walau penanda lengkap ada, atau penanda hilang sementara sebagian berkas kritis masih ada.
2. Tab A membuka berkas kritis yang hilang. `sw.js` memulihkan diri: menghapus semua cache berawalan `kaskita-`, memanggil `registration.unregister()`, lalu menavigasi ulang klien.
3. Tab B (tab, jendela, atau instans PWA lain) masih dikontrol worker yang sama, sehingga registrasi lama belum bisa dibersihkan.
4. Tab A dimuat ulang. `app.js` memanggil `navigator.serviceWorker.register('sw.js')` pada event `load`.
5. `sw.js` tidak berubah, jadi tidak ada worker baru.

## 4. Mekanisme

**Di kode kita [K].**
- Pengisian cache aplikasi (`pasang()`) hanya dipanggil dari handler `install`.
- Pemulihan (`perbaiki()`) menghapus cache lalu `unregister()`. Jalur pengisian ulang tidak ada di luar `install`.
- Worker yang menemukan cache kosong tanpa penanda dan tanpa berkas kritis (cabang "cache sudah dikosongkan" di `lokal()`) melayani berkas dari jaringan **tanpa menyimpannya**, dan tidak memulai pemulihan lagi. Aset bukan-kode hanya disimpan bila penanda lengkap ada.
- Pemanggil registrasi: `register('sw.js')` pada setiap `load` dan `reg.update()` saat tab menjadi terlihat (`app.js`).

**Yang diamati [E].** Skenario kontrol (satu tab) dan skenario batas (dua tab), pada server statis lokal dengan `sw.js` asli repo:

| Langkah | Kontrol (1 tab) | Batas (2 tab) |
|---|---|---|
| Setelah pemulihan | cache `V` terisi penuh (22 entri, penanda lengkap) | tidak ada cache `V` |
| Tab 1 dimuat ulang | 25 entri, lengkap, ada `app.js` | 3 entri (SDK/font), tanpa penanda lengkap, tanpa `app.js` |
| Semua tab ditutup, tab baru | tetap lengkap | tetap tidak lengkap |
| `reg.update()` manual | tidak berubah | tidak berubah |
| Offline | aplikasi tampil | layar "Aplikasi belum lengkap di perangkat ini" |

Pada skenario batas, worker tetap berstatus `activated` dan tidak ada worker yang menunggu atau memasang; sesudah pemulihan, tab pertama sempat tidak dikontrol (`controller` kosong) sementara tab kedua tetap dikontrol.

**Penjelasan yang didukung, dengan batasnya.**

- [C] Kode job registrasi Chromium (commit `0026868b`, tanggal commit tidak terlihat pada salinan yang dibaca) menangani registrasi yang sedang *uninstalling*: bila `existing_registration->is_uninstalling()`, ia memanggil `AbortPendingClear`, dan di `service_worker_registration.cc` (cabang `main`) `AbortPendingClear`, untuk status *uninstalling*, memanggil `NotifyDoneUninstallingRegistration(..., Status::kIntact)` lalu menyimpan ulang registrasi; komentar kode pada transisi status itu berbunyi "To kIntact: resurrected". Lalu, bila URL skrip, `updateViaCache`, dan tipe skrip sama dengan versi terbaru, jalur `ContinueWithRegistrationForSameScriptUrl` memanggil `ResolvePromise` dan `Complete` bila sudah ada versi aktif, **tanpa** `UpdateAndContinue` (tanpa pembuatan versi baru dan tanpa instalasi). Ini sesuai dengan [E]. Hubungan antara commit tersebut dan Chromium 158 yang dipakai eksperimen **tidak diperiksa**.
- [S-ED] Spesifikasi terbaru: algoritma *Register* (langkah 5.2) menyelesaikan job dengan registrasi yang ada dan berhenti bila URL skrip, tipe, dan `updateViaCache` sama; algoritma *Update* (langkah 9) berhenti tanpa worker baru bila isi skrip identik byte-per-byte; event `install` hanya dikirim oleh algoritma *Install* kepada worker yang baru dibuat (langkah 10.3). *Try Clear Registration* hanya membersihkan registrasi bila tidak ada klien yang memakainya.
- **Perbedaan yang harus dicatat.** [S-ED] pada *Unregister* **langsung menghapus entri registrasi dari peta** dan bagian yang dibaca tidak memuat uninstalling flag; menurut pembacaan atas langkah *Unregister* dan *Register*, registrasi ulang sesudahnya akan membuat registrasi **baru** (*Set Registration*) sehingga worker baru menjalankan `install` (ini inferensi dari teks, **tidak diuji**). Perilaku "menghidupkan kembali" yang kita amati sesuai dengan kode Chromium [C] dan dengan teks lama [S-WD] (langkah *Register* "If registration's uninstalling flag is set, unset it"), **bukan** dengan teks Editor's Draft terbaru. Jadi: spesifikasi terbaru mendukung bagian "URL sama, tidak ada Update, tidak ada install tanpa worker baru", tetapi tidak dengan sendirinya menjelaskan bahwa registrasi yang sudah di-`unregister()` masih dipakai ulang. Penjelasan itu bergantung pada perilaku implementasi Chromium.
- Hubungan sebab-akibat penuh (bahwa panggilan `register()` kita yang memicu jalur [C] pada sesi uji) adalah **kesimpulan dari kecocokan [E] dan [C]**, bukan hasil pelacakan debugger.

## 5. Dampak

- **Online:** aplikasi berjalan; berkas kritis diambil dari jaringan pada setiap muat, tanpa dicampur dengan cache (cache tidak berisi berkas kritis). Keutuhan halaman pada keadaan ini diperiksa oleh tes 17 (G4c: aplikasi utuh, tanpa campuran versi, satu kali muat).
- **Offline:** app shell bisa tidak tersedia. Pada eksperimen: "Aplikasi belum lengkap di perangkat ini. Sambungkan internet, lalu buka Kaskita lagi." Artinya aplikasi tidak bisa dibuka (dan tidak bisa mencatat) saat offline sampai keadaan ini pulih.
- **Cache Storage tidak sama dengan penyimpanan data.** Pemulihan hanya menghapus cache berawalan `kaskita-` dan registrasi worker [K]; ia tidak menyentuh IndexedDB (Firestore Persistence) maupun `localStorage` (konteks operasi idempoten) [K]. Namun ini **bukan jaminan keamanan data**: aktivasi Firestore Persistence dapat gagal tanpa pemberitahuan (`enablePersistence(...).catch(function () {})` di `app.js`), dan keadaan penyimpanan di luar kendali aplikasi tidak dicakup dokumen ini. Data yang belum terkirim tetap bergantung pada keadaan penyimpanan masing-masing, bukan pada cache aplikasi.
- Frekuensi di lapangan **tidak diketahui**; tidak ada data untuk memperkirakannya.

## 6. Klasifikasi

Keterbatasan desain pada jalur pemulihan kita [K]: pengisian ulang cache hanya melekat pada `install`, sedangkan registrasi ulang yang dihidupkan kembali tidak menghasilkan `install`. Dokumen ini **tidak** memutuskan apakah perilaku Chromium tersebut sesuai atau menyimpang dari spesifikasi terbaru, dan tidak menyatakan perilaku browser lain. Firefox dan Safari/iOS belum diuji.

## 7. Yang belum diterapkan, dan alasannya

Solusi otomatis **belum diterapkan**. Yang paling mungkin, pengisian ulang mandiri oleh worker (menjalankan `pasang()` saat cache terdeteksi kosong), berisiko **mencampur aset antarversi**: worker lama bisa menyimpan berkas rilis yang lebih baru di bawah URL lama sebelum pembaruan terdeteksi (server statis mengabaikan query string, sehingga nomor `?v=` bukan identitas isi). Ia juga mengubah jalur pemulihan yang sudah melalui beberapa putaran review, sehingga perlu rancangan pengaman (misalnya pencocokan versi) dan pengujian multi-tab baru, ditambah verifikasi di perangkat nyata. Opsi lain yang dibahas (pemulihan di tempat tanpa `unregister()`, penavigasian paksa semua tab, URL registrasi berbeda) ditolak atau belum layak: yang kedua melanggar prinsip "tanpa pembaruan paksa di tengah sesi".

Peninjauan ulang dipicu oleh laporan perangkat yang tidak bisa offline, atau hasil uji perangkat nyata yang menunjukkan kasus ini lebih sering dari dugaan.

## 8. Tingkat kepastian

| Temuan | Tingkat |
|---|---|
| Cache tetap kosong pada skenario dua tab di Chromium 158 | diamati, **sekali jalan** [E] |
| Menutup semua tab dan `reg.update()` tidak mengisi cache pada skenario itu | diamati, sekali jalan [E] |
| Isi ulang hanya ada di `install` dan worker tidak punya jalur isi ulang | kode repo [K] |
| URL sama tidak memicu Update/instalasi; skrip identik tidak membuat worker baru | spesifikasi terbaru [S-ED] dan Chromium [C] |
| Registrasi yang sudah di-`unregister()` dipakai ulang | Chromium [C], teks lama [S-WD]; **tidak** sesuai teks [S-ED] |
| Berlaku di Firefox atau Safari | **tidak diketahui** |

## 9. Cara mengulang pengamatan

Skrip eksperimen tidak disimpan di repo. Langkahnya: layani berkas repo dari server statis lokal dengan SDK Firebase diganti stub; buka tab 1 sampai cache `kaskita-v99` lengkap; buka tab 2 dari konteks yang sama; hapus entri `app.js` dari cache di tab 1; picu `fetch('app.js?v=108')` dari tab 1 hingga pemulihan menavigasi ulang; amati `caches.keys()` dan `navigator.serviceWorker.getRegistrations()`; tutup tab 2, muat ulang tab 1, tutup semua tab dan buka tab baru; terakhir buat server menghancurkan koneksi (untuk meniru offline, termasuk fetch milik service worker) lalu muat ulang. Skenario kontrol sama tanpa tab 2.

## Sumber

- [Service Workers Nightly (W3C Editor's Draft)](https://w3c.github.io/ServiceWorker/): algoritma *Register*, *Update*, *Install*, *Unregister*, *Try Clear Registration* (nomor langkah dapat bergeser antarrevisi).
- [Service Workers 1, Working Draft 2017-11-02](https://www.w3.org/TR/2017/WD-service-workers-1-20171102): hanya untuk teks lama tentang uninstalling flag.
- [Chromium `service_worker_register_job.cc` (commit 0026868b)](https://chromium.googlesource.com/chromium/src/+/0026868b2d4ecfeb26d7b0195ccb12aa7438304a/content/browser/service_worker/service_worker_register_job.cc): `ContinueWithRegistration`, `ContinueWithRegistrationForSameScriptUrl`.
- [Chromium `service_worker_registration.cc` (main)](https://chromium.googlesource.com/chromium/src.git/+/main/content/browser/service_worker/service_worker_registration.cc): `AbortPendingClear`, status uninstalling.
- [PR #11 (pemasangan atomik Service Worker)](https://github.com/haq54/kas-kita/pull/11).
- Di repo: `sw.js`, `app.js`, `frontend-test/tests/17-sw-atomik.test.js` (G4), `frontend-test/tests/18-sw-rilis.test.js`.
