/* =========================================================
 * login.js · Lembar login lama (sebelumnya BAGIAN 15 di app.js, dipindah pada Tahap E1)
 * Dua fungsi: bukaLogin dan tutupLogin. Dipindah apa adanya (perilaku sama); hanya menyentuh DOM (#lgn, #lgGoogle, #lgErr).
 * Tidak berbagi state dengan app.js. Tetap berupa fungsi global dengan nama lama, dipanggil app.js saat runtime
 * (tidak ada yang dijalankan saat berkas dimuat). Tidak mendeklarasikan "$" karena akan menjadi global baru; memakai document.querySelector langsung.
 * Dimuat dengan <script defer> SEBELUM app.js (seperti iuran.js dan kode.js); app.js memuat ulang halaman sekali bila berkas ini belum ada.
 * Nomor ?v= di index.html, SHELL di sw.js, dan nama cache V dinaikkan bersama app.js.
 * ========================================================= */
function bukaLogin() { document.querySelector('#lgn').hidden = false; document.querySelector('#lgGoogle').focus(); }
function tutupLogin() { document.querySelector('#lgn').hidden = true; document.querySelector('#lgErr').textContent = ''; }
