#!/usr/bin/env bash
# Menjalankan seluruh naskah db/ berurutan (setelah P1, P14, P16 dimuat).
# Pemakaian: DB_NAME=penjualan DB_USER=postgres SIG_APP_PASSWORD=... ./run_semua.sh
set -euo pipefail
cd "$(dirname "$0")"
DB_NAME="${DB_NAME:-penjualan}"; DB_USER="${DB_USER:-postgres}"
: "${SIG_APP_PASSWORD:?Set SIG_APP_PASSWORD (password peran sig_app)}"
for f in 01_indeks_gist.sql 02_audit_p12.sql 03_objek_spasial.sql; do
  echo ">> $f"; psql -v ON_ERROR_STOP=1 -U "$DB_USER" -d "$DB_NAME" -f "$f"
done
echo ">> 05_peran_aplikasi.sql"
psql -v ON_ERROR_STOP=1 -v sig_app_password="$SIG_APP_PASSWORD" -U "$DB_USER" -d "$DB_NAME" -f 05_peran_aplikasi.sql
