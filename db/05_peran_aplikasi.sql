-- ===================================================================
-- 05  Peran non-superuser untuk aplikasi (T-7).
-- Peran ini TIDAK punya hak pada tabel dasar. Ia hanya boleh:
--   * membaca view / materialized view,
--   * menjalankan function & procedure (yang SECURITY DEFINER).
-- Jalankan sebagai superuser:
--   psql -U postgres -d penjualan -v sig_app_password='RAHASIA_ANDA' -f 05_peran_aplikasi.sql
-- (password diberikan lewat variabel psql, tidak ditulis di berkas)
-- ===================================================================
SET search_path TO penjualan, public;

DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'sig_app') THEN
        CREATE ROLE sig_app LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE;
    END IF;
END $$;
ALTER ROLE sig_app PASSWORD :'sig_app_password';

REVOKE ALL ON SCHEMA penjualan FROM PUBLIC;
GRANT  CONNECT ON DATABASE penjualan TO sig_app;
GRANT  USAGE   ON SCHEMA penjualan, public TO sig_app;

REVOKE ALL ON ALL TABLES IN SCHEMA penjualan FROM sig_app;
GRANT SELECT ON v_wilayah_spasial, v_audit_terbaru, mv_mutu_data_spasial TO sig_app;
GRANT SELECT ON v_dasbor_wilayah, v_rekap_wilayah, v_kinerja_pegawai, v_pelanggan_publik,
                mv_penjualan_bulanan TO sig_app;

GRANT EXECUTE ON FUNCTION
    f_wilayah_geojson(float8, float8, float8, float8),
    f_peringkat_wilayah(), f_gudang_geojson(),
    f_kpi_dasbor(date, date, numeric), f_zona_gudang(numeric),
    f_titik_geojson(float8, float8, float8, float8, int),
    f_parsel_geojson(float8, float8, float8, float8),
    f_info_parsel(int), f_kirim_terdekat_json(float8, float8, int),
    f_mutu_json(), f_audit_json(int), f_kinerja_json(), f_tren_bulanan(int)
TO sig_app;
GRANT EXECUTE ON PROCEDURE p_ubah_njop_parsel(int, numeric, text), p_segarkan_mutu_data() TO sig_app;
-- Operator spasial (<->, &&) dipakai di dalam function SECURITY DEFINER, jadi tidak
-- perlu hak tambahan. Peran ini juga tidak dapat DROP/ALTER apa pun.
