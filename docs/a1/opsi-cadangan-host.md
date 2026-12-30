# Cadangan Host: pemulihan penuh atau arsip baca saja (bahan keputusan 2)

## Keadaan sekarang

- Berkas versi 2 dari data di memori: `log` hanya 100 terakhir; tanpa `akun`, `tautMid`, `akses`, pembuat, klaim, arsip, foto.
- Pemulihan menolaknya (uji app, tes 45 V3). Yang bisa memulihkan hanya Dev, dengan berkas v3 atau v4.

## Batas hak Host bila memulihkan sendiri

"Emulator" = terverifikasi (GitHub Actions "Uji Firestore Rules" run #48, commit a7dd9af).

- Tidak bisa membuat `akun` milik orang lain, jadi penautan anggota tidak kembali (Emulator).
- Tidak bisa membuat `log` atas nama pelaku lain (Emulator).
- `ipay` pada iuran yang sudah ditutup ditolak (Emulator); `pay` untuk diri sendiri ditolak kecuali Host tunggal, dan Host harus
  tertaut dulu (baca Rules).
- Room berkode lama (6 atau 7 karakter) yang sudah terhapus tidak bisa dibuat ulang oleh non-Dev (Emulator, kode 6 karakter).
- Klaim, arsip, foto, atribusi: sama dengan batasan Dev, lihat `matriks-pemulihan.md`.

## Perbandingan

| | 1. Pemulihan penuh oleh Host | 2. Pemulihan lewat Dev dari berkas Host | 3. Arsip baca saja |
| --- | --- | --- | --- |
| Perubahan Rules | besar | tidak untuk data inti | tidak |
| Hasil | tidak bisa penuh tanpa membuka hak meniru orang lain | data inti; identitas perlu `akun`+`tautMid` masuk berkas | tidak memulihkan apa pun |
| Data pribadi di berkas | UID, email, NIM | UID, email, NIM (sekarang: NIM saja) | seperti sekarang |
| Risiko utama | Host bisa mengarang riwayat dan identitas | hanya Dev yang bisa menjalankan; Host menunggu | pengguna mengira berkas ini bisa dipulihkan |
| Usaha | tinggi | sedang | rendah |

Catatan: di bawah Rules sekarang Host **sudah boleh membaca** `akun`, `tautMid`, klaim, dan arsip, jadi memasukkannya ke berkas
tidak menambah hak baca. Yang bertambah adalah risiko berkas berisi email dan foto transfer tersebar.

Rekomendasi (belum keputusan): **3** sekarang (label "arsip, tidak bisa dipulihkan" dan sebutkan `log` hanya 100). Pertimbangkan **2**
di A2 hanya bila kamu perlu Host bisa meminta pemulihan.
Opsi 1 tidak saya sarankan.

## Keputusan Haqi (29 Des 2026): opsi 3, arsip baca saja

Syarat untuk A2 (belum dikerjakan; A1 tidak mengubah aplikasi):

- Label jelas bahwa cadangan Host **tidak dapat dipulihkan**.
- Jelaskan bahwa `log` hanya memuat 100 catatan terakhir.
- Rules Host tidak diperluas. Pemulihan lewat Dev hanya kemungkinan untuk dibahas di A2.
