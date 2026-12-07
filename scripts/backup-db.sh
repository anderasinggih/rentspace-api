set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
ENV_FILE="$ROOT_DIR/.env"
BACKUP_DIR="$ROOT_DIR/storage/backups"
RETENTION_DAYS="${BACKUP_RETENTION_DAYS:-14}"

if [ ! -f "$ENV_FILE" ]; then
  echo "File .env tidak ditemukan di $ENV_FILE" >&2
  exit 1
fi

DATABASE_URL="$(node -e '
const fs = require("node:fs");
const lines = fs.readFileSync(process.argv[1], "utf8").split(/\r?\n/);
for (const line of lines) {
  const m = line.match(/^\s*DATABASE_URL\s*=\s*(.*)\s*$/);
  if (m) {
    console.log(m[1].replace(/^["'\'']|["'\'']$/g, ""));
    break;
  }
}
' "$ENV_FILE")"

if [ -z "$DATABASE_URL" ]; then
  echo "DATABASE_URL kosong di .env" >&2
  exit 1
fi

eval "$(node -e '
const u = new URL(process.argv[1]);
const q = (v) => JSON.stringify(decodeURIComponent(v || ""));
console.log("DB_HOST=" + q(u.hostname || "127.0.0.1"));
console.log("DB_PORT=" + q(u.port || "3306"));
console.log("DB_USER=" + q(u.username || "root"));
console.log("DB_PASS=" + q(u.password || ""));
console.log("DB_NAME=" + q(u.pathname.replace(/^\//, "")));
' "$DATABASE_URL")"

mkdir -p "$BACKUP_DIR"
STAMP="$(date +"%Y%m%d-%H%M%S")"
OUT_FILE="$BACKUP_DIR/${DB_NAME}-${STAMP}.sql.gz"

if [ -n "$DB_PASS" ]; then
  MYSQL_PWD="$DB_PASS" mysqldump -h "$DB_HOST" -P "$DB_PORT" -u "$DB_USER" --single-transaction --routines --triggers "$DB_NAME" | gzip -9 > "$OUT_FILE"
else
  mysqldump -h "$DB_HOST" -P "$DB_PORT" -u "$DB_USER" --single-transaction --routines --triggers "$DB_NAME" | gzip -9 > "$OUT_FILE"
fi

find "$BACKUP_DIR" -type f -name "*.sql.gz" -mtime +"$RETENTION_DAYS" -delete
echo "Backup tersimpan: $OUT_FILE"
