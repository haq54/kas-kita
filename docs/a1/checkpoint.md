# Checkpoint A1 (diperbarui 30 Desember 2026)

**Status: pemeriksaan tahap A1 selesai.** Butir yang belum terverifikasi tetap terbuka (lihat di bawah).

## Kondisi terakhir

- Branch `test/a1-data-acuan`. Commit A1 terakhir yang berisi tes/hasil: `1356352017ddb4be1073aa4b3bc368f7e43aaaa3` (`1356352`);
  sesudahnya hanya pembaruan checkpoint ini.
- `main`: `6349c8fddc684023c5cddab5383a8366d09b915a`; merupakan leluhur branch ini.
- GitHub Actions "Uji Firestore Rules" #49 (run ID 52500196539) pada `1356352`: success, 191 lulus, 0 gagal, 0 dilewati.
- A1 belum punya PR, belum di-merge, belum di-deploy.

## Hubungan dengan B1

B1 sudah dikerjakan di branch `refactor/b1-modul-cadangan`, bercabang dari `1356352` (jadi memuat seluruh A1 sampai commit itu).
Status dan hasil ujinya ada di `docs/b1/checkpoint.md` pada branch tersebut. A2 belum dimulai.

## Acuan A1

- Dasar kode: `main` 6349c8f. Kode aplikasi, Rules, dan konfigurasi tidak diubah.
- Tes frontend: 44 dan 45 (Firebase tiruan).
- Tes Rules: **terverifikasi** di Firebase Emulator (run #49 di atas; 153 lama + 38 A1).
- Keputusan: pemulihan opsi A, cadangan Host arsip baca saja, retensi foto usulan 180 hari (C3). Lihat berkas lain di folder ini.
- Audit produksi P1-2 belum dijalankan; persetujuannya terpisah.

## Terverifikasi (Emulator, data sintetis)

- Isolasi akses antar-room pada operasi yang diuji. Dokumen room (nama, tanggal) memang terbaca semua pengguna login.
- Klaim, arsip, foto, dan atribusi orang lain tidak dapat dipulihkan lewat Rules saat ini (opsi A).

## Belum terverifikasi

- Bentuk data nyata di produksi, ukuran Storage, egress, dan foto, skrip di luar repo.
- Dua temuan keamanan masih terbuka dan belum diperbaiki: satu baru direproduksi dengan Firebase tiruan (belum di Emulator),
  satu belum diuji sama sekali. Rinciannya sengaja tidak ditulis di repo publik ini (ada di catatan lokal di luar repo publik).

## Langkah berikutnya (belum diizinkan untuk dilaksanakan)

1. Pastikan dokumentasi dan kondisi branch sesuai, lalu ajukan PR A1 ke `main` (dengan persetujuan).
2. Urutan lengkap penggabungan A1 lalu B1 ada di `docs/b1/checkpoint.md`.
