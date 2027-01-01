#!/bin/sh
set -eu
# Refuse to start without a successful signature update/check.
freshclam --config-file=/etc/clamav/freshclam.conf
clamd --config-file=/etc/clamav/clamd.conf &
clam_pid=$!
freshclam --daemon --config-file=/etc/clamav/freshclam.conf &
fresh_pid=$!
node /scanner/scripts/synthetic-scanner.mjs &
gateway_pid=$!
trap 'kill "$clam_pid" "$fresh_pid" "$gateway_pid" 2>/dev/null || true' EXIT
trap 'exit 0' TERM INT
while kill -0 "$clam_pid" && kill -0 "$fresh_pid" && kill -0 "$gateway_pid"; do
  # Stale signatures stop the gateway. A successful redeploy/update is required.
  if ! find /var/lib/clamav -name 'daily.c*d' -mmin -4320 | grep -q .; then
    echo 'Scanner unavailable: signatures older than 72 hours' >&2
    exit 1
  fi
  sleep 30 &
  wait $!
done
exit 1
