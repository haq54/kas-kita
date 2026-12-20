# Uji integrasi SDK asli — skenario "server menerima, respons hilang"

Status: tahap 1 (skenario inti). Disetujui Project Owner; PR terpisah (`uji-integrasi-sdk`). Tidak mengubah kode produksi, Rules produksi, skema, auth, maupun mekanisme idempotensi.

## Tujuan
Membuktikan dengan Firebase SDK **asli 10.12.2** dan **Firestore Emulator + Auth Emulator** (Rules produksi dimuat) bahwa bila transaksi sudah disimpan server tetapi konfirmasinya tidak sampai ke browser, aplikasi merekonsiliasi tanpa mencatat ulang.

Label bukti: [K] dari kode, [S] stub, [F] SDK/emulator asli. Tes ini menghasilkan bukti [F] hanya untuk Chromium; Safari iOS / Chrome Android tetap di luar cakupan.

## Struktur file yang ditambahkan
| Berkas | Isi |
|---|---|
| `integrasi-test/RANCANGAN.md` | dokumen ini |
| `integrasi-test/package.json` | `firebase@10.12.2` (tepat), `@firebase/rules-unit-testing`, `playwright` |
| `integrasi-test/harness.js` | server statis, penyaji SDK dari npm, tambalan emulator, pemblokir jaringan luar, proxy pemutus respons, seed/baca server |
| `integrasi-test/respons-hilang.test.js` | satu skenario inti + bukti pemutusan |
| `.github/workflows/integrasi-test.yml` | CI: emulator (firestore+auth) + Chromium |
| `firebase.json` | +1 entri emulator `auth` (port 9099); tidak menyentuh `firestore.rules` |

## Cara kerja
1. **SDK asli**: `page.route` mengganti tiga skrip gstatic `10.12.2` dengan berkas dari `node_modules/firebase`. Versi lain tidak dirouting dan gagal keras.
2. **Emulator tanpa mengubah `app.js`**: tambalan ditempel di akhir `firebase-auth-compat.js`; ia membungkus `initializeApp` (projectId dipaksa `demo-kaskita`, kunci palsu), `firebase.firestore()` (`useEmulator` ke proxy) dan `firebase.auth()` (`useEmulator` + masuk dengan akun uji `uBen`). Juga menghitung pemanggilan `batch().commit()` aplikasi.
3. **Isolasi dari produksi**: semua permintaan selain 127.0.0.1/localhost di-abort dan dicatat; tes gagal bila ada yang menuju domain Firebase/Google. Tidak ada kunci produksi di tes.
4. **Pemutusan respons**: proxy HTTP di depan emulator Firestore. Saluran WebChannel `/Write/channel` (jalur konfirmasi tulis) ditahan saat "dipersenjatai"; Listen tidak disentuh.
5. **Bukti urutan** (semua harus benar, jika tidak tes dinyatakan *tidak terbukti*, bukan lulus):
   a. dokumen transaksi dan log sudah ada di emulator (dibaca dengan akses admin) **sebelum** pemutusan;
   b. proxy menahan > 0 byte respons pada saluran Write (ada konfirmasi yang benar-benar dicegat);
   c. saat pemutusan, entri operasi aplikasi masih ada (belum menerima konfirmasi).
6. **Kriteria lulus**: tepat 1 dokumen `pay` dan 1 `log` untuk transaksi uji di server; aplikasi memanggil `commit()` tepat sekali untuk transaksi itu; entri operasi akhirnya selesai (status sukses hasil rekonsiliasi), tanpa pesan gagal.

## Urutan pengerjaan
1. Commit dokumen ini.
2. Harness + `firebase.json` + workflow + tes inti; verifikasi lewat CI (maks. ~8 iterasi untuk kegagalan proxy; bila tak deterministik: berhenti dan lapor beserta alternatif).
3. Laporan; tahap 2 (reload + IndexedDB) hanya setelah tahap 1 stabil dan atas persetujuan.

## Batas pembuktian C6 (POST setelah pemutusan)
C6 hanya membuktikan bahwa setelah saluran Write diputus, SDK membuka kembali saluran dan **POST baru teramati** di proxy. POST itu dapat berupa handshake pembukaan ulang stream; isi/payload tidak diperiksa, sehingga **replay mutation oleh SDK tidak diklaim**. Yang dibuktikan secara independen adalah hasil akhir di server (C1, C2: tepat 1 dokumen + 1 log) dan jumlah `commit()` aplikasi (C3). Proxy sengaja tidak diperumit untuk membuktikan replay.

## Tahap 2 — reload dan IndexedDB (setelah tahap 1 digabung, PR #13)
Berkas baru: `reload-indexeddb.test.js`. Harness: proxy mendapat mode `blokir` (saluran Write ditutup sementara; hanya dipakai tahap 2), dan `bersihkanPengguna` (agar kedua berkas uji dapat memakai uid yang sama). Tes tahap 1 tidak diubah.

Skenario: bukti B1–B4 yang sama (server simpan -> konfirmasi dicegat -> belum ada konfirmasi -> putus), tetapi saluran Write **tetap ditutup**, lalu halaman di-**reload** saat mutation masih tertunda di IndexedDB. Setelah reload saluran dibuka.
- D1 mutation tertunda tersimpan di IndexedDB sebelum reload (store `mutations`, 1 entri).
- D2 setelah reload (Write ditutup): server tetap 1 dokumen + 1 log, entri operasi aplikasi (localStorage) masih ada.
- D3 mutation masih ada di IndexedDB setelah reload.
- D4 setelah Write dibuka: aplikasi menyelesaikan operasi (opPulihkan/rekonsiliasi), kartu kosong.
- D5 hasil akhir: tepat 1 dokumen transaksi uji dan log `l-<opId>` terikat opId, total log 2.
- D6 halaman setelah reload tidak memanggil `commit()` sama sekali (aplikasi tidak mengirim ulang otomatis; hanya SDK Persistence yang boleh).
- D7 IndexedDB akhirnya tanpa mutation tertunda.
Batas: Chromium + emulator saja; percobaan kirim SDK setelah reload hanya dicatat (INFO), replay mutation tidak diklaim; waktu reconnect SDK bukan bagian assertion.
