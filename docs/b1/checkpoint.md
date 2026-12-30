# Checkpoint B1 · Ekstraksi modul cadangan dan pemulihan (diperbarui 30 Desember 2026)

Status: **sudah di-push, kedua workflow lulus, siap diajukan lewat PR, belum digabungkan.** Belum ada PR, merge, atau deploy. A2 belum dimulai.

- Branch `refactor/b1-modul-cadangan`.
- Ekstraksi awal: `87b2f7f3ab89c7c27122c162cca801c8f1ad8a05` (`87b2f7f`).
- Revisi (commit kode/tes terakhir, yang diuji CI): `f65b3e1ca990a8cd1565cd2483f15dea79aad434` (`f65b3e1`). Sesudahnya hanya pembaruan checkpoint ini.
- Dasar: A1 sampai `1356352017ddb4be1073aa4b3bc368f7e43aaaa3` (leluhur branch ini). `main`: `6349c8fddc684023c5cddab5383a8366d09b915a`.
- B1 ekstraksi struktural: logika cadangan/pemulihan pindah ke `cadangan.js`, dipanggil dari `app.js`. DOM, state antarmuka, unduhan, dan pesan tetap di `app.js`.
- B1 **tidak** mengoptimalkan jumlah Reads/Writes/Deletes Firestore; itu lingkup tahap C.

## Yang dipindah ke `cadangan.js` (window.KaskitaCadangan)

| Antarmuka | Isi | Asal di app.js |
|---|---|---|
| `isiHost(data)` | isi file cadangan Host (versi 2) | `unduhCadangan` |
| `muatRoom(fdb, kode)` | baca seluruh isi satu room | `muatInfo` |
| `isiRoom(kode, hasilMuat, waktu)` | isi file cadangan Dev (versi 4) | `unduhRoom` |
| `urai(teks, kodeSah)` | urai dan periksa file cadangan; melempar galat bila ditolak | `bacaCadangan` |
| `pulihkan(fdb, auth, d)` | tulis pemulihan; Promise jumlah dokumen | `pulihRoom` |
| `KOL`, `KOL_ID` | daftar koleksi yang dicadangkan (dipakai juga oleh `hapusRoom`) | konstanta panel Dev |

Modul tidak menyentuh DOM atau state global. `pulihkan` mengubah masukannya (field `srv`), sama seperti sebelumnya.

## Sengaja tetap di app.js

- Pembungkus layar: `unduhCadangan`, `unduhRoom`, `bacaCadangan`, `pulihRoom` (memakai state `dvPulih`, `DVLIST`, `dvGrup`, `dvInfo`, data room, `$`, `note`, `audit`, `simpanRoom`, render panel).
- `unduh`, `namaBerkas`: dipakai juga oleh ekspor CSV dan cetak.
- `cetakRekap`, `unduhRekap`, `teksRingkasKas`: ekspor laporan, bukan cadangan/pemulihan, dan terikat banyak state perhitungan.
- `hapusRoom`: penghapusan, bukan cadangan/pemulihan; terikat state daftar room dan penyimpanan lokal.

Dua butir terakhir menyimpang dari daftar fungsi di rencana B1 (`docs/roadmap`, lokal) yang juga menyebut ekspor dan `hapusRoom`.

## File

- Baru: `cadangan.js`, `frontend-test/tests/47-cadangan-setara.test.js`, `frontend-test/fixtures/cadangan-acuan.json`, berkas ini.
- Diubah: `app.js`, `index.html`, `sw.js` (`?v=150`, `kaskita-v141`), fixture `rilis.json` dan `urutan-muat.json`,
  tes 12 (tambah kasus `cadangan.js` gagal dimuat), tes 17 (nomor `?v=` pada probe, seperti tiap rilis sebelumnya),
  `.github/workflows/integrasi-test.yml` (`cadangan.js` ditambahkan ke `paths`).
- Tidak diubah: `firestore.rules`, skema data, format file cadangan.

## Hasil tes

Tiga jenis bukti ini berbeda dan tidak saling menggantikan.

### 1. Kesetaraan kode lama dan baru (frontend, Firebase tiruan; Rules tidak ditegakkan)

- Lokal: sebelum 1068 lulus, sesudah 1076 lulus, 0 gagal (tambahan: tes 12 dua pemeriksaan, tes 47 enam).
- CI "Uji Frontend" #89 (run ID 52638980443, manual) pada `f65b3e1`: success, **1076 lulus, 0 gagal**. Tes 47: 6 lulus, 0 gagal.
  Tes pemuatan modul (12) dan Service Worker (17, 18) juga lulus.
- Tes 47: acuan direkam dari kode `1356352` (8 bentuk room, satu room besar, file yang ditolak, batch ditolak).
  Zona waktu peramban dipatok `Asia/Jakarta`, karena nama berkas memakai tanggal lokal; **perilaku tanggal tidak terverifikasi untuk seluruh zona waktu**.
  Jangan rekam ulang agar lulus; rekam ulang hanya bila perilaku sengaja diubah (misalnya A2).
- `kesiapan.test.js` mode `STUB=1` (lokal): 29 lulus pada kode lama dan baru.

### 2. Integrasi dengan Firebase Emulator dan Rules

- CI "Uji Integrasi SDK" #78 (run ID 52638984842, manual) pada `f65b3e1`: success, **82 lulus, 0 gagal**.
- Node 20, Java Temurin 21, Auth Emulator dan Firestore Emulator, project `demo-kaskita`. Pemeriksaan "SDK diarahkan ke proyek uji" lulus,
  permintaan ke luar diblokir, Emulator dihentikan normal.
- Skenario cadangan Dev -> hapus room -> pulihkan (L8, L9) lulus pada satu room lama bulanan: isi `members`, `pay`, `cfg`, `akun`, `tautMid`
  sama (field `oleh` pada `tautMid` dikecualikan: menjadi Dev yang memulihkan), dan angka rekap sama persis.
- Koleksi `exp` ikut dibandingkan oleh tes itu, tetapi data uji tidak berisi pengeluaran, jadi **pemulihan pengeluaran belum terbukti**.

### 3. Firebase produksi

Tidak diuji. Tidak ada operasi ke produksi.

## Belum terverifikasi

- **Lulusnya B1 bukan bukti cadangan sudah lengkap atau pemulihan sudah aman**; itu sasaran A2.
- Di Emulator belum diuji: pengeluaran, riwayat, iuran bersama, data peran, room besar (lebih dari 400 dokumen).
- Perilaku di peramban pengguna dan terhadap Firebase produksi.
- Temuan keamanan yang dicatat di A1 belum diperbaiki (rincian di luar repo publik). Keterbatasan `docs/a1/` masih berlaku.
- Pada uji dengan server tiruan, elemen pesan hasil pulih tidak ditemukan sesudah pemulihan selesai; sudah begitu sebelum ekstraksi. Penyebab belum diperiksa; tidak diperbaiki di B1.
- Tes Rules (`rules-test`) tidak dijalankan ulang pada B1: Rules tidak berubah dari yang diuji di A1 #49.

## Langkah berikutnya (rencana, belum diizinkan untuk dilaksanakan)

1. Ajukan PR A1 `test/a1-data-acuan` -> `main`.
2. Evaluasi diff dan hasil pemeriksaan PR A1.
3. Tunggu persetujuan sebelum merge A1. Pakai merge commit (bukan squash/rebase) agar commit A1 tetap dikenali sebagai leluhur B1.
4. Sesudah A1 di `main`, perbarui basis B1 bila perlu tanpa mengubah commit yang sudah ada.
5. Ajukan PR B1 `refactor/b1-modul-cadangan` -> `main`.
6. Pastikan diff PR B1 hanya berisi perubahan B1.
7. Evaluasi CI dan diff, lalu minta persetujuan merge B1.
8. Sesudah merge B1, periksa deployment GitHub Pages (merge ke `main` = deploy).
9. Di lingkungan pengguna: cek unduh cadangan dan pembaruan aplikasi. Uji pulih hanya di room uji.
10. A2 baru dimulai sesudah B1 selesai dan kondisi deployment diperiksa.
