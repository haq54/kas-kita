# Checkpoint A1 (29 Desember 2026)

Hanya A1 (data sintetis, tes, dokumen) yang diizinkan. Jangan mulai B1 tanpa persetujuan.

- Dasar kode: `main` 6349c8f. Kode aplikasi, Rules, dan konfigurasi tidak diubah.
- Tes frontend: 44 dan 45 (Firebase tiruan).
- Tes Rules: **terverifikasi** di Firebase Emulator, GitHub Actions "Uji Firestore Rules" run #48, commit a7dd9af:
  191 lulus, 0 gagal (153 lama + 38 A1).
- Keputusan: pemulihan opsi A, cadangan Host arsip baca saja, retensi foto usulan 180 hari (C3). Lihat berkas lain di folder ini.
- Audit produksi P1-2 belum dijalankan; persetujuannya terpisah.

## Terverifikasi (Emulator, data sintetis)

- Isolasi akses antar-room pada operasi yang diuji. Dokumen room (nama, tanggal) memang terbaca semua pengguna login.
- Klaim, arsip, foto, dan atribusi orang lain tidak dapat dipulihkan lewat Rules saat ini (opsi A).

## Belum terverifikasi

- Bentuk data nyata di produksi, ukuran Storage, egress, dan foto, skrip di luar repo.
- Hal yang tidak diuji di atas; sebagian butir dicatat di luar repo publik.
