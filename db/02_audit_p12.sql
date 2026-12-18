-- ===================================================================
-- 02  Jejak audit (P12): audit_log + tf_audit + trigger pada parsel.
-- Bila Anda sudah punya audit_log/tf_audit dari kunci P12 asli, JANGAN
-- jalankan berkas ini; cukup pastikan trigger terpasang pada parsel
-- dan view v_audit_terbaru (bagian akhir) dibuat.
-- ===================================================================
SET search_path TO penjualan, public;

CREATE TABLE IF NOT EXISTS audit_log (
    id_audit       bigserial   PRIMARY KEY,
    waktu          timestamptz NOT NULL DEFAULT now(),
    tabel          text        NOT NULL,
    aksi           text        NOT NULL,           -- INSERT / UPDATE / DELETE
    kunci          text,                           -- nilai primary key baris
    kolom_berubah  jsonb,                          -- {"kolom": {"lama": .., "baru": ..}}
    oleh           text        NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_audit_log_waktu ON audit_log (waktu DESC);

-- Argumen trigger 0 = nama kolom primary key.
CREATE OR REPLACE FUNCTION tf_audit() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
    v_lama   jsonb := CASE WHEN TG_OP = 'INSERT' THEN '{}'::jsonb ELSE to_jsonb(OLD) END;
    v_baru   jsonb := CASE WHEN TG_OP = 'DELETE' THEN '{}'::jsonb ELSE to_jsonb(NEW) END;
    v_diff   jsonb := '{}'::jsonb;
    v_kolom  text;
    v_pengguna text := coalesce(nullif(current_setting('app.pengguna', true), ''), session_user);
BEGIN
    FOR v_kolom IN SELECT jsonb_object_keys(v_lama || v_baru) LOOP
        IF (v_lama -> v_kolom) IS DISTINCT FROM (v_baru -> v_kolom) THEN
            v_diff := v_diff || jsonb_build_object(
                v_kolom, jsonb_build_object('lama', v_lama -> v_kolom, 'baru', v_baru -> v_kolom));
        END IF;
    END LOOP;

    IF TG_OP = 'UPDATE' AND v_diff = '{}'::jsonb THEN
        RETURN NEW;                                  -- tidak ada perubahan nilai
    END IF;

    INSERT INTO audit_log (tabel, aksi, kunci, kolom_berubah, oleh)
    VALUES (TG_TABLE_NAME, TG_OP,
            CASE WHEN TG_OP = 'DELETE' THEN v_lama ->> TG_ARGV[0] ELSE v_baru ->> TG_ARGV[0] END,
            v_diff, v_pengguna);
    RETURN COALESCE(NEW, OLD);
END $$;

DROP TRIGGER IF EXISTS trg_audit_parsel ON parsel;
CREATE TRIGGER trg_audit_parsel
    AFTER INSERT OR UPDATE OR DELETE ON parsel
    FOR EACH ROW EXECUTE FUNCTION tf_audit('id_parsel');

CREATE OR REPLACE VIEW v_audit_terbaru AS
    SELECT id_audit, waktu, tabel, aksi, kunci, kolom_berubah, oleh
    FROM   audit_log
    ORDER  BY waktu DESC, id_audit DESC;
