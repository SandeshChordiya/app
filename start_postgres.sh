#!/bin/bash
# Remove stale PID file if postgres is not actually running
if [ -f /app/pgdata/postmaster.pid ]; then
  PID=$(head -1 /app/pgdata/postmaster.pid)
  if ! kill -0 "$PID" 2>/dev/null; then
    rm -f /app/pgdata/postmaster.pid
  fi
fi

exec /usr/lib/postgresql/15/bin/postgres -D /app/pgdata -k /var/run/postgresql
