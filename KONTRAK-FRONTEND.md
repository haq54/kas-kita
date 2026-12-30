# Kontrak Kaskita: perubahan Rules yang menuntut penyesuaian aplikasi

Status: ditulis dari Rules dan tes yang BELUM dijalankan di emulator. Frontend dan skrip cadangan belum diperiksa
(belum dilampirkan), jadi daftar di bawah adalah apa yang Rules menuntut, bukan apa yang aplikasi sudah lakukan.

## 1. Klaim pembayaran: field `aid`

Dokumen `groups/{k}/klaim/{mid}` wajib memuat field `aid` (string).

- Format: `a-{mid}-{4 sampai 40 karakter dari A-Z a-z 0-9 _ -}`. Contoh: `a-m1-k8f3q2x9`. `{mid}` harus persis ID dokumen klaim.
- Dibuat oleh klien saat klaim dikirim, acak (jangan dipakai ulang antar klaim). Tidak boleh sama dengan ID arsip yang sudah ada.
- Field klaim yang diizinkan sekarang: `mid, uid, jumlah, tgl, ts, status, aid` (tepat itu, tidak boleh ada lain).
- `aid` tidak bisa diubah (klaim tidak bisa di-update).
- Klaim lama tanpa `aid` tidak bisa diputus oleh pengurus (hanya Dev yang bisa menghapusnya). Karena data lama boleh direset, ini tidak perlu migrasi.

## 2. Keputusan klaim (setuju atau tolak): satu batch

Satu `writeBatch` berisi SEMUA operasi berikut, kalau tidak maka ditolak:

1. `delete` `klaim/{mid}/bukti/foto`
2. `delete` `klaim/{mid}`
3. `set` `klaimArsip/{aid}` dengan `aid` = nilai field `aid` pada klaim tadi. Isi tepat:
   `mid, jumlah, tgl, ts, status('disetujui'|'ditolak'), putus(int, milidetik), foto(bool), uid, oleh`
   - `jumlah, tgl, ts, uid` harus SAMA dengan klaim asli. `oleh` = UID pengurus yang memutuskan. `uid` = UID pemilik klaim.
4. Bila `foto: true`: `set` `klaimArsip/{aid}/bukti/foto` (`data` string 101 sampai 800000 karakter, `ts`) di batch yang sama.
   Bila `foto: false`: jangan buat foto arsip.
5. Bila `disetujui`: `set` dokumen `pay` seperti biasa (Rules tidak mewajibkannya, aplikasi yang memastikan).

Aturan lain: pengurus tidak boleh memutuskan klaimnya sendiri (kecuali Host tunggal). Pengurus yang memutuskan harus sudah terhubung.
Menghapus bukti klaim saja, atau klaim saja, atau membuat arsip saja, selalu ditolak.

## 3. Bukti klaim

`klaim/{mid}/bukti/foto` hanya bisa dibuat di batch yang sama dengan pembuatan klaim (klaim belum ada sebelum batch).

## 4. Foto arsip dan retensi 30 hari

- Foto arsip (`klaimArsip/{aid}/bukti/foto`) bisa dihapus pengurus hanya jika sudah lewat 30 hari sejak `putus`,
  ATAU dokumen arsipnya ikut dihapus di batch yang sama, ATAU arsipnya sudah tidak ada.
- Menghapus foto TIDAK menghapus dokumen arsip, dan dokumen arsip tidak bisa diubah. Jadi `foto` tetap `true` walau fotonya sudah
  dihapus: UI harus menampilkan "foto sudah dihapus (retensi)" bila dokumen foto tidak ada, jangan mengandalkan flag `foto`.
- Hapus dokumen arsip: pengurus lain saja (persetujuan silang), kecuali Host tunggal; Dev selalu boleh.
- PENTING: aturan 30 hari hanya mengikat klien yang tunduk pada Rules. Skrip yang memakai Admin SDK atau service account
  MELEWATI Rules; pembatasan 30 hari dan "arsip tetap ada" untuk skrip semacam itu harus ada di kode skripnya sendiri.

## 5. NIM pada persetujuan penautan

Saat pengurus menyetujui ajuan: `nim` di akun harus SAMA PERSIS dengan `nim` di dokumen `members/{mid}` yang dipilih.
- Salah input: pengurus menolak (`status: 'ditolak'`), pengguna mengajukan ulang dengan NIM yang benar
  (`status: 'menunggu'`, boleh dari status `ditolak` atau `perlu-ulang`), lalu pengurus menyetujui.
- Akibat: anggota dengan NIM/Kode Anggota kosong tidak bisa dikaitkan lewat persetujuan, karena ajuan wajib ber-NIM. Ini berlaku untuk catatan Host (Pengelola) (bagian 9); kelompok biasa memakai Kode Anggota seperti individu.
- UI persetujuan sebaiknya memfilter pilihan anggota ke yang NIM-nya cocok, agar pengurus tidak menemui penolakan.

## 6. Dokumen room dan UID pembuat

- `groups/{kode}` kini hanya boleh memuat `nama` dan `dibuat`. Field `pembuat` DITOLAK (create maupun update).
- UID pembuat ada di `groups/{kode}/akses/pembuat` dengan isi `{ uid }`. Hanya pengurus yang boleh membaca; tidak bisa diubah.
- Membuat room: satu batch berisi
  1. `set groups/{kode}` -> `{ nama, dibuat }`
  2. `set groups/{kode}/akses/pembuat` -> `{ uid: <UID sendiri> }`
  3. `set groups/{kode}/akses/roles` -> `{ <UID sendiri>: 'host', label: {...} }`
  Email harus terverifikasi.
- Kode aplikasi yang membaca `groups/{kode}.pembuat` harus dihapus atau diganti: pengguna belum terverifikasi tidak akan melihatnya.
- Data room lama yang masih memuat `pembuat` tidak lolos update (data lama boleh direset).

## 7. Host pembuat menautkan dirinya

Satu batch berisi: `set members/{mid}` (anggota baru; ID belum ada), `set akun/{uid}` (`terverifikasi`, `mid`, `oleh` = UID sendiri),
dan `set tautMid/{mid}`. NIM anggota baru harus sama dengan NIM akun. Dokumen `akses/roles` harus sudah ada sebelum batch ini.
Host tidak bisa menautkan dirinya ke anggota yang sudah ada.

## 8. Penghapusan room (Dev)

Menghapus `groups/{kode}` tidak menghapus subkoleksinya. Gunakan penghapusan rekursif di luar Rules:
`firebase firestore:delete groups/KODE -r` (CLI) atau `recursiveDelete()` Admin SDK. Jangan pakai `--all-collections`
karena akan menghapus koleksi `audit`.

## 9. Room kelompok: catatan Host (Pengelola)

Perubahan hanya di frontend (PR #3); Rules tidak berubah.
- Room bertipe kelompok: dokumen anggota Host dibuat dalam batch pembuatan room (aturan bagian 7 tetap berlaku), tetapi isinya
  `{ nama, nim: '', mulai, aktif: false, selesai: '0000-00', ts }` tanpa `jumlah`. Penanda pengelola = `aktif === false` dan `selesai === '0000-00'`.
  `selesai` sebelum `mulai` berarti tidak ada periode tagihan, sehingga tagihan dan kurang selalu 0.
- Room individu: Host tetap anggota aktif seperti sebelumnya.
- Catatan pengelola dikecualikan dari: jumlah anggota, ringkasan/tunggakan, CSV (status "Host (Pengelola)"), statistik Dev,
  Isi kode kosong, Salin daftar kode, peringatan dobel saat impor, dan klaim bayar (akun yang tertaut ke catatan ini tidak dianggap anggota pembayar).
- Tidak bisa diaktifkan, dihapus, atau diberi jumlah orang dari UI. Akun Host tetap tertaut lewat `akun/{uid}` dan `tautMid/{mid}`.
- Anggota di room kelompok = kelompok; yang tertaut ke tiap kelompok adalah pengurus kelompok itu di room lain (Kode Anggota dipakai seperti individu).
- Room kelompok lama tidak dimigrasi; dibuat ulang.

## 10. Operasi pencatatan idempoten (kas masuk, pemasukan lain, pengeluaran, bayar iuran, keluar iuran)

Perubahan hanya di frontend; Rules dan skema tidak berubah.
- Satu klik Simpan = satu `opId` (32 hex acak). ID dokumen: data `p-` (pay), `x-` (exp, masuk dan keluar), `ip-` (ipay), `ix-` (iexp) + opId; log `l-` + opId;
  audit Dev `a-` + opId. Semuanya dalam satu batch. Isi (termasuk `ts` dan teks log) dibekukan bersama opId; klik berikutnya selalu opId baru,
  jadi dua transaksi sah yang isinya sama tetap tercatat terpisah. Data lama ber-ID acak tidak berubah dan tetap terbaca.
- Konteks operasi disimpan di localStorage (`kk-op:{KODE}:{uid}:{opId}`) dan dibaca kembali SEBELUM commit; bila gagal, tidak ada yang ditulis.
  Maksimal 20 operasi aktif per akun dan room; yang lebih dari 30 hari ditandai kedaluwarsa dan tidak dihapus otomatis. localStorage bukan mesin retry:
  antrean tulis offline tetap milik Firestore Persistence, dan aplikasi tidak pernah mengirim ulang sendiri (hanya atas ketukan "Kirim ulang").
- Status dari dokumen data (pemantau `onSnapshot` dengan metadata) dan pembacaan sumber SERVER: terkonfirmasi (ada, `hasPendingWrites=false`, `fromCache=false`),
  menunggu server (ada + `hasPendingWrites`), belum bisa diperiksa (cache saja, offline, atau galat izin), aman dikirim ulang (server: data dan log tidak ada),
  pernah tercatat lalu dihapus (server: data tidak ada, log ada; tidak dikirim ulang). Dokumen di cache tidak pernah dianggap konfirmasi.
- Log hanya boleh dibuat (Rules): batch kedua dengan ID log yang sama ditolak seluruhnya, jadi pengiriman ulang tidak bisa menggandakan transaksi;
  penolakan setelah commit diperiksa ke server dan, bila data sudah ada, dianggap sukses.
- Risiko residual yang diterima: `hapusData` mengizinkan Dev menghapus `log`. Bila Dev menghapus data dan log dari operasi yang belum terkonfirmasi,
  operasi itu tampak "aman dikirim ulang". Tidak berlaku untuk Host dan Bendahara. Dicatat di `rules-test` tanpa mengubah Rules.

## 11. Atribusi pelaku riwayat (`logPelaku`)
- `log` boleh membawa `srv` (wajib sama dengan jam server). `logPelaku/{ID log}` = `{ uid, peran, srv, mid?, nama? }`, hanya-buat.
- Rules menerima atribusi hanya bila log-nya milik penulis, punya `srv`, berumur di bawah 5 menit, `peran` sama dengan `akses/roles`,
  dan `mid`/`nama` (berdua atau tidak sama sekali) sama dengan tautan akun dan daftar anggota.
- Aplikasi menulisnya **terpisah**, dan **baru sesudah server mengonfirmasi log-nya** (janji commit selesai; untuk lima operasi idempoten juga saat
  dokumen datanya terlihat dari server, termasuk sesudah aplikasi dimulai ulang). Jangan mengirimnya berbarengan dengan batch utama. Penolakannya diabaikan: transaksi tidak gagal dan tidak dikirim ulang. Tanpa atribusi yang sah, tampilan menulis "peran tidak tercatat".
- Arti atribusi: peran dan nama **saat tercatat di server**. Ini bukan jaminan peran saat aktivitas dilakukan, terutama untuk catatan offline
  (jam aktivitas berasal dari perangkat; server baru melihat tulisan saat tersambung).
- Konsekuensi: bila aplikasi ditutup sebelum konfirmasi, catatan di luar lima operasi idempoten (ubah, hapus, pengaturan, anggota) tetap
  tersimpan tetapi tanpa atribusi.
- Snapshot `{ uid, peran, mid?, nama? }` diambil saat tombol pertama ditekan. Untuk lima operasi idempoten ia disimpan bersama entri operasi di perangkat
  dan dipakai apa adanya saat kirim ulang. Entri tanpa snapshot tidak diatribusikan. Bila jabatan atau nama sudah berubah, Rules menolaknya.
- Pemeriksaan Rules: sekali per pembukaan aplikasi, hanya perangkat pengurus, kueri `logPelaku` 1 dokumen yang dilepas setelah server menjawab.
  Hanya bila berhasil, aplikasi mengirim `srv` dan `logPelaku`. Ditolak = tidak dicoba lagi sampai aplikasi dibuka ulang. Jangan mengembalikan Rules
  ke versi lama selagi ada perangkat yang antreannya belum terkirim.
- Tampilan: atribusi diambil **berdasarkan ID log yang ditampilkan** (maksimal 100), bukan menurut urutan `srv`, dalam kueri `in` berisi maksimal
  30 ID, saat Laporan dibuka. ID yang sudah dilanggani tidak diminta ulang; log tanpa `srv` dan log Dev dilewati.
- Siklus hidup langganan: tetap hidup saat pindah tab; dilepas bila semua ID-nya keluar dari riwayat yang ditampilkan; paling banyak 8 kueri
  aktif (lewat itu, yang tidak penuh digabung dan dibaca ulang). Ganti akun atau room memuat ulang halaman.
- Batasan yang diterima: `nama` adalah nama di daftar anggota (pengurus bisa mengubahnya, termasuk namanya sendiri); dalam 5 menit sesudah log diterima server,
  pemiliknya masih bisa menambahkan atribusi (dengan peran yang berlaku saat itu); Dev bisa menghapus. Atribusi tidak ikut cadangan room.

## 12. Aturan struktur data (roadmap A1)

Field baru harus opsional dengan nilai bawaan, dan Rules harus menerimanya **sebelum** aplikasi menulisnya. Jangan mengubah arti
field lama; tidak ada migrasi paksa. Rincian dan data uji: `docs/a1/aturan-struktur.md`.
