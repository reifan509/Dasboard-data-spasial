package id.ac.polinema.sig_sejahtera_backend.controller;

import java.math.BigDecimal;
import java.util.Map;

import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import id.ac.polinema.sig_sejahtera_backend.service.DashboardService;

/**
 * Kontrak API Lampiran A. Seluruh respons adalah JSON/GeoJSON yang dibangun
 * oleh PostgreSQL (String dikirim apa adanya).
 */
@RestController
@RequestMapping(path = "/api", produces = MediaType.APPLICATION_JSON_VALUE)
public class DashboardController {

    private final DashboardService svc;

    public DashboardController(DashboardService svc) {
        this.svc = svc;
    }

    @GetMapping("/kpi")                                   // f_kpi_dasbor
    public String kpi(@RequestParam(required = false) String dari,
                      @RequestParam(required = false) String sampai,
                      @RequestParam(defaultValue = "15000") BigDecimal radius) {
        return svc.kpi(dari, sampai, radius);
    }

    @GetMapping("/wilayah/geojson")                       // v_wilayah_spasial + ST_AsGeoJSON
    public String wilayahGeojson(@RequestParam String bbox) {
        return svc.wilayahGeojson(bbox);
    }

    @GetMapping("/wilayah/peringkat")                     // v_wilayah_spasial / v_dasbor_wilayah
    public String peringkat(@RequestParam(required = false) String dari,
                            @RequestParam(required = false) String sampai) {
        return svc.peringkat();
    }

    @GetMapping("/gudang/geojson")
    public String gudangGeojson() {
        return svc.gudangGeojson();
    }

    @GetMapping("/gudang/zona")                           // ST_DWithin(::geography)
    public String zona(@RequestParam(defaultValue = "15000") BigDecimal radius) {
        return svc.zona(radius);
    }

    @GetMapping("/titik/geojson")                         // titik_kirim + GiST
    public String titik(@RequestParam String bbox, @RequestParam(defaultValue = "10") int zum) {
        return svc.titikGeojson(bbox, zum);
    }

    @GetMapping("/titik/terdekat")                        // f_kirim_terdekat (KNN <->)
    public String terdekat(@RequestParam double lon, @RequestParam double lat,
                           @RequestParam(defaultValue = "5") int n) {
        return svc.terdekat(lon, lat, n);
    }

    @GetMapping("/parsel/geojson")                        // parsel + GiST
    public String parselGeojson(@RequestParam String bbox) {
        return svc.parselGeojson(bbox);
    }

    @GetMapping("/parsel/{id}")                           // f_info_parsel
    public String infoParsel(@PathVariable int id) {
        return svc.infoParsel(id);
    }

    @PatchMapping(path = "/parsel/{id}/njop", consumes = MediaType.APPLICATION_JSON_VALUE)
    public String ubahNjop(@PathVariable int id, @RequestBody Map<String, Object> badan,
                           @RequestHeader(name = "X-Pengguna", required = false) String pengguna) {
        return svc.ubahNjop(id, badan.get("njop_per_m2"), pengguna);   // p_ubah_njop_parsel -> tf_audit
    }

    @GetMapping("/tren/bulanan")                          // mv_penjualan_bulanan
    public String tren(@RequestParam(required = false) Integer tahun) {
        return svc.tren(tahun);
    }

    @GetMapping("/mutu")                                  // mv_mutu_data_spasial
    public String mutu() {
        return svc.mutu();
    }

    @PostMapping("/mutu/segarkan")                        // p_segarkan_mutu_data
    public String segarkanMutu() {
        return svc.segarkanMutu();
    }

    @GetMapping("/audit")                                 // audit_log (via v_audit_terbaru)
    public String audit(@RequestParam(defaultValue = "20") int limit) {
        return svc.audit(limit);
    }

    @GetMapping("/kinerja")                               // hasil_kinerja
    public String kinerja() {
        return svc.kinerja();
    }
}
