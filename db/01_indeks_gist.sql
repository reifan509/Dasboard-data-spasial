-- ===================================================================
-- 01  Spatial index GiST pada SEMUA kolom geometri yang disaring
--     (syarat objek baru no. 5 dan ketentuan T-3).
-- Prasyarat: dataset_spasial_p16.sql sudah dimuat.
-- ===================================================================
SET search_path TO penjualan, public;

CREATE INDEX IF NOT EXISTS idx_titik_kirim_lokasi_gist   ON titik_kirim  USING gist (lokasi);
CREATE INDEX IF NOT EXISTS idx_parsel_batas_gist         ON parsel       USING gist (batas);
CREATE INDEX IF NOT EXISTS idx_wilayah_geom_batas_gist   ON wilayah_geom USING gist (batas);
CREATE INDEX IF NOT EXISTS idx_gudang_lokasi_gist        ON gudang       USING gist (lokasi);

-- Index EKSPRESI ::geography, dipakai ST_DWithin(lokasi::geography, ...)
-- (zona layanan F-5 dan KPI "di luar jangkauan"). Tanpa index ini,
-- kueri yang memakai ::geography tidak dapat memakai index geometry di atas.
CREATE INDEX IF NOT EXISTS idx_titik_kirim_geog_gist ON titik_kirim USING gist ((lokasi::geography));
CREATE INDEX IF NOT EXISTS idx_gudang_geog_gist      ON gudang      USING gist ((lokasi::geography));

-- Pendukung agregasi per wilayah
CREATE INDEX IF NOT EXISTS idx_titik_kirim_wilayah ON titik_kirim (kode_wilayah);

ANALYZE titik_kirim; ANALYZE parsel; ANALYZE wilayah_geom; ANALYZE gudang;
