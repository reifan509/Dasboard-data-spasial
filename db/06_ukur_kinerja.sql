-- ===================================================================
-- 06  Pengukuran kinerja (F-12, L-5). Jalankan di psql / pgAdmin sebagai pemilik.
-- Langkah: (1) ukur SEBELUM index  (2) jalankan 01_indeks_gist.sql  (3) ukur SESUDAH.
-- Salin angka "Execution Time" dan "Buffers: shared hit/read" HASIL SENDIRI ke
-- tabel hasil_kinerja. Menyalin angka dari soal/modul = pemalsuan data (§12.5).
-- ===================================================================
SET search_path TO penjualan, public;

-- Mematikan index untuk kondisi "sebelum":
--   DROP INDEX idx_titik_kirim_lokasi_gist, idx_titik_kirim_geog_gist, idx_parsel_batas_gist;
-- lalu buat ulang dengan 01_indeks_gist.sql untuk kondisi "sesudah".

-- Q1  Titik dalam kotak pandang Lumajang (&& + GiST)
EXPLAIN (ANALYZE, BUFFERS)
SELECT count(*) FROM titik_kirim
WHERE  lokasi && ST_MakeEnvelope(113.10, -8.25, 113.35, -8.00, 4326);

-- Q2  Radius 30 km dari gudang pusat (ST_DWithin ::geography, index ekspresi)
EXPLAIN (ANALYZE, BUFFERS)
SELECT count(*) FROM titik_kirim t, gudang g
WHERE  g.id_gudang = 1
AND    ST_DWithin(t.lokasi::geography, g.lokasi::geography, 30000);

-- Q3  5 kiriman terdekat (KNN <-> + GiST)
EXPLAIN (ANALYZE, BUFFERS)
SELECT id_arsip FROM titik_kirim
ORDER  BY lokasi <-> ST_SetSRID(ST_MakePoint(113.2240, -8.1335), 4326) LIMIT 5;

-- Q4  Parsel dalam kotak pandang
EXPLAIN (ANALYZE, BUFFERS)
SELECT count(*) FROM parsel
WHERE  batas && ST_MakeEnvelope(113.14, -8.19, 113.19, -8.15, 4326);

-- Contoh mencatat hasil:
-- INSERT INTO hasil_kinerja (kueri, sebelum_ms, sesudah_ms, buffer_sebelum, buffer_sesudah)
-- VALUES ('Titik dalam kotak pandang (GiST)', <ms sebelum>, <ms sesudah>, <buffer>, <buffer>);
