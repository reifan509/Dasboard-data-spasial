# SIG-Sejahtera — Dashboard Berbasis Data Spasial

Proyek Akhir Basis Data Lanjut · D3 Teknologi Informasi PSDKU Lumajang, Politeknik Negeri Malang.

Prinsip utama: **logika bisnis tinggal di PostgreSQL**. Spring Boot hanya memanggil view/function/procedure dan
meneruskan JSON/GeoJSON hasilnya; Angular hanya menampilkan.

```
Angular + Leaflet  --REST/GeoJSON-->  Spring Boot (JdbcTemplate)  --JDBC-->  PostgreSQL + PostGIS
 (tanpa hitungan bisnis)              (tanpa agregasi/GeoJSON)               (view, function, trigger, GiST)
```

## Struktur
| Folder | Isi |
|---|---|
| `db/` | naskah SQL berurutan (objek baru, index GiST, audit, peran non-superuser, pengukuran kinerja) |
| `backend/sig-sejahtera-backend/` | REST API Spring Boot (13 endpoint Lampiran A + 3 tambahan) |
| `frontend/` | Angular 22 + Leaflet + Chart.js (Layar 1 dan Layar 2) |

## Prasyarat
PostgreSQL 16+ dengan **PostGIS 3.4**, JDK 17+, Node.js 20+ (Maven wrapper `mvnw` sudah ada di backend).

## 1. Basis data (urutan wajib)
Muat dulu naskah dari dosen, **berurutan**: `dataset_penjualan_p1.sql` → naskah objek P10/P11 → `dataset_arsip_besar_p14.sql`
→ `dataset_spasial_p16.sql`. Lalu:

```bash
cd db
export SIG_APP_PASSWORD='password_pilihan_anda'
DB_NAME=penjualan DB_USER=postgres ./run_semua.sh      # menjalankan 01, 02, 03, 05
psql -U postgres -d penjualan -f 99_cek_angka_acuan.sql  # bandingkan dengan Lampiran B
```
Windows tanpa bash: jalankan `01_indeks_gist.sql`, `02_audit_p12.sql`, `03_objek_spasial.sql` dengan `psql -f`, lalu
`psql -v sig_app_password=... -f 05_peran_aplikasi.sql`.

| Berkas | Fungsi |
|---|---|
| `00_opsional_pengganti_p14.sql` | HANYA bila berkas P14 asli tidak ada; angka acuan tidak akan cocok |
| `01_indeks_gist.sql` | GiST pada semua kolom geometri + index ekspresi `::geography` |
| `02_audit_p12.sql` | `audit_log`, `tf_audit`, trigger pada `parsel`, `v_audit_terbaru` |
| `03_objek_spasial.sql` | `v_wilayah_spasial`, `f_info_parsel`, `f_kirim_terdekat`, `f_zona_gudang`, `f_kpi_dasbor`, `f_titik_geojson`, `p_ubah_njop_parsel`, `mv_mutu_data_spasial` + `p_segarkan_mutu_data`, dll. |
| `05_peran_aplikasi.sql` | peran `sig_app` (non-superuser, tanpa hak tabel dasar) |
| `06_ukur_kinerja.sql` | kueri `EXPLAIN (ANALYZE, BUFFERS)` untuk laporan kinerja |
| `99_cek_angka_acuan.sql` | pemeriksaan terhadap angka Lampiran B |

## 2. Backend
```bash
cd backend/sig-sejahtera-backend
export DB_PASSWORD='password_pilihan_anda'      # PowerShell: $env:DB_PASSWORD='...'
./mvnw spring-boot:run                          # http://localhost:8080/api/kpi
```
Variabel lain (opsional): `DB_URL`, `DB_USER` (bawaan `sig_app`), `CORS_ORIGINS`, `PORT`. Lihat `env.contoh`.

## 3. Frontend
```bash
cd frontend
npm install
npm start                                       # http://localhost:4200
```
Alamat backend diatur di `frontend/src/app/api.config.ts`.

## Endpoint → objek basis data
| Endpoint | Objek basis data |
|---|---|
| `GET /api/kpi` | `f_kpi_dasbor` |
| `GET /api/wilayah/geojson?bbox=` | `v_wilayah_spasial` + `ST_AsGeoJSON` |
| `GET /api/wilayah/peringkat` | `v_wilayah_spasial` (menggabungkan `v_dasbor_wilayah`) |
| `GET /api/gudang/zona?radius=` | `f_zona_gudang` → `ST_DWithin(::geography)` |
| `GET /api/titik/geojson?bbox=&zum=` | `f_titik_geojson` → `titik_kirim` + GiST, klaster saat zum < 14 |
| `GET /api/titik/terdekat?lon=&lat=&n=` | `f_kirim_terdekat` (operator `<->`) |
| `GET /api/parsel/geojson?bbox=` | `f_parsel_geojson` → `parsel` + GiST |
| `GET /api/parsel/{id}` | `f_info_parsel` |
| `PATCH /api/parsel/{id}/njop` | `p_ubah_njop_parsel` → trigger `tf_audit` |
| `GET /api/tren/bulanan?tahun=` | `mv_penjualan_bulanan` |
| `GET /api/mutu` · `POST /api/mutu/segarkan` | `mv_mutu_data_spasial` · `p_segarkan_mutu_data` |
| `GET /api/audit?limit=` | `audit_log` (`v_audit_terbaru`) |
| `GET /api/kinerja` | `hasil_kinerja` |
| `GET /api/gudang/geojson` *(tambahan)* | `f_gudang_geojson` |

Pemetaan galat: `23505→409`, `23514→422`, `P0001→400`, `42501→403`, lainnya `500` (pesan mentah hanya di log).

## Catatan penting
* `hasil_kinerja` sengaja kosong: ukur sendiri dengan `06_ukur_kinerja.sql` (soal §12.5 melarang menyalin angka).
* Filter `dari/sampai` pada KPI hanya berlaku untuk "pelanggan aktif" (`pesanan.tgl_pesan`), karena `titik_kirim` tidak punya kolom tanggal.
* Cantumkan pemanfaatan AI pada laporan bagian 8 dan pastikan setiap anggota memahami seluruh kode.
