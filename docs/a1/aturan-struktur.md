# Aturan struktur data room (A1)

Status: aturan kerja untuk perubahan berikutnya. Tidak ada data atau kode yang diubah.

## Aturan

1. Field baru bersifat **opsional**. Pembaca memberi nilai bawaan bila field tidak ada.
2. **Rules lebih dulu.** Rules harus menerima field baru sebelum aplikasi menulisnya, dan dokumen yang sudah memuat field itu
   tidak boleh lagi diubah dengan Rules lama: `hasOnly` menolak seluruh pembaruan bila dokumen hasil gabungan memuat field asing
   (uji Rules "aturan struktur" pada `members` dan `cfg/main`, terverifikasi di Emulator, run #48).
3. Konsekuensi untuk urutan rilis: deploy Rules, baru aplikasi. Saat mundur: mundurkan aplikasi, **jangan** mundurkan Rules
   bila data berfield baru sudah ada.
4. Aplikasi versi lama bisa tetap aktif. Jangan mengubah arti field lama atau menghapusnya.
5. Tidak ada migrasi paksa. Bentuk lama dibaca apa adanya.
6. Penanda versi struktur ditambahkan hanya bila suatu perubahan memang membutuhkannya.

## Bentuk yang diwakili data sintetis

`frontend-test/fixtures/bentuk-room.js`: `baru-bulanan`, `lama-tanpa-pembuat` (7 karakter), `lama-kode-6`, `mingguan-mulai-bulan`,
`kelompok`, `tarif-naik-nonaktif`, `fitur-iuran`, `yatim`.

Belum terwakili atau belum diketahui: bentuk nyata di produksi (tidak dibaca), data lama di koleksi akar (sudah ditolak Rules).

## Menjalankan

    cd frontend-test && node run.js bentuk-room
    firebase emulators:exec --only firestore --project demo-kaskita "npm --prefix rules-test test"

Rekaman acuan `fixtures/bentuk-room-acuan.json` dibuat dari `main` 6349c8f. Jangan rekam ulang agar tes lulus; rekam ulang hanya
bila perubahan perilaku disengaja dan disetujui.
