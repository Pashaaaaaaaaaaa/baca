# Baca K01 — runbook pasca-akses (Langkah B8–B10)

> **Status:** panduan untuk dijalankan setelah akses STB/VM dan akun Cloudflare bersama diberikan. Saat ini belum ada deployment eksternal yang diizinkan. Jangan menyalin token, password, atau API key ke dokumen, terminal yang direkam, tiket, chat, atau Git.

## Sebelum mulai

- Pastikan ada persetujuan pemilik akun Cloudflare dan akses server target, jendela kerja, operator pendamping, serta kontak rollback.
- Pastikan image/build yang akan dipasang sudah ditinjau dan repo target memiliki versi rilis yang disepakati.
- Siapkan `.env` hanya di server target dengan izin file terbatas. Gunakan nilai rahasia yang diterbitkan melalui kanal resmi; jangan pernah menampilkan atau menempel nilainya di terminal/log. Jangan mengganti `.env` yang sudah ada secara membabi buta.
- Pastikan DNS/hostname `baca.stei.fun` memang dialokasikan untuk tugas ini dan tidak sedang digunakan layanan lain.

## Langkah 8 — Cloudflare Tunnel

1. Masuk dengan akun bersama hanya setelah mendapat izin. Di `one.dash.cloudflare.com`, buka **Networks → Tunnels**. Jangan mengubah tunnel, DNS, kebijakan, atau konfigurasi milik tim lain. Hindari menyimpan kredensial akun di browser/perangkat bersama.
2. Buat tunnel bernama `k01-baca`. Pilih metode Docker/token yang disetujui. Salin token hanya pada saat ditampilkan dan masukkan langsung ke `backend/.env` pada server target sebagai `TUNNEL_TOKEN` (file lokal yang diabaikan Git, dengan akses terbatas). Jangan menaruhnya pada command line yang terekam, dokumen, screenshot, atau shell history.
3. Tambahkan **Public hostname** dengan nilai berikut:

   | Field | Nilai |
   | --- | --- |
   | Subdomain | `baca` |
   | Domain | `stei.fun` |
   | Path | kosong |
   | Service type / URL | `HTTP` / `gateway:80` |

   Hasilnya satu tingkat subdomain, `https://baca.stei.fun`, yang diteruskan ke gateway dalam jaringan Docker. Jangan arahkan hostname ke PostgreSQL, port database, Docker/API admin, atau port internal lain. Jangan membuka port database di firewall atau memublikasikannya ke host.
4. Simpan konfigurasi, pastikan route hanya untuk hostname tersebut, lalu logout dari akun bersama setelah selesai. Catat waktu, operator, dan hasil tanpa mencatat token.

## Langkah 9 — jalankan dan verifikasi layanan

Di server target, masuk ke repo/rilis yang disetujui. Pastikan variabel wajib tersedia di `backend/.env` tanpa mencetak isi file, lalu dari direktori `backend`:

```sh
docker compose config --quiet
docker compose up -d --build
docker compose ps
docker compose logs --since=10m --no-color tunnel
docker stats --no-stream
free -h
```

Compose menjalankan `database`, `core-service`, `gateway`, dan `tunnel`; database tetap pada jaringan internal tanpa pemetaan port host. Tunnel harus menunjukkan koneksi aktif/healthy dan tidak Down/Inactive. Bila gagal, periksa status container, DNS/jaringan keluar, dan konfigurasi tanpa menampilkan token. `docker compose logs tunnel | tail -3` dapat dipakai untuk pemeriksaan singkat, tetapi jangan menyalin baris yang mungkin berisi informasi sensitif ke laporan.

### Pemeriksaan HTTPS publik

Jalankan dari mesin yang memiliki `curl.exe` (PowerShell/Windows). Di shell Linux/macOS, gunakan `curl` dengan opsi yang sama. Jangan gunakan `-k`/`--insecure`; validasi TLS harus berhasil.

```powershell
$base = 'https://baca.stei.fun/api'
curl.exe --fail-with-body --silent --show-error --include "$base/health"
```

Harus menghasilkan respons kesehatan sukses (HTTP 200) dan sertifikat HTTPS valid. HTTP 502 berarti tunnel/gateway/upstream belum siap; jangan menganggap deployment berhasil.

Jalankan smoke test endpoint aplikasi hanya pada deployment uji/isolasi yang disetujui. Skrip membuat akun dan anak sintetis `example.invalid`, lalu memeriksa autentikasi, kepemilikan anak, endpoint inti, dan `429`. Skrip juga memanggil endpoint mitra; backend uji harus memakai key uji yang sama dengan variabel proses `BACA_TEST_PARTNER_API_KEY`. Nilai default skrip hanyalah dummy dokumentasi dan tidak akan cocok dengan key deployment. Sediakan key uji melalui mekanisme environment/secret yang aman, jangan ketikkan nilainya sebagai argumen atau simpan ke history. Jangan jalankan skrip penuh terhadap layanan produksi atau data pengguna.

```powershell
$env:BACA_API_BASE_URL = 'https://baca.stei.fun/api'
node .\backend\scripts\smoke-test.cjs
Remove-Item Env:BACA_API_BASE_URL
```

Ekspektasi meliputi `GET /health` (200), register/login sintetis, `GET/POST /children`, `GET /path/{childId}/next`, `GET /library`, `GET /quiz/next`, `POST /quiz/answer`, `POST /practice/reading`, `GET /progress/{childId}`, uji tanpa JWT dan akses child lintas akun (401/404), `GET /partner/progress-summary` (200 agregat dengan key uji dan 401 untuk key dummy invalid), serta rate limit login (429). Jika key uji belum tersedia, jangan jalankan keseluruhan script; lakukan pemeriksaan lain yang tidak membutuhkan kredensial mitra dan tandai pemeriksaan partner belum terverifikasi. Jangan gunakan key produksi untuk smoke test.

Uji burst edge `429` memakai skrip berikut hanya pada environment uji terisolasi dan setelah pemilik layanan menyetujui beban 60 request konkuren ke `/health`:

```powershell
$env:BACA_API_BASE_URL = 'https://baca.stei.fun/api'
node .\backend\scripts\gateway-rate-smoke.cjs
Remove-Item Env:BACA_API_BASE_URL
```

Jangan jalankan burst pada produksi. Bila hanya verifikasi produksi yang tersedia, gunakan pemeriksaan pasif dari `RateLimit-*` atau bukti uji yang dilakukan di staging; jangan sengaja membanjiri hostname publik demi memperoleh 429.

Untuk diagnosis tanpa kredensial, bandingkan `curl.exe --include https://baca.stei.fun/api/health` dengan gateway lokal di server (`curl --include http://127.0.0.1:8080/api/health`). Jangan menjalankan burst tambahan terhadap layanan publik di luar pemeriksaan rate-limit yang disetujui. Rekam waktu, status HTTP, request ID, versi rilis, status tunnel/container, serta pemakaian resource; sensor data identitas dan rahasia.

### Kriteria lulus / rollback

- Compose config valid; keempat layanan berstatus berjalan/healthy; database tidak memiliki published port.
- Tunnel aktif; HTTPS dan sertifikat valid; `/api/health` sukses; tidak ada 502 pada health maupun smoke test.
- Smoke test menunjukkan respons sesuai ekspektasi termasuk 401/404/429 dan pemeriksaan mitra sesuai konfigurasi uji.
- Resource berada di bawah batas Compose (core 256 MiB/0.50 CPU, database 256 MiB/0.50 CPU, gateway 64 MiB/0.25 CPU, tunnel 128 MiB/0.25 CPU) dan host menyisakan kapasitas memadai.

Jika gagal, hentikan validasi publik, simpan bukti operasional yang sudah disensor, beri tahu operator/pemilik layanan, dan gunakan prosedur rollback yang disepakati. Jangan menghapus volume database atau mengganti DNS/tunnel secara spontan.

## Langkah 10 — API Registry kelas

Di API Registry kelas K01, buat atau perbarui satu entri layanan dengan nilai berikut. Jangan menandai aktif/healthy sebelum seluruh kriteria Langkah 9 terpenuhi.

| Field | Nilai |
| --- | --- |
| Nama layanan | `baca` |
| Kelas | `K01` |
| Tema | `Education` |
| Base URL | `https://baca.stei.fun/api` (hostname publik: `https://baca.stei.fun`) |
| Kontrak API | tautan repo `backend/api/openapi.yaml` atau URL dokumentasi repo yang dapat dibaca kelas |
| Autentikasi | JWT Bearer untuk endpoint aplikasi; `X-API-Key` untuk ringkasan agregat mitra. Jangan isi kolom credential dengan nilai nyata. |
| Status | `Pending access` sebelum deployment; setelah verifikasi, perbarui ke status operasional yang sesuai dan cantumkan tanggal/waktu verifikasi. |
| Catatan keamanan | Hanya data progres agregat untuk mitra; jangan cantumkan token, API key, password, data anak, atau data pribadi. |

Tautkan juga dokumentasi autentikasi/rate limiting [`api-security-rate-limiting.md`](api-security-rate-limiting.md). Isi status akhir, tanggal, versi rilis, hasil pemeriksaan HTTPS/health/rate limit, dan kontak operator sesuai format registry. Jangan mengunggah `.env`, log mentah, payload berisi data pribadi, atau screenshot yang menampilkan rahasia.

## Catatan penyelesaian

- [ ] Langkah 8 selesai; tunnel/hostname benar, token hanya tersimpan pada `.env` server, logout dilakukan.
- [ ] Langkah 9 selesai; Compose, container/resource, health HTTPS, endpoint, autentikasi, akses child, partner, dan 429 terverifikasi.
- [ ] Langkah 10 selesai; registry K01 diperbarui tanpa memasukkan kredensial.
- [ ] Catatan verifikasi disimpan dengan data sensitif disensor; pemilik layanan diberi tahu.
