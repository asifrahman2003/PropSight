#!/bin/bash
# File: deploy/start.sh
# Author: Asifur Rahman
# Purpose: Starts gunicorn on localhost, waits until it is healthy, then puts floodGate in front of it on $PORT.

set -euo pipefail
: "${PORT:?PORT must be set (Render sets it)}"

# The same gunicorn settings as before floodGate, bound to localhost only:
# every request now arrives through floodGate.
gunicorn app:app --bind 127.0.0.1:8000 --worker-class gthread --workers 1 --threads 4 --timeout 60 &
gunicorn_pid=$!

# Open the public port only once the API answers, so Render's health check
# never sees floodGate answering 502 for an API that is still starting.
for _ in $(seq 240); do
  if python -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/health', timeout=2)" 2>/dev/null; then
    break
  fi
  if ! kill -0 "$gunicorn_pid" 2>/dev/null; then
    echo "start.sh: gunicorn exited during startup" >&2
    exit 1
  fi
  sleep 0.5
done

floodgate -config /app/deploy/floodgate.yaml &
floodgate_pid=$!

# On SIGTERM (Render stopping the service), stop floodGate first: it stops
# accepting connections and lets in-flight requests, streamed AI answers
# included, finish against gunicorn. Then stop gunicorn.
shutdown() {
  kill -TERM "$floodgate_pid" 2>/dev/null || true
  wait "$floodgate_pid" 2>/dev/null || true
  kill -TERM "$gunicorn_pid" 2>/dev/null || true
  wait "$gunicorn_pid" 2>/dev/null || true
  exit 0
}
trap shutdown TERM INT

# If either process dies on its own, stop the other and exit non-zero, so
# Render restarts the whole service instead of running half of it.
set +e
wait -n "$gunicorn_pid" "$floodgate_pid"
status=$?
echo "start.sh: a process exited unexpectedly (status $status); stopping" >&2
kill -TERM "$floodgate_pid" "$gunicorn_pid" 2>/dev/null
wait
exit "$((status == 0 ? 1 : status))"
