-- ===================================================================
-- OPSIONAL — HANYA bila dataset_arsip_besar_p14.sql ASLI tidak tersedia.
-- Membuat pesanan_arsip tiruan 2.000.000 baris agar dataset_spasial_p16.sql
-- dapat dijalankan. Sebaran wilayah mengikuti header P16
-- (LMJ 40% ... KDR 2%).
--
-- PERINGATAN: angka acuan Lampiran B (6.382; 112.486; Rp2,51 T, dst.)
-- HANYA cocok bila memakai berkas P14 asli dari dosen. Jangan memakai
-- skrip ini untuk laporan kinerja akhir bila berkas asli bisa didapat.
-- Memuat: psql -U postgres -d penjualan -f 00_opsional_pengganti_p14.sql
-- ===================================================================
SET search_path TO penjualan, public;

DROP TABLE IF EXISTS pesanan_arsip CASCADE;
CREATE TABLE pesanan_arsip (
    id_arsip     bigint PRIMARY KEY,
    kode_wilayah char(3) NOT NULL REFERENCES wilayah(kode_wilayah),
    total        numeric(12,2) NOT NULL,
    tgl_pesan    date NOT NULL
);

SELECT setseed(0.14);

INSERT INTO pesanan_arsip (id_arsip, kode_wilayah, total, tgl_pesan)
SELECT n,
       CASE
         WHEN r < 0.40 THEN 'LMJ' WHEN r < 0.58 THEN 'MLG'
         WHEN r < 0.70 THEN 'JBR' WHEN r < 0.80 THEN 'PRB'
         WHEN r < 0.88 THEN 'SBY' WHEN r < 0.94 THEN 'SDA'
         WHEN r < 0.98 THEN 'BWI' ELSE 'KDR' END,
       round((1000000 + random() * 23000000)::numeric, -2),
       DATE '2022-01-01' + (random() * 1460)::int
FROM (SELECT n, random() AS r FROM generate_series(1, 2000000) AS n) s;

ANALYZE pesanan_arsip;
SELECT kode_wilayah, count(*) FROM pesanan_arsip GROUP BY 1 ORDER BY 2 DESC;
