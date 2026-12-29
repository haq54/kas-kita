# Matriks pemulihan: klaim, bukti, atribusi (bahan keputusan 1)

Keadaan yang dibahas: **room sudah terhapus**, dipulihkan dari cadangan. Bila room masih ada, data yang belum terhapus tetap di tempatnya.

Bukti: "uji app" = tes 45 (Firebase tiruan, Rules tidak ditegakkan). "baca Rules" = kesimpulan dari `firestore.rules`, uji sudah
ditulis di `rules-test/a1-isolasi-pemulihan.test.js` tetapi **BELUM TERVERIFIKASI** di Emulator.

| Data | Ada di cadangan Dev v4 | Dipulihkan aplikasi sekarang | Boleh ditulis ulang klien (Dev) di bawah Rules | Jika harus dipulihkan |
| --- | --- | --- | --- | --- |
| Anggota, kas, iuran, pengaturan, peran | ya | ya (uji app) | ya (baca Rules) | tidak perlu perubahan |
| Riwayat `log` | ya | ya, `srv` dibuang (uji app) | ya, termasuk milik orang lain (baca Rules) | tidak perlu perubahan |
| `akun` | ya | ya (uji app) | ya (baca Rules) | tidak perlu perubahan |
| `tautMid` | ya | ya, `oleh` menjadi Dev (uji app) | hanya dengan `oleh` = pemanggil | jejak penyetuju asli hilang kecuali Rules diubah |
| `klaim` tertunda + foto | tidak | tidak (uji app) | **tidak**: hanya anggota itu sendiri | ubah Rules, alat admin, atau anggota kirim ulang |
| `klaimArsip` | tidak | tidak (uji app) | **tidak**: wajib ada klaim asli di batch | ubah Rules atau alat admin |
| Foto arsip | tidak | tidak (uji app) | **tidak**: lahir bersama arsip | sama dengan arsip |
| `logPelaku` | tidak | tidak (uji app) | **tidak**: hanya pelaku sendiri, dalam 5 menit | ubah Rules atau alat admin |
| `audit` | tidak | tidak | hanya buat baru | di luar cakupan room |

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
