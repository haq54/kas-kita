# Checkpoint B1 · Ekstraksi modul cadangan dan pemulihan (29 Desember 2026)

Status: implementasi dan revisi hasil evaluasi selesai, teruji lokal; **menunggu keputusan push**. Belum di-push, belum ada PR, merge, atau deploy. A2 belum dimulai.
Branch `refactor/b1-modul-cadangan`, dibuat dari `test/a1-data-acuan` (1356352).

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

## Hasil tes (lokal, Firebase tiruan)

- Sebelum: 1068 lulus, 0 gagal.
- Sesudah: 1076 lulus, 0 gagal (tambahan: tes 12 dua pemeriksaan, tes 47 enam).
- Di tengah pekerjaan tes 17 sempat 5 gagal karena probe masih memakai `?v=149`; lulus setelah nomor dinaikkan.
- Tes 47: acuan direkam dari kode 1356352; kode baru menghasilkan sidik yang sama (8 bentuk room, satu room besar, file yang ditolak, batch ditolak).
  Jangan rekam ulang agar lulus; rekam ulang hanya bila perilaku sengaja diubah (misalnya A2).

## Revisi sesudah evaluasi

- `integrasi-test.yml`: perubahan `cadangan.js` sekarang memicu tes integrasi pada PR.
- Tes 47 dijalankan oleh `frontend-test.yml`, **bukan** `integrasi-test.yml`: `npm test` -> `run.js` -> semua `tests/*.test.js`;
  `paths` memuat `*.js` (termasuk `cadangan.js`) dan `frontend-test/**`.
- Tes 47 ternyata bergantung zona waktu (gagal 2 pemeriksaan dengan `TZ=America/New_York`, karena nama berkas memakai tanggal lokal).
  Zona peramban dipatok ke `Asia/Jakarta`; data acuan tidak berubah. Lulus dengan TZ UTC, Asia/Jakarta, America/New_York,
  juga terhadap kode lama 1356352, dan gagal bila potongan batch di `cadangan.js` sengaja diubah.
- Hasil: frontend 1076 lulus, 0 gagal (sama dengan sebelum revisi). `kesiapan.test.js` mode `STUB=1`: 29 lulus pada kode lama dan baru.

## Keputusan cakupan

Ekspor CSV, cetak laporan, salin rekap, dan `hapusRoom` tetap di `app.js`: di luar batas ekstraksi yang disepakati.

## Belum diuji / keterbatasan

- Tes Rules (Emulator) tidak dijalankan ulang: Rules tidak berubah, dan hasil A1 (run #49) berlaku untuk Rules yang sama.
- Kode hasil ekstraksi belum diuji terhadap Emulator atau Firebase nyata, dan belum di peramban pengguna.
- Kesetaraan bukan bukti bahwa cadangan lengkap atau pemulihan aman; itu sasaran A2. Keterbatasan lama (lihat `docs/a1/`) masih berlaku.
- CI belum berjalan pada branch ini. `frontend-test.yml` dan `integrasi-test.yml` hanya terpicu oleh PR atau dijalankan manual; push saja tidak menjalankannya.
- Tes integrasi dengan SDK asli + Emulator tidak dijalankan (Emulator dan paketnya tidak tersedia di sini). Mode `STUB=1` tidak menegakkan Rules.
- Pada uji dengan server tiruan, elemen pesan hasil pulih tidak ditemukan sesudah pemulihan selesai, sama sebelum dan sesudah. Penyebab belum diperiksa.

## Langkah berikutnya

1. Keputusan Haqi soal push branch (belum diizinkan).
2. Sesudah push: jalankan workflow frontend dan integrasi secara manual pada branch ini (atau lewat PR bila diizinkan), lalu putuskan urutan merge A1 dan B1.
3. A2 belum dimulai.
