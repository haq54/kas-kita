# Uji frontend Kaskita

Chromium (Playwright) membuka aplikasi sungguhan; Firebase dari CDN diganti `stub.js` (Firebase tiruan di memori).
Sembilan berkas di `tests/`, sekitar 155 pemeriksaan, sekitar 20 detik di mesin biasa.

## Lingkungan

- Node 22 (dipakai CI dan pengembangan; Node 20 juga lulus saat dicoba).
- Playwright dikunci di 1.63.0. Belum ada `package-lock.json` (tidak bisa dibuat di sandbox tanpa jaringan paket); pohon dependensinya hanya dua paket. Tindak lanjut: buat berkas kunci lalu ganti `npm install` dengan `npm ci` di workflow.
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
