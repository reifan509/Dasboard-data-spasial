package id.ac.polinema.sig_sejahtera_backend.error;

import java.sql.SQLException;
import java.util.LinkedHashMap;
import java.util.Map;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataAccessException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.server.ResponseStatusException;

/** Pemetaan SQLSTATE -> HTTP sesuai Lampiran A. */
@RestControllerAdvice
public class ApiExceptionHandler {

    private static final Logger log = LoggerFactory.getLogger(ApiExceptionHandler.class);

    @ExceptionHandler(DataAccessException.class)
    public ResponseEntity<Map<String, Object>> basisData(DataAccessException e) {
        SQLException sql = cariSql(e);
        String state = sql == null ? null : sql.getSQLState();
        String pesan = sql == null ? "" : pesanBersih(sql.getMessage());
        if (state != null) {
            switch (state) {
                case "23505": return badan(HttpStatus.CONFLICT, "Data sudah ada (pelanggaran unik)");
                case "23514": return badan(HttpStatus.UNPROCESSABLE_ENTITY, pesan);
                case "P0001": return badan(HttpStatus.BAD_REQUEST, pesan);
                case "42501": return badan(HttpStatus.FORBIDDEN, "Hak akses ditolak");
                default: break;
            }
        }
        // Pesan mentah dicatat di log, TIDAK dikirim ke peramban.
        log.error("Galat basis data (SQLSTATE={}): {}", state, e.getMessage(), e);
        return badan(HttpStatus.INTERNAL_SERVER_ERROR, "Terjadi kesalahan pada server");
    }

    @ExceptionHandler(ResponseStatusException.class)
    public ResponseEntity<Map<String, Object>> status(ResponseStatusException e) {
        HttpStatus s = HttpStatus.valueOf(e.getStatusCode().value());
        return badan(s, e.getReason() == null ? s.getReasonPhrase() : e.getReason());
    }

    @ExceptionHandler(Exception.class)
    public ResponseEntity<Map<String, Object>> lain(Exception e) {
        log.error("Galat tak terduga", e);
        return badan(HttpStatus.INTERNAL_SERVER_ERROR, "Terjadi kesalahan pada server");
    }

    private static SQLException cariSql(Throwable t) {
        while (t != null) {
            if (t instanceof SQLException s) {
                return s;
            }
            t = t.getCause();
        }
        return null;
    }

    /** Buang baris "Where: ..." / konteks PL/pgSQL; sisakan kalimat galat dari RAISE. */
    private static String pesanBersih(String m) {
        if (m == null) {
            return "";
        }
        String baris = m.split("\n")[0];
        return baris.replaceFirst("^ERROR:\\s*", "");
    }

    private static ResponseEntity<Map<String, Object>> badan(HttpStatus s, String pesan) {
        Map<String, Object> b = new LinkedHashMap<>();
        b.put("status", s.value());
        b.put("error", s.getReasonPhrase());
        b.put("pesan", pesan);
        return ResponseEntity.status(s).body(b);
    }
}
