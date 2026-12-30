# Checkpoint A1 (diperbarui 31 Desember 2026, WIB)

**Status: PR terbuka, perbaikan tes menunggu hasil CI. A1 belum selesai.**

| Tahap | Keadaan |
| --- | --- |
| Dikerjakan | acuan struktur room, fixture, tes 44/45, tes Rules A1, dokumen keputusan |
| Diuji | frontend: lokal. Rules: versi **sebelum** perbaikan lulus di CI; versi sekarang **BELUM TERVERIFIKASI** |
| PR | #47 ke `main`, terbuka |
| Merge / deploy | belum / belum |

## Kondisi terakhir

- `main`: `6349c8fddc684023c5cddab5383a8366d09b915a`; kode aplikasi, `iuran.js`, Rules, dan konfigurasi tidak diubah oleh PR ini.
- Commit tes terakhir: `855527cf191fd3f8856b14b64e6d8d47471cb59e` (`855527c`); sesudahnya hanya pembaruan checkpoint.
- Frontend lokal pada `855527c`: 1088 lulus, 0 gagal (suite penuh, Firebase tiruan).
- Rules: Emulator tidak tersedia di lingkungan kerja. Run CI terakhir yang selesai, pada `5c25066`: 191 lulus, 0 gagal, 0 dilewati
  (run ID 52658160093). Run untuk `855527c` (antara lain ID 52830467960) masih antre saat checkpoint ini ditulis; lihat status di PR.

## Perbaikan pada 31 Desember

- Tes 45: pemulihan yang menulis dokumen baru ke room lain sebelumnya tetap lulus (dibuktikan dengan menyisipkan tulisan palsu pada
  salinan kode). Sekarang gagal.
- Bentuk `lengkap` ditambahkan (cara bayar dan beberapa field yang belum terwakili). Rekaman acuan hanya bertambah satu entri; entri lama sama.
- Tes Rules: 17 tes baru (kontrol positif untuk operasi identitas, tulis lintas-room tambahan, tanpa login, nilai tidak sah,
  sisa peran dari room terhapus).
- `aturan-struktur.md`: tabel field wajib, opsional, dan nilai bawaan.

## Hubungan dengan B1

B1 sudah dikerjakan di branch `refactor/b1-modul-cadangan`, bercabang dari `1356352` (jadi memuat seluruh A1 sampai commit itu).
Status dan hasil ujinya ada di `docs/b1/checkpoint.md` pada branch tersebut. A2 belum dimulai.

## Acuan A1

- Dasar kode: `main` 6349c8f. Kode aplikasi, Rules, dan konfigurasi tidak diubah.
- Tes frontend: 44 dan 45 (Firebase tiruan).
- Tes Rules A1: 38 tes awal terverifikasi (153 lama + 38); 17 tambahan menunggu CI.
- Keputusan: pemulihan opsi A, cadangan Host arsip baca saja, retensi foto usulan 180 hari (C3). Lihat berkas lain di folder ini.
- Audit produksi P1-2 belum dijalankan; persetujuannya terpisah.

## Terverifikasi (Emulator, data sintetis)

- Isolasi akses antar-room pada operasi yang diuji. Dokumen room (nama, tanggal) memang terbaca semua pengguna login.
- Klaim, arsip, foto, dan atribusi orang lain tidak dapat dipulihkan lewat Rules saat ini (opsi A).

## Belum terverifikasi

- Bentuk data nyata di produksi, ukuran Storage, egress, dan foto, skrip di luar repo.
- Dua temuan keamanan masih terbuka dan belum diperbaiki: satu baru direproduksi dengan Firebase tiruan (belum di Emulator),
  satu belum diuji sama sekali. Rinciannya sengaja tidak ditulis di repo publik ini (ada di catatan lokal di luar repo publik).

## Langkah berikutnya

1. Pastikan CI pada head PR lulus. Bila ada tes Rules baru yang gagal, periksa harapan atau Rules; jangan longgarkan tes agar lulus.
2. Tinjauan dan persetujuan merge PR #47 oleh Haqi.
3. Urutan penggabungan A1 lalu B1 ada di `docs/b1/checkpoint.md` (branch B1 perlu mengambil commit A1 yang baru).
