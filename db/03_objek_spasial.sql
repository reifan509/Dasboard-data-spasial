-- ===================================================================
-- 03  Objek baru proyek: view spasial, function peta, KNN, info parsel,
--     zona layanan, KPI, procedure penulisan NJOP, matview mutu data.
-- Semua logika bisnis/agregasi/GeoJSON ada DI SINI, bukan di Java (T-1, T-2).
-- Fungsi bertanda SECURITY DEFINER agar peran aplikasi non-superuser
-- (05_peran_aplikasi.sql) tidak perlu hak SELECT pada tabel dasar (T-7).
-- ===================================================================
SET search_path TO penjualan, public;

-- ---------- 1. View spasial: v_dasbor_wilayah  x  wilayah_geom ------
-- Nama/ kode wilayah dibaca lewat to_jsonb() agar view tetap terbentuk
-- walau nama kolom di tabel 'wilayah' berbeda; kolom v_dasbor_wilayah
-- dibawa utuh sebagai jsonb 'dasbor' (disambung lewat kode_wilayah).
-- Omzet/kirim/peringkat/kategori dihitung di sini dari titik_kirim.
CREATE OR REPLACE VIEW v_wilayah_spasial AS
WITH agregat AS (
    SELECT kode_wilayah, count(*) AS kirim, sum(total) AS omzet
    FROM   titik_kirim GROUP BY kode_wilayah
), nasional AS (
    SELECT nullif(sum(omzet), 0) AS total FROM agregat
)
SELECT  g.kode_wilayah,
        coalesce(to_jsonb(w) ->> 'nama_wilayah', to_jsonb(w) ->> 'nama', g.kode_wilayah) AS nama_wilayah,
        coalesce(a.kirim, 0)                                   AS kirim,
        coalesce(a.omzet, 0)                                   AS omzet,
        round(100.0 * coalesce(a.omzet, 0) / n.total, 1)       AS persen_nasional,
        rank() OVER (ORDER BY coalesce(a.omzet, 0) DESC)       AS peringkat,
        CASE WHEN coalesce(a.omzet, 0) >= 300e9 THEN 'Pasar utama'
             WHEN coalesce(a.omzet, 0) >= 150e9 THEN 'Berkembang'
             ELSE 'Pasar kecil' END                            AS kategori_pasar,
        dj.j                                                   AS dasbor,
        ST_X(g.pusat) AS lon, ST_Y(g.pusat) AS lat,
        g.batas,
        ST_AsGeoJSON(g.batas, 6)::jsonb                        AS batas_geojson
FROM    wilayah_geom g
JOIN    wilayah w ON w.kode_wilayah = g.kode_wilayah
LEFT JOIN agregat a ON a.kode_wilayah = g.kode_wilayah
CROSS JOIN nasional n
LEFT JOIN LATERAL (
    SELECT to_jsonb(d) AS j FROM v_dasbor_wilayah d
    WHERE  to_jsonb(d) ->> 'kode_wilayah' = g.kode_wilayah::text LIMIT 1
) dj ON true;

-- ---------- 2. GeoJSON wilayah (F-2) --------------------------------
-- Filter bbox dilakukan SETELAH rank() dihitung, sehingga peringkat tetap benar.
CREATE OR REPLACE FUNCTION f_wilayah_geojson(minx float8, miny float8, maxx float8, maxy float8)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = penjualan, public AS $$
    SELECT jsonb_build_object('type', 'FeatureCollection', 'features', coalesce(jsonb_agg(
        jsonb_build_object('type', 'Feature', 'geometry', v.batas_geojson,
            'properties', jsonb_build_object(
                'kode_wilayah', v.kode_wilayah, 'nama_wilayah', v.nama_wilayah,
                'kirim', v.kirim, 'omzet', v.omzet, 'persen_nasional', v.persen_nasional,
                'peringkat', v.peringkat, 'kategori_pasar', v.kategori_pasar,
                'lon', v.lon, 'lat', v.lat))), '[]'::jsonb))
    FROM v_wilayah_spasial v
    WHERE v.batas && ST_MakeEnvelope(minx, miny, maxx, maxy, 4326);
$$;

-- ---------- 3. Peringkat wilayah (F-4) ------------------------------
CREATE OR REPLACE FUNCTION f_peringkat_wilayah()
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = penjualan, public AS $$
    SELECT coalesce(jsonb_agg(jsonb_build_object(
        'kode_wilayah', kode_wilayah, 'nama_wilayah', nama_wilayah, 'kirim', kirim,
        'omzet', omzet, 'persen_nasional', persen_nasional, 'peringkat', peringkat,
        'kategori_pasar', kategori_pasar, 'dasbor', dasbor) ORDER BY peringkat, kode_wilayah), '[]'::jsonb)
    FROM v_wilayah_spasial;
$$;

-- ---------- 4. Gudang (lapisan peta) --------------------------------
CREATE OR REPLACE FUNCTION f_gudang_geojson()
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = penjualan, public AS $$
    SELECT jsonb_build_object('type', 'FeatureCollection', 'features', coalesce(jsonb_agg(
        jsonb_build_object('type', 'Feature', 'geometry', ST_AsGeoJSON(lokasi, 6)::jsonb,
            'properties', jsonb_build_object('id_gudang', id_gudang, 'nama_gudang', nama_gudang))), '[]'::jsonb))
    FROM gudang;
$$;

-- ---------- 5. KPI (F-1) --------------------------------------------
-- p_dari/p_sampai hanya menyaring "pelanggan aktif" (pesanan.tgl_pesan):
-- tabel titik_kirim tidak memiliki kolom tanggal.
CREATE OR REPLACE FUNCTION f_kpi_dasbor(p_dari date DEFAULT NULL, p_sampai date DEFAULT NULL,
                                         p_radius numeric DEFAULT 15000)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = penjualan, public AS $$
    WITH k AS (
        SELECT (SELECT count(*) FROM titik_kirim) AS kiriman,
               (SELECT count(*) FROM titik_kirim t
                 WHERE NOT EXISTS (SELECT 1 FROM gudang g
                     WHERE ST_DWithin(t.lokasi::geography, g.lokasi::geography, p_radius))) AS luar
    )
    SELECT jsonb_build_object(
        'omzet',               (SELECT coalesce(sum(total), 0) FROM titik_kirim),
        'kiriman',             k.kiriman,
        'jumlah_wilayah',      (SELECT count(*) FROM wilayah_geom),
        'jumlah_gudang',       (SELECT count(*) FROM gudang),
        'pelanggan_aktif',     (SELECT count(DISTINCT id_pelanggan) FROM pesanan
                                 WHERE status <> 'batal'
                                   AND (p_dari   IS NULL OR tgl_pesan >= p_dari)
                                   AND (p_sampai IS NULL OR tgl_pesan <= p_sampai)),
        'pelanggan_terdaftar', (SELECT count(*) FROM pelanggan),
        'radius_m',            p_radius,
        'luar_jangkauan',      k.luar,
        'persen_luar_jangkauan', round(100.0 * k.luar / nullif(k.kiriman, 0), 1),
        'anomali_lokasi',      (SELECT count(*) FROM titik_kirim t
                                 JOIN wilayah_geom w ON w.kode_wilayah = t.kode_wilayah
                                 WHERE NOT ST_Contains(w.batas, t.lokasi)))
    FROM k;
$$;

-- ---------- 6. Zona layanan gudang (F-5) ----------------------------
CREATE OR REPLACE FUNCTION f_zona_gudang(p_radius numeric DEFAULT 15000)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = penjualan, public AS $$
BEGIN
    IF p_radius IS NULL OR p_radius < 5000 OR p_radius > 30000 THEN
        RAISE EXCEPTION 'Radius harus antara 5000 dan 30000 meter (diterima: %)', p_radius;
    END IF;
    RETURN jsonb_build_object(
        'radius_m', p_radius,
        'gudang', (SELECT coalesce(jsonb_agg(to_jsonb(x) ORDER BY x.id_gudang), '[]'::jsonb) FROM (
                      SELECT g.id_gudang, g.nama_gudang,
                             count(t.id_arsip) AS kirim, coalesce(sum(t.total), 0) AS omzet
                      FROM gudang g
                      LEFT JOIN titik_kirim t
                             ON ST_DWithin(t.lokasi::geography, g.lokasi::geography, p_radius)
                      GROUP BY g.id_gudang, g.nama_gudang) x),
        'tak_terlayani', (SELECT jsonb_build_object('kirim', count(*), 'omzet', coalesce(sum(t.total), 0))
                          FROM titik_kirim t
                          WHERE NOT EXISTS (SELECT 1 FROM gudang g
                                WHERE ST_DWithin(t.lokasi::geography, g.lokasi::geography, p_radius))),
        'zona', (SELECT jsonb_build_object('type', 'FeatureCollection', 'features', coalesce(jsonb_agg(
                    jsonb_build_object('type', 'Feature',
                        'geometry', ST_AsGeoJSON(ST_Buffer(g.lokasi::geography, p_radius)::geometry, 6)::jsonb,
                        'properties', jsonb_build_object('nama_gudang', g.nama_gudang))), '[]'::jsonb))
                 FROM gudang g));
END $$;

-- ---------- 7. Titik kirim per bbox + klaster (F-3, P-2) ------------
-- zum < 14 : dikelompokkan per sel kisi (ST_SnapToGrid) -> tidak pernah mengirim titik mentah.
-- zum >= 14: titik asli, maksimal 3000 per permintaan.
CREATE OR REPLACE FUNCTION f_titik_geojson(minx float8, miny float8, maxx float8, maxy float8, zum int)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = penjualan, public AS $$
DECLARE
    v_env  geometry := ST_MakeEnvelope(minx, miny, maxx, maxy, 4326);
    v_sel  float8   := 84.0 / power(2, greatest(least(zum, 20), 0));   -- ~ 60 px per sel
    v_fitur jsonb;
    v_mode text;
BEGIN
    IF zum >= 14 THEN
        v_mode := 'titik';
        SELECT coalesce(jsonb_agg(jsonb_build_object('type', 'Feature',
                   'geometry', ST_AsGeoJSON(t.lokasi, 6)::jsonb,
                   'properties', jsonb_build_object('id_arsip', t.id_arsip,
                                 'kode_wilayah', t.kode_wilayah, 'total', t.total))), '[]'::jsonb)
          INTO v_fitur
          FROM (SELECT * FROM titik_kirim WHERE lokasi && v_env LIMIT 3000) t;
    ELSE
        v_mode := 'klaster';
        SELECT coalesce(jsonb_agg(jsonb_build_object('type', 'Feature',
                   'geometry', ST_AsGeoJSON(c.pusat, 6)::jsonb,
                   'properties', jsonb_build_object('klaster', true, 'jumlah', c.jumlah, 'omzet', c.omzet))), '[]'::jsonb)
          INTO v_fitur
          FROM (SELECT count(*) AS jumlah, sum(total) AS omzet, ST_Centroid(ST_Collect(lokasi)) AS pusat
                FROM titik_kirim WHERE lokasi && v_env
                GROUP BY ST_SnapToGrid(lokasi, v_sel)
                LIMIT 2000) c;
    END IF;
    RETURN jsonb_build_object('type', 'FeatureCollection', 'mode', v_mode, 'zum', zum, 'features', v_fitur);
END $$;

-- ---------- 8. Parsel per bbox (F-8) --------------------------------
CREATE OR REPLACE FUNCTION f_parsel_geojson(minx float8, miny float8, maxx float8, maxy float8)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = penjualan, public AS $$
    SELECT jsonb_build_object('type', 'FeatureCollection', 'features', coalesce(jsonb_agg(
        jsonb_build_object('type', 'Feature', 'geometry', ST_AsGeoJSON(p.batas, 6)::jsonb,
            'properties', jsonb_build_object('id_parsel', p.id_parsel, 'nop', p.nop,
                                             'njop_per_m2', p.njop_per_m2))), '[]'::jsonb))
    FROM (SELECT * FROM parsel
          WHERE batas && ST_MakeEnvelope(minx, miny, maxx, maxy, 4326) LIMIT 6000) p;
$$;

-- ---------- 9. f_info_parsel (F-9) ----------------------------------
CREATE OR REPLACE FUNCTION f_info_parsel(p_id int)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = penjualan, public AS $$
    SELECT jsonb_build_object(
        'id_parsel',      p.id_parsel,
        'nop',            p.nop,
        'pemilik',        coalesce(to_jsonb(pl) ->> 'nama_pelanggan', to_jsonb(pl) ->> 'nama'),
        'luas_m2',        round(ST_Area(p.batas::geography)::numeric, 2),
        'njop_per_m2',    p.njop_per_m2,
        'total_njop',     round(ST_Area(p.batas::geography)::numeric * p.njop_per_m2, 2),
        'centroid_lon',   round(ST_X(ST_Centroid(p.batas))::numeric, 5),
        'centroid_lat',   round(ST_Y(ST_Centroid(p.batas))::numeric, 5),
        'gudang_terdekat', gd.nama_gudang,
        'jarak_gudang_m', round(gd.jarak::numeric, 1))
    FROM parsel p
    LEFT JOIN pelanggan pl ON pl.id_pelanggan = p.id_pelanggan
    LEFT JOIN LATERAL (
        SELECT g.nama_gudang, ST_Distance(ST_Centroid(p.batas)::geography, g.lokasi::geography) AS jarak
        FROM gudang g ORDER BY jarak LIMIT 1) gd ON true
    WHERE p.id_parsel = p_id;
$$;

-- ---------- 10. KNN (F-7) -------------------------------------------
-- Urutan memakai operator <-> (dibantu GiST); jarak yang ditampilkan dihitung ::geography (meter).
CREATE OR REPLACE FUNCTION f_kirim_terdekat(p_lon float8, p_lat float8, p_n int DEFAULT 5)
RETURNS TABLE (id_arsip bigint, kode_wilayah char(3), total numeric, jarak_m numeric, lon float8, lat float8)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = penjualan, public AS $$
    SELECT t.id_arsip, t.kode_wilayah, t.total,
           round(ST_Distance(t.lokasi::geography,
                             ST_SetSRID(ST_MakePoint(p_lon, p_lat), 4326)::geography)::numeric, 1),
           ST_X(t.lokasi), ST_Y(t.lokasi)
    FROM   titik_kirim t
    ORDER  BY t.lokasi <-> ST_SetSRID(ST_MakePoint(p_lon, p_lat), 4326)
    LIMIT  greatest(1, least(p_n, 50));
$$;

CREATE OR REPLACE FUNCTION f_kirim_terdekat_json(p_lon float8, p_lat float8, p_n int DEFAULT 5)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = penjualan, public AS $$
    SELECT coalesce(jsonb_agg(to_jsonb(k)), '[]'::jsonb) FROM f_kirim_terdekat(p_lon, p_lat, p_n) k;
$$;

-- ---------- 11. Satu-satunya jalur menulis NJOP (T-5) ---------------
CREATE OR REPLACE PROCEDURE p_ubah_njop_parsel(p_id int, p_njop numeric, p_pengguna text DEFAULT NULL)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = penjualan, public AS $$
BEGIN
    IF p_njop IS NULL OR p_njop <= 0 OR p_njop >= 1e10 THEN
        RAISE EXCEPTION 'NJOP per m2 harus > 0 dan < 10 miliar (diterima: %)', p_njop
              USING ERRCODE = '23514';
    END IF;
    PERFORM set_config('app.pengguna', coalesce(nullif(p_pengguna, ''), 'aplikasi'), true);
    UPDATE parsel SET njop_per_m2 = p_njop WHERE id_parsel = p_id;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Parsel % tidak ditemukan', p_id;     -- P0001
    END IF;
END $$;

-- ---------- 12. Matview mutu data spasial (F-10) --------------------
DROP MATERIALIZED VIEW IF EXISTS mv_mutu_data_spasial;
CREATE MATERIALIZED VIEW mv_mutu_data_spasial AS
SELECT 1 AS urutan, 'geometri_tidak_sah'::text AS kode, 'Geometri parsel tidak sah'::text AS indikator,
       count(*)::bigint AS jumlah, 'kritis'::text AS tingkat, NULL::text AS rincian,
       now() AS disegarkan_pada
FROM parsel WHERE NOT ST_IsValid(batas)
UNION ALL
SELECT 2, 'parsel_tanpa_pemilik', 'Parsel tanpa pemilik', count(*), 'peringatan', NULL, now()
FROM parsel WHERE id_pelanggan IS NULL
UNION ALL
SELECT 3, 'batas_tumpang_tindih', 'Batas wilayah tumpang tindih', count(*),
       'peringatan',
       string_agg(a.kode_wilayah || '-' || b.kode_wilayah || ' '
                  || round((ST_Area(ST_Intersection(a.batas, b.batas)::geography) / 1e6)::numeric, 1) || ' km2',
                  '; ' ORDER BY a.kode_wilayah, b.kode_wilayah),
       now()
FROM wilayah_geom a JOIN wilayah_geom b
  ON a.kode_wilayah < b.kode_wilayah AND ST_Overlaps(a.batas, b.batas)
UNION ALL
SELECT 4, 'titik_luar_wilayah', 'Titik di luar batas wilayahnya', count(*), 'kritis', NULL, now()
FROM titik_kirim t JOIN wilayah_geom w ON w.kode_wilayah = t.kode_wilayah
WHERE NOT ST_Contains(w.batas, t.lokasi);

CREATE UNIQUE INDEX uq_mv_mutu_kode ON mv_mutu_data_spasial (kode);

CREATE OR REPLACE PROCEDURE p_segarkan_mutu_data()
LANGUAGE plpgsql SECURITY DEFINER SET search_path = penjualan, public AS $$
BEGIN
    REFRESH MATERIALIZED VIEW mv_mutu_data_spasial;
END $$;

-- ---------- 13. Tabel hasil pengukuran kinerja (F-12, /api/kinerja) --
-- SENGAJA KOSONG. Isi dengan hasil EXPLAIN (ANALYZE, BUFFERS) milik
-- kelompok sendiri lewat 06_ukur_kinerja.sql (§12 soal: dilarang menyalin angka).
CREATE TABLE IF NOT EXISTS hasil_kinerja (
    id_ukur        serial PRIMARY KEY,
    kueri          text    NOT NULL,
    sebelum_ms     numeric(12,3),
    sesudah_ms     numeric(12,3),
    buffer_sebelum bigint,
    buffer_sesudah bigint,
    rencana_sebelum text,
    rencana_sesudah text,
    dicatat_pada   timestamptz NOT NULL DEFAULT now()
);

-- ---------- 14. Pembaca JSON generik untuk endpoint sederhana -------
CREATE OR REPLACE FUNCTION f_mutu_json() RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = penjualan, public AS $$
    SELECT coalesce(jsonb_agg(to_jsonb(m) ORDER BY m.urutan), '[]'::jsonb) FROM mv_mutu_data_spasial m;
$$;

CREATE OR REPLACE FUNCTION f_audit_json(p_limit int DEFAULT 20) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = penjualan, public AS $$
    SELECT coalesce(jsonb_agg(to_jsonb(a)), '[]'::jsonb)
    FROM (SELECT * FROM v_audit_terbaru LIMIT greatest(1, least(p_limit, 200))) a;
$$;

CREATE OR REPLACE FUNCTION f_kinerja_json() RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = penjualan, public AS $$
    SELECT coalesce(jsonb_agg(to_jsonb(k) ORDER BY k.id_ukur), '[]'::jsonb) FROM hasil_kinerja k;
$$;

-- mv_penjualan_bulanan milik P10: kolom tidak diketahui kelompok ini saat
-- skrip ditulis, maka baris dikembalikan utuh (to_jsonb). Penyaringan
-- tahun memakai kolom 'bulan' (atau 'periode'/'bln'); sesuaikan bila berbeda.
CREATE OR REPLACE FUNCTION f_tren_bulanan(p_tahun int DEFAULT NULL) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = penjualan, public AS $$
    SELECT coalesce(jsonb_agg(m.j), '[]'::jsonb)
    FROM (SELECT to_jsonb(x) AS j FROM mv_penjualan_bulanan x) m
    WHERE p_tahun IS NULL
       OR substr(coalesce(m.j ->> 'bulan', m.j ->> 'periode', m.j ->> 'bln', ''), 1, 4) = p_tahun::text;
$$;
