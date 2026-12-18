package id.ac.polinema.sig_sejahtera_backend.service;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.format.DateTimeParseException;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import id.ac.polinema.sig_sejahtera_backend.repository.SpasialRepository;

/** Hanya memvalidasi masukan HTTP lalu menyalurkan ke repository. Tidak ada logika bisnis. */
@Service
public class DashboardService {

    private final SpasialRepository repo;

    public DashboardService(SpasialRepository repo) {
        this.repo = repo;
    }

    // ---------- validasi masukan ----------
    private static ResponseStatusException salah(String pesan) {
        return new ResponseStatusException(HttpStatus.BAD_REQUEST, pesan);
    }

    /** bbox = "minLon,minLat,maxLon,maxLat" (wajib untuk endpoint peta, T-3). */
    static double[] bbox(String s) {
        if (s == null || s.isBlank()) {
            throw salah("Parameter bbox wajib: minLon,minLat,maxLon,maxLat");
        }
        String[] p = s.split(",");
        if (p.length != 4) {
            throw salah("Format bbox: minLon,minLat,maxLon,maxLat");
        }
        double[] b = new double[4];
        try {
            for (int i = 0; i < 4; i++) {
                b[i] = Double.parseDouble(p[i].trim());
            }
        } catch (NumberFormatException e) {
            throw salah("bbox harus berisi angka");
        }
        if (b[0] < -180 || b[2] > 180 || b[1] < -90 || b[3] > 90 || b[0] >= b[2] || b[1] >= b[3]) {
            throw salah("bbox di luar jangkauan atau min >= max");
        }
        return b;
    }

    private static String tanggal(String s) {
        if (s == null || s.isBlank()) {
            return null;
        }
        try {
            return LocalDate.parse(s).toString();
        } catch (DateTimeParseException e) {
            throw salah("Tanggal harus berformat yyyy-MM-dd: " + s);
        }
    }

    // ---------- use case ----------
    public String kpi(String dari, String sampai, BigDecimal radius) {
        return repo.kpi(tanggal(dari), tanggal(sampai), radius);
    }

    public String wilayahGeojson(String bbox) {
        return repo.wilayahGeojson(bbox(bbox));
    }

    public String peringkat() {
        return repo.peringkatWilayah();
    }

    public String gudangGeojson() {
        return repo.gudangGeojson();
    }

    public String zona(BigDecimal radius) {
        return repo.zonaGudang(radius);
    }

    public String titikGeojson(String bbox, int zum) {
        if (zum < 0 || zum > 22) {
            throw salah("zum harus 0..22");
        }
        return repo.titikGeojson(bbox(bbox), zum);
    }

    public String terdekat(double lon, double lat, int n) {
        if (lon < -180 || lon > 180 || lat < -90 || lat > 90) {
            throw salah("lon/lat di luar jangkauan");
        }
        return repo.kirimTerdekat(lon, lat, n);
    }

    public String parselGeojson(String bbox) {
        return repo.parselGeojson(bbox(bbox));
    }

    public String infoParsel(int id) {
        String hasil = repo.infoParsel(id);
        if (hasil == null) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Parsel " + id + " tidak ditemukan");
        }
        return hasil;
    }

    public String ubahNjop(int id, Object nilai, String pengguna) {
        BigDecimal njop;
        try {
            njop = new BigDecimal(String.valueOf(nilai));
        } catch (NumberFormatException e) {
            throw salah("njop_per_m2 harus berupa angka");
        }
        infoParsel(id);                       // 404 bila tidak ada
        repo.ubahNjop(id, njop, pengguna);    // procedure -> trigger tf_audit
        return infoParsel(id);
    }

    public String tren(Integer tahun) {
        return repo.trenBulanan(tahun);
    }

    public String mutu() {
        return repo.mutu();
    }

    public String segarkanMutu() {
        repo.segarkanMutu();
        return repo.mutu();
    }

    public String audit(int limit) {
        return repo.audit(limit);
    }

    public String kinerja() {
        return repo.kinerja();
    }
}
