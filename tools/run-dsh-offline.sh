#!/bin/sh
# Launch a user-selected compatible host with a process-local pnpm shim.
set -eu
base=$(CDPATH= cd -- "$(dirname "$0")" && pwd)
kit=$(CDPATH= cd -- "$base/.." && pwd)
launcher=${1:-}
case "$launcher" in /*) ;; *) echo 'Usage: sh tools/run-dsh-offline.sh ABSOLUTE_DSH_LAUNCHER [HOST_ARGS...]' >&2; exit 1;; esac
[ -f "$launcher" ] && [ -x "$launcher" ] || { echo 'Selected DSH launcher is not executable' >&2; exit 1; }
shift
[ -x "$kit/runtime/bin/pnpm" ] || { echo 'This helper requires the complete Linux kit' >&2; exit 1; }
"$kit/runtime/node/node" "$base/verify-kit.mjs"
PATH="$kit/runtime/bin:$PATH"; export PATH
export npm_config_offline=true npm_config_registry=http://127.0.0.1:9/ npm_config_fetch_retries=0 npm_config_audit=false npm_config_fund=false COREPACK_ENABLE_NETWORK=0
# No system PATH, host launcher, profile or existing process is modified.
exec "$launcher" "$@"
