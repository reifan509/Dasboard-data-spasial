-- ===================================================================
-- 99  Pemeriksaan terhadap "Angka acuan" Lampiran B.
-- Cocok HANYA bila dataset P14 & P16 asli dari dosen yang dipakai.
-- ===================================================================
SET search_path TO penjualan, public;
SELECT 'omzet titik_kirim (Rp2,51 T)'            AS besaran, sum(total)::text AS nilai FROM titik_kirim
UNION ALL SELECT 'kiriman <= 15 km Gudang Pusat (51.581)',
       count(*)::text FROM titik_kirim t, gudang g
       WHERE g.id_gudang = 1 AND ST_DWithin(t.lokasi::geography, g.lokasi::geography, 15000)
UNION ALL SELECT 'kiriman tak terlayani 15 km (112.486)',
       (f_zona_gudang(15000) -> 'tak_terlayani' ->> 'kirim')
UNION ALL SELECT 'titik di luar batas wilayah (6.382)',
       (SELECT jumlah::text FROM mv_mutu_data_spasial WHERE kode = 'titik_luar_wilayah')
UNION ALL SELECT 'batas tumpang tindih (2 pasang)',
       (SELECT jumlah::text FROM mv_mutu_data_spasial WHERE kode = 'batas_tumpang_tindih')
UNION ALL SELECT 'total NJOP semua parsel (Rp54,40 T)',
       sum(ST_Area(batas::geography) * njop_per_m2)::text FROM parsel
UNION ALL SELECT 'luas rata-rata parsel (9.871,95 m2)', avg(ST_Area(batas::geography))::text FROM parsel
UNION ALL SELECT 'jarak Lumajang-Malang (67.752,75 m)',
       ST_Distance(a.pusat::geography, b.pusat::geography)::text
       FROM wilayah_geom a, wilayah_geom b WHERE a.kode_wilayah = 'LMJ' AND b.kode_wilayah = 'MLG';
