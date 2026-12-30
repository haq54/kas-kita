# Matriks pemulihan: klaim, bukti, atribusi (bahan keputusan 1)

Keadaan yang dibahas: **room sudah terhapus**, dipulihkan dari cadangan. Bila room masih ada, data yang belum terhapus tetap di tempatnya.

Bukti: "uji app" = tes 45 (Firebase tiruan, Rules tidak ditegakkan). "Emulator" = terverifikasi oleh
`rules-test/a1-isolasi-pemulihan.test.js` (GitHub Actions "Uji Firestore Rules" run #48, commit a7dd9af: 191 lulus,
0 gagal = 153 tes lama + 38 tes A1). "baca Rules" = kesimpulan dari `firestore.rules` yang belum punya uji sendiri di A1.

Hasil utama: di bawah Rules saat ini, klaim, arsip, foto, dan atribusi milik orang lain **tidak dapat** dibuat ulang (Emulator).

| Data | Ada di cadangan Dev v4 | Dipulihkan aplikasi sekarang | Boleh ditulis ulang klien (Dev) di bawah Rules | Jika harus dipulihkan |
| --- | --- | --- | --- | --- |
| Anggota, kas, iuran, pengaturan, peran | ya | ya (uji app) | ya: peran, pembuat, anggota, `pay` (Emulator); `exp`, iuran, pengaturan (baca Rules) | tidak perlu perubahan |
| Riwayat `log` | ya | ya, `srv` dibuang (uji app) | ya, termasuk milik orang lain (Emulator) | tidak perlu perubahan |
| `akun` | ya | ya (uji app) | ya (Emulator) | tidak perlu perubahan |
| `tautMid` | ya | ya, `oleh` menjadi Dev (uji app) | hanya dengan `oleh` = pemanggil (Emulator) | jejak penyetuju asli hilang kecuali Rules diubah |
| `klaim` tertunda + foto | tidak | tidak (uji app) | **tidak** (Emulator): hanya anggota itu sendiri | ubah Rules, alat admin, atau anggota kirim ulang |
| `klaimArsip` | tidak | tidak (uji app) | **tidak** (Emulator): wajib ada klaim asli di batch | ubah Rules atau alat admin |
| Foto arsip | tidak | tidak (uji app) | **tidak** (Emulator): lahir bersama arsip | sama dengan arsip |
| `logPelaku` | tidak | tidak (uji app) | **tidak** untuk milik orang lain (Emulator); milik sendiri hanya dalam 5 menit (baca Rules) | ubah Rules atau alat admin |
| `audit` | tidak | tidak | hanya buat baru (baca Rules) | di luar cakupan room |

## Tiga jalan

| Jalan | Yang dikerjakan | Keuntungan | Konsekuensi keamanan |
| --- | --- | --- | --- |
| A. Terima hilang, nyatakan jelas | tampilkan daftar yang tidak ikut saat cadangan dan pemulihan | Rules tetap; paling murah | tidak ada hak baru. Bukti keputusan hilang bila room dihapus; simpan unduhan terpisah bila penting |
| B. Cabang `dev()` di Rules untuk arsip, foto, atribusi (dan klaim) | ubah Rules, cadangan, pemulihan | pulih dari aplikasi | siapa pun yang memegang akun Dev bisa membuat keputusan klaim dan atribusi palsu; arsip tak lagi membuktikan bahwa keputusan pernah terjadi |
| C. Alat admin (Admin SDK) di luar aplikasi | skrip lokal dengan kunci layanan | Rules tetap; bisa mengembalikan persis | Admin SDK melewati semua Rules; kunci layanan memberi akses penuh ke seluruh project; perlu disimpan di luar repo, dan cara menjalankannya diaudit |

Rekomendasi (belum keputusan): **A** dulu. Bila arsip bukti wajib bertahan, pilih **C** ketimbang B, karena B melemahkan Rules
untuk seluruh room sepanjang waktu, sedangkan C hanya berisiko saat dipakai.

## Keputusan Haqi (29 Des 2026): opsi A, untuk sementara

- Klaim, foto bukti, arsip, dan atribusi diterima **tidak dapat dipulihkan** sesudah room terhapus. Tidak ada hak khusus Dev baru di Rules.
- Koleksi yang tidak tercakup cadangan dan pemulihan: `klaim`, `klaim/{mid}/bukti`, `klaimArsip`, `klaimArsip/{aid}/bukti`, `logPelaku`, `audit`.
- **Fakta sekarang:** koleksi itu juga belum ada di cadangan mana pun saat room masih aktif. Keputusan ini tidak membenarkan hal itu.
- Syarat untuk A2 (belum dikerjakan):
  1. Layar cadangan dan pemulihan menampilkan dengan jelas apa yang tidak ikut.
  2. Data di atas dari room aktif punya jalan diarsipkan (unduhan), walau tidak bisa dipulihkan.
