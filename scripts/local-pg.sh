#!/usr/bin/env bash
# Local PostgreSQL 18 + pgvector helper for machines without Docker.
#
#   scripts/local-pg.sh init|start|stop|status|psql
#
# Binaries live in ~/.local/opt/rexyl-pg/usr, data in ~/.local/share/rexyl-pgdata.
# That prefix is populated rootlessly from Ubuntu's postgresql-18,
# postgresql-client-18, postgresql-18-pgvector and libpq5 packages.
# Override with REXYL_PG_PREFIX, REXYL_PG_DATA, REXYL_PG_PORT.
set -euo pipefail

PREFIX="${REXYL_PG_PREFIX:-$HOME/.local/opt/rexyl-pg}"
BINDIR="$PREFIX/usr/lib/postgresql/18/bin"
DATA="${REXYL_PG_DATA:-$HOME/.local/share/rexyl-pgdata}"
PORT="${REXYL_PG_PORT:-5432}"
LOG="${REXYL_PG_LOG:-$DATA/postgres.log}"
export PATH="$BINDIR:$PATH"
export LD_LIBRARY_PATH="$PREFIX/lib${LD_LIBRARY_PATH:+:$LD_LIBRARY_PATH}"
export PGPASSWORD="${PGPASSWORD:-rexyl}"

if [ ! -x "$BINDIR/postgres" ]; then
  echo "PostgreSQL is not installed at $BINDIR." >&2
  exit 1
fi

cmd="${1:-status}"
case "$cmd" in
  init)
    if [ -d "$DATA" ]; then
      echo "Data directory already exists: $DATA"
      exit 0
    fi
    mkdir -p "$(dirname "$DATA")"
    pwfile="$(mktemp)"
    printf 'rexyl\n' > "$pwfile"
    initdb -D "$DATA" -U rexyl --pwfile="$pwfile" \
      --auth-local=trust --auth-host=scram-sha-256 >/dev/null
    rm -f "$pwfile"
    cat >> "$DATA/postgresql.conf" <<EOF
listen_addresses = '127.0.0.1'
port = $PORT
unix_socket_directories = '/tmp'
EOF
    echo "Initialised $DATA on 127.0.0.1:$PORT (role rexyl)."
    ;;
  start)
    if [ ! -d "$DATA" ]; then
      "$0" init
    fi
    if pg_ctl -D "$DATA" status >/dev/null 2>&1; then
      echo "PostgreSQL is already running on 127.0.0.1:$PORT."
    else
      pg_ctl -D "$DATA" -l "$LOG" -w start
    fi
    if ! psql -h 127.0.0.1 -p "$PORT" -U rexyl -d postgres -tAc \
      "select 1 from pg_database where datname = 'rexyl'" | grep -q 1; then
      createdb -h 127.0.0.1 -p "$PORT" -U rexyl rexyl
      echo "Created database rexyl."
    fi
    ;;
  stop)
    pg_ctl -D "$DATA" -m fast -w stop
    ;;
  status)
    pg_ctl -D "$DATA" status
    ;;
  psql)
    shift
    exec psql -h 127.0.0.1 -p "$PORT" -U rexyl -d rexyl "$@"
    ;;
  *)
    echo "Usage: $0 {init|start|stop|status|psql}" >&2
    exit 2
    ;;
esac
