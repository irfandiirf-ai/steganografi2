# Aplikasi Steganografi Citra (LSB)

Tugas Kelompok 1:

| No | Nama             | NIM        |
|----|------------------|------------|
| 1  | Irfandi Abdillah | 2503015008 |
| 2  | Ramahadi Pratama | 2603019001 |

Aplikasi web untuk menyembunyikan dan membaca kembali pesan teks di dalam gambar dengan metode **Least Significant Bit (LSB)**.

## Fitur

- **Sisipkan pesan (encode)**
  - Mode **1-bit LSB Standar** (`b1,rgb,lsb,xy` + byte `0x00` sebagai penanda akhir). Hasilnya bisa dibaca Zsteg / Aperi'Solve, StegOnline, SteganoCrypt, dan decoder LSB standar lain.
  - Mode **STG1** (1-bit / 2-bit) dengan enkripsi opsional **AES-256-GCM** (kunci diturunkan dengan PBKDF2-SHA256).
  - Menghitung kualitas gambar dengan **MSE** dan **PSNR**.
  - Hasil disimpan sebagai **PNG** (lossless).
- **Ekstrak pesan (decode)**
  - Mengenali format STG1 dan Raw LSB secara otomatis.
  - Menampilkan alur proses langkah demi langkah.
  - Visualisasi: peta piksel yang berisi pesan, zoom piksel, dan tabel bit → byte → huruf.
- **Analisis piksel:** peta perbedaan piksel dan bit-plane LSB.

## Cara Menjalankan

Tidak butuh build. Buka lewat web server lokal (misalnya Laragon):

```
http://localhost/steganografi2
```

> Enkripsi AES-256 memakai Web Crypto API, yang hanya jalan di `localhost` atau HTTPS.

## Struktur File

- `index.html` — tampilan halaman
- `styles.css` — gaya tampilan
- `stego.js` — engine LSB, enkripsi AES, metrik, dan visualisasi
- `app.js` — pengendali antarmuka
