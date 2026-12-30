# Aturan struktur data room (A1)

Status: aturan kerja untuk perubahan berikutnya. Tidak ada data atau kode yang diubah.

## Aturan

1. Field baru bersifat **opsional**. Pembaca memberi nilai bawaan bila field tidak ada.
2. **Rules lebih dulu.** Rules harus menerima field baru sebelum aplikasi menulisnya, dan dokumen yang sudah memuat field itu
   tidak boleh lagi diubah dengan Rules lama: `hasOnly` menolak seluruh pembaruan bila dokumen hasil gabungan memuat field asing
   (uji Rules "aturan struktur" pada `members` dan `cfg/main`, terverifikasi di Emulator, run #48).
3. Konsekuensi untuk urutan rilis: deploy Rules, baru aplikasi. Saat mundur: mundurkan aplikasi, **jangan** mundurkan Rules
   bila data berfield baru sudah ada.
4. Aplikasi versi lama bisa tetap aktif. Jangan mengubah arti field lama atau menghapusnya.
5. Tidak ada migrasi paksa. Bentuk lama dibaca apa adanya.
6. Penanda versi struktur ditambahkan hanya bila suatu perubahan memang membutuhkannya.

## Field per dokumen (dari `firestore.rules` dan kode pembaca di `main` 6349c8f)

"Wajib" = ditolak Rules bila tidak ada, untuk penulis **selain Dev**. Dev melewati pemeriksaan bentuk (termasuk saat memulihkan
cadangan), dan data lama ditulis sebelum aturan sekarang, jadi **pembaca tidak boleh menganggap semua room berbentuk sama**.
Field di luar daftar membuat tulisan non-Dev ditolak. `null` pada field yang tipenya diperiksa juga ditolak.

| Dokumen | Wajib | Opsional | Bila opsional hilang (pembaca) |
| --- | --- | --- | --- |
| room `groups/{kode}` | `nama` (3–40) | `dibuat` | |
| `members/{mid}` | `nama` (1–100) | `nim` (teks ≤30), `jumlah` (daftar ≤240), `mulai`, `aktif`, `selesai`, `batch`, `ts` | `aktif`: dianggap aktif (hanya `false` = nonaktif). `mulai`: tidak ada tagihan. `jumlah`: 1 orang. `selesai` null: ditagih sampai periode berjalan |
| `cfg/main` | `base` (bulat >0), `naik` (daftar) | `periode`, `tipeAnggota`, `kodeLabel`, `kodeTampil`, `kodeDigit`, `kodeJenis` | `base` 10000, `naik` kosong, `periode` bulan, `tipeAnggota` individu |
| `cfg/bayar` | `dompet`, `nomor` (5–30) | `an`, `ts` | tanpa dokumen: metode bayar belum diatur |
| `cfg/fitur` | `kas`, `iuran` (boolean, minimal satu benar) | `ts` | |
| `pay/{id}` | `mid`, `tgl` (YYYY-MM-DD), `jumlah` (bulat >0) | `ts` | dianggap 0 saat mengurutkan |
| `exp/{id}` | `tgl`, `ket`, `jumlah`, `kind` (`keluar`, `kembali`, `masuk`) | `ts` | |
| `iur/{id}` | `nama`, `per` (bulat ≥0) | `tenggat`, `tutup`, `ts` | `tutup`: terbuka |
| `ipay/{id}` | `iid`, `mid`, `tgl`, `jumlah` | `ts` | |
| `iexp/{id}` | `iid`, `tgl`, `jumlah`, `ket` (1–500) | `ts` | |
| `log/{id}` | `ts`, `aksi`, `ket`, `uid` | `kat`, `srv` | log lama boleh tanpa `uid` (hanya terbaca, tidak bisa ditulis non-Dev) |

- **Tipe tidak diperiksa Rules:** `mulai`, `aktif`, `selesai`, `batch`, `ts` pada anggota dan `ts` pada `pay`/`exp`/`iur`/`ipay`/`iexp`.
  Perilaku aplikasi terhadap tipe yang salah: **BELUM TERVERIFIKASI**.
- **Tidak ditulis aplikasi sekarang, masih dibaca:** `exp.kind = 'kembali'` (mengurangi pembayaran anggota lewat `mid`; `mid` pada
  `exp` ditolak Rules untuk non-Dev, jadi hanya mungkin berasal dari data lama atau tulisan Dev).
- Tabel ini tidak mencakup `akses`, `akun`, `tautMid`, `klaim`, `klaimArsip`, `logPelaku` (lihat `KONTRAK-FRONTEND.md`).

## Bentuk yang diwakili data sintetis

`frontend-test/fixtures/bentuk-room.js`: `baru-bulanan`, `lama-tanpa-pembuat` (7 karakter), `lama-kode-6`, `mingguan-mulai-bulan`,
`kelompok`, `tarif-naik-nonaktif`, `fitur-iuran`, `yatim`, `lengkap` (cara bayar, pengaturan kode, akun menunggu,
`selesai: null`, `batch`, `kat`). Nilai bawaan diuji di tes 44; nilai tidak sah diuji di tes Rules.

Belum terwakili atau belum diketahui: bentuk nyata di produksi (tidak dibaca), data lama di koleksi akar (sudah ditolak Rules).

## Menjalankan

    cd frontend-test && node run.js bentuk-room
    firebase emulators:exec --only firestore --project demo-kaskita "npm --prefix rules-test test"

Rekaman acuan `fixtures/bentuk-room-acuan.json` dibuat dari `main` 6349c8f. Jangan rekam ulang agar tes lulus; rekam ulang hanya
bila perubahan perilaku disengaja dan disetujui.
