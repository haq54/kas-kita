# Retensi foto bukti (bahan keputusan 3)

## Keadaan sekarang

- Foto disimpan sebagai teks base64 di Firestore. Berkas JPEG/PNG/WebP sampai 500 KB disimpan apa adanya (teks sampai sekitar 683.000
  karakter); yang lebih besar dikompres ke sekitar 450 KB (teks sekitar 614.000). Batas Rules 800.000.
- Saat klaim diputus, foto disalin ke `klaimArsip/{aid}/bukti/foto` dan foto klaim dihapus. Salinan arsip adalah satu-satunya.
- Rules mengizinkan pengurus menghapus foto arsip setelah 30 hari (diuji di `rules-test` lama; tidak diulang). Dokumen arsip tetap ada.
- **Tidak ada kode di repo ini yang menghapus foto lama.** Komentar di `app.js` (`putuskanKlaim`) menyebut "dibersihkan otomatis
  setelah 30 hari": itu tidak benar menurut kode yang ada. Layar sudah menampilkan "Bukti sudah kedaluwarsa" bila foto tidak ada.
- Skrip di luar repo: `KONTRAK-FRONTEND.md` menyebut skrip pembersih sebagai kemungkinan. Repo lain dan komputer pemilik tidak
  diperiksa. **Keberadaannya tidak diketahui.**

## Kapasitas (simulasi, bukan pengukuran)

Jatah gratis 1 GiB per project, dipakai bersama semua data.

| Ukuran teks per foto | Foto yang muat di 1 GiB (kasar, tanpa overhead indeks) |
| --- | --- |
| 683 KB (terburuk biasa) | sekitar 1.500 |
| 600 KB | sekitar 1.750 |
| 150 KB | sekitar 7.000 |

Contoh: 40 anggota, masing-masing satu klaim berfoto per bulan, 600 KB = sekitar 290 MB per room per tahun.
Ukuran foto nyata, Storage terpakai, dan egress: **BELUM TERVERIFIKASI**. Tiap kali foto dibuka, egress bertambah sebesar foto itu.

## Pilihan mekanisme

| Mekanisme | Butuh | Risiko |
| --- | --- | --- |
| Tombol bersihkan oleh pengurus | kode aplikasi; Rules sudah cukup | salah hapus, permanen; bergantung pada orang menekannya |
| Sama, didahului "unduh foto dulu" | kode aplikasi | paling aman untuk sengketa; berkas unduhan memuat data keuangan |
| Skrip admin berkala | kunci layanan | melewati Rules, batas 30 hari harus ditegakkan sendiri di skrip |
| TTL atau fungsi terjadwal | billing (Blaze) | otomatis, tanpa konfirmasi |
| Kompresi lebih kecil untuk foto baru | kode aplikasi | angka transfer bisa tak terbaca |

## Yang perlu kamu putuskan

1. Berapa lama bukti harus tersedia untuk sengketa (minimum Rules 30 hari)? Usulan diskusi: 180 hari.
2. Apakah pengurus wajib diberi kesempatan mengunduh sebelum hapus?
3. Adakah skrip pembersih yang kamu jalankan sendiri?

## Keputusan Haqi (29 Des 2026): usulan awal 180 hari, dirancang di C3

- Pengurus harus mendapat kesempatan mengunduh foto sebelum penghapusan permanen.
- Retensi **foto arsip** dan **dokumen arsip** terpisah: menghapus foto tidak menghapus dokumen arsip.
- Tidak ada penghapusan otomatis sebelum unduhan, konfirmasi, dan batas tanggal diuji.
- Skrip pembersih di luar repo: **BELUM TERVERIFIKASI**.
