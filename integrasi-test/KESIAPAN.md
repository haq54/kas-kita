# Uji kesiapan (roadmap bagian 4)

`kesiapan.test.js` menjalankan aplikasi asli lewat UI dengan Firebase SDK asli, Firestore/Auth Emulator, dan `firestore.rules`.

| Bagian | Cakupan |
|---|---|
| 4.1 | buat room, atur periode/nominal, tambah dan impor anggota, tautkan akun, angkat Bendahara, catat pembayaran, klaim, laporan, buka ulang |
| 4.2 | room mingguan dan bulanan format lama, bayar di muka, Host lama, impor, cadangan lalu hapus lalu pulihkan |
| 4.3 | Host, Bendahara, anggota, belum terverifikasi, hanya punya kode room (tampilan dan Rules) |
| 4.4 | dua perangkat sekaligus, koneksi tulis putus lalu tersambung. Reload saat tertunda: `reload-indexeddb.test.js`. Cache versi lama: `frontend-test/tests/17` |

Tidak tercakup: login Google sungguhan, HP sungguhan (Chrome Android, Safari iOS), jaringan seluler, data produksi.

`STUB=1 node kesiapan.test.js` (server statis di port 8765) hanya untuk memeriksa langkah UI tanpa Emulator; Rules tidak ditegakkan.

## Hutang tes

| Sejak | Yang belum diuji | Catatan |
|---|---|---|
| 2026-12-23 | Safari di iPhone (masuk Google, tautkan akun, catat pembayaran) | Pemilik menyatakan tes lain di HP sudah aman; belum ada hasil untuk iPhone |
