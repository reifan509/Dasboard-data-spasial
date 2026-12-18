package id.ac.polinema.sig_sejahtera_backend.repository;

import java.math.BigDecimal;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

/**
 * Repository tipis: setiap metode HANYA memanggil satu function/view/procedure
 * di PostgreSQL dan mengembalikan JSON hasilnya apa adanya (T-1, T-2).
 * Tidak ada agregasi, perhitungan jarak/luas, atau pembentukan GeoJSON di Java.
 */
@Repository
public class SpasialRepository {

    private final JdbcTemplate jdbc;

    public SpasialRepository(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    private String json(String sql, Object... args) {
        return jdbc.queryForObject(sql, String.class, args);
    }

    /** f_kpi_dasbor -> objek JSON (agregasi di basis data). */
    public String kpi(String dari, String sampai, BigDecimal radius) {
        return json("SELECT f_kpi_dasbor(?::date, ?::date, ?::numeric)::text", dari, sampai, radius);
    }

    /** f_wilayah_geojson -> view v_wilayah_spasial + ST_AsGeoJSON. */
    public String wilayahGeojson(double[] b) {
        return json("SELECT f_wilayah_geojson(?::float8, ?::float8, ?::float8, ?::float8)::text",
                b[0], b[1], b[2], b[3]);
    }

    /** f_peringkat_wilayah -> v_wilayah_spasial (turunan v_dasbor_wilayah). */
    public String peringkatWilayah() {
        return json("SELECT f_peringkat_wilayah()::text");
    }

    public String gudangGeojson() {
        return json("SELECT f_gudang_geojson()::text");
    }

    /** f_zona_gudang -> ST_DWithin(::geography). */
    public String zonaGudang(BigDecimal radius) {
        return json("SELECT f_zona_gudang(?::numeric)::text", radius);
    }

    /** f_titik_geojson -> titik_kirim, && + GiST, klaster bila zum rendah. */
    public String titikGeojson(double[] b, int zum) {
        return json("SELECT f_titik_geojson(?::float8, ?::float8, ?::float8, ?::float8, ?::int)::text",
                b[0], b[1], b[2], b[3], zum);
    }

    /** f_kirim_terdekat_json -> KNN operator <->. */
    public String kirimTerdekat(double lon, double lat, int n) {
        return json("SELECT f_kirim_terdekat_json(?::float8, ?::float8, ?::int)::text", lon, lat, n);
    }

    public String parselGeojson(double[] b) {
        return json("SELECT f_parsel_geojson(?::float8, ?::float8, ?::float8, ?::float8)::text",
                b[0], b[1], b[2], b[3]);
    }

    /** f_info_parsel -> null bila id tidak ada. */
    public String infoParsel(int id) {
        return json("SELECT f_info_parsel(?::int)::text", id);
    }

    /** Satu-satunya jalur tulis: procedure P11-style; trigger tf_audit mencatat perubahannya (T-5). */
    public void ubahNjop(int id, BigDecimal njop, String pengguna) {
        jdbc.update("CALL p_ubah_njop_parsel(?::int, ?::numeric, ?::text)", id, njop, pengguna);
    }

    public String trenBulanan(Integer tahun) {
        return json("SELECT f_tren_bulanan(?::int)::text", tahun);
    }

    public String mutu() {
        return json("SELECT f_mutu_json()::text");
    }

    public void segarkanMutu() {
        jdbc.update("CALL p_segarkan_mutu_data()");
    }

    public String audit(int limit) {
        return json("SELECT f_audit_json(?::int)::text", limit);
    }

    public String kinerja() {
        return json("SELECT f_kinerja_json()::text");
    }
}
