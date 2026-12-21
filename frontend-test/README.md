# Uji frontend Kaskita

Chromium (Playwright) membuka aplikasi sungguhan; Firebase dari CDN diganti `stub.js` (Firebase tiruan di memori).
Sembilan berkas di `tests/`, sekitar 155 pemeriksaan, sekitar 20 detik di mesin biasa.

## Lingkungan

- Node 22 (dipakai CI dan pengembangan; Node 20 juga lulus saat dicoba).
- Playwright dikunci di 1.63.0. Belum ada `package-lock.json` (tidak bisa dibuat di sandbox tanpa jaringan paket); pohon dependensinya hanya tiga paket (playwright, acorn, dan dependensi playwright). Tindak lanjut: buat berkas kunci lalu ganti `npm install` dengan `npm ci` di workflow.
- `rules-test.yml` masih memakai Node 20 dan tidak diubah di sini. Peringatan GitHub "Node.js 20 is deprecated" untuk `actions/checkout@v4` dan `actions/setup-node@v4` berlaku di kedua workflow dan perlu ditangani terpisah.

## Menjalankan

```bash
cd frontend-test
npm install
npx playwright install chromium     # sekali saja
npm test                            # semua berkas
node run.js kode-acak               # hanya berkas yang namanya memuat "kode-acak"
node tests/08-host-pengelola.test.js  # satu berkas (butuh server: set BASE_URL, mis. dari run.js)
```

`run.js` menjalankan server statis sendiri (Node) pada port acak, lalu tiap berkas uji dalam proses terpisah dan mencetak ringkasan serta waktu.
Variabel `TEST_WAKTU=1` menambahkan waktu berjalan di depan tiap pemeriksaan.

## Yang diuji dan yang TIDAK

- Diuji: perilaku yang terlihat pengguna (layar, teks, data yang tersimpan) pada gerbang akses, penautan akun, klaim bayar, kas sendiri, cadangan/pulihkan Dev, kode acak, impor, dan room kelompok.
- **Tidak menggantikan** uji Rules (`rules-test/`, Emulator) maupun uji manual di Firebase asli. Firebase tiruan **tidak menegakkan Firestore Rules** dan hanya mendukung bagian API yang dipakai aplikasi.

## Aturan menulis uji

1. Tunggu dengan `tenang(page)` (menunggu antrean data tiruan dan dua bingkai gambar) atau `tungguTeks(page, /regex/)`. Jangan pakai `waitForTimeout`.
2. Periksa perilaku (teks yang dilihat pengguna, data yang tersimpan), bukan detail implementasi. Pilih selektor yang stabil (`data-a`, `data-go`, ID formulir); hindari rantai kelas CSS.
3. Bila aplikasi memakai API Firestore baru, tambahkan dukungannya di `stub.js`.
4. Satu berkas uji tidak boleh menulis ke folder repo; pakai direktori sementara.
5. Memperbaiki pemeriksaan lama dilakukan bertahap, saat polanya sudah dipahami, bukan sekaligus.

## Pagar pemecahan app.js (tes 14-16)

Disiapkan sebelum `app.js` dipecah menjadi skrip klasik yang berbagi lingkup global. Tidak mengubah perilaku aplikasi; tujuannya agar pemecahan yang salah gagal di CI, bukan di ponsel pengguna.

- `static/analisis.js` memakai pengurai JavaScript sungguhan (`acorn`, dikunci 8.18.0) dengan resolusi lingkup, bukan pencocokan teks.
- Tes 14 (Node saja): skrip terurai sebagai **skrip klasik** (return tingkat atas = galat, penting saat IIFE dilepas); urutan skrip `index.html` = urutan `SHELL` `sw.js` dan semuanya `defer`; tak ada deklarasi ganda yang berbahaya; nama global (berkas tanpa IIFE) unik antarberkas; tak ada acuan **saat-muat** (transitif) ke nama global dari berkas yang dimuat lebih akhir; **urutan pernyataan yang berjalan saat muat** sama dengan `fixtures/urutan-muat.json`.
- Tes 15 menguji penganalisis itu sendiri dengan contoh sintetis (pelanggaran harus terdeteksi, bentuk yang sah tidak boleh memicu alarm palsu).
- Tes 16 (Chromium): calon nama global `app.js` (`BERKAS_DIPECAH` di tes itu) dan nama global nyata tidak bentrok dengan properti `window`; setiap nama yang dipakai tanpa deklarasi (kecuali dijaga `typeof`) memang ada di `window` (menangkap salah ketik dan nama yang hilang saat berkas dipecah).

Memperbarui `fixtures/urutan-muat.json`: hanya bila urutan/isi pernyataan saat-muat memang sengaja berubah, jalankan `ULANG_SNAPSHOT=1 node tests/14-pagar-statis.test.js` lalu periksa diff-nya di PR. Tanda tangan pernyataan memuat 48 karakter pertama, jadi mengubah isi pendengar tanpa menyentuh awalnya tidak memicu perubahan.

Batas yang diketahui: akses dinamis (`window[nama]`, `eval`, `with`) tidak terlihat; fungsi yang dilewatkan sebagai argumen hanya dianggap berjalan saat muat bila IIFE atau callback sinkron larik (`forEach`, `map`, ...); ketergantungan lewat properti `window` (mis. `window.KaskitaIuran`) tidak dilacak (dijaga tes 12, penjaga muat ulang). Pagar ini tidak menegakkan batas antarberkas, hanya menjaga bahwa pemecahan tidak mengubah urutan, nama, atau keberadaan simbol.

## Strategi pembaruan service worker (tes 17-18)

`sw.js` memasang versi baru secara **atomik** (semua berkas SHELL atau tidak sama sekali), melayani berkas situs dari **cache per versi**, dan **tidak pernah memaksa** pembaruan di tengah sesi (aktif sendiri setelah semua tab lama ditutup, atau segera bila pengguna menekan banner "Versi baru siap"). Penjelasan lengkap ada di komentar atas `sw.js`.

- Tes 17 memakai server sendiri yang menyajikan "situs" dari memori (versi situs bisa diganti di tengah tes; berkas tertentu bisa digagalkan) dan konteks Chromium baru per skenario. Skenario: pemasangan pertama + offline (mode pesawat); versi baru menunggu + banner + tanpa pergantian paksa + tanpa campuran versi; tombol banner (muat ulang tepat sekali, cache lama bersih, cache aplikasi lain utuh); aktif sendiri setelah semua tab ditutup; pemasangan gagal sebagian (versi lama dan cache-nya utuh, pulih sesudahnya); peralihan dari service worker lama (`fixtures/sw-lama-v95.js`, strategi stale-while-revalidate). Penanda rilis (`<meta name="rilis">` dan `window.__rilis`) dibubuhkan oleh tes; campuran versi = dua penanda berbeda.
- Jeda waktu yang masih ada hanya dua: 500 ms untuk membuktikan *tidak ada* pergantian otomatis, dan polling dengan batas untuk menunggu aktivasi alami. Pakai polling manual, bukan `page.waitForFunction` dengan predikat berupa Promise (Promise dianggap benar seketika).
- Tes 18 menjaga aturan rilis: semua berkas yang dirujuk `index.html` ada di `SHELL`; **isi berkas SHELL berubah => nama cache `V` wajib naik** (`fixtures/rilis.json`; `ULANG_SNAPSHOT=1` menolak memperbarui bila isi berubah tetapi `V` sama); `skipWaiting()` hanya dari pesan pengguna.
- Keterbatasan pemulihan cache saat `sw.js` identik dan registrasi masih dipegang tab lain (cache dapat tetap kosong): lihat [docs/sw-cache-recovery-limitations.md](../docs/sw-cache-recovery-limitations.md).
