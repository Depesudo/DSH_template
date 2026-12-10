#!/bin/sh
# Explicit profile path, dry-run by default. No DSH or pnpm invocation.
set -eu
base=$(CDPATH= cd -- "$(dirname "$0")" && pwd)
if [ -x "$base/../runtime/node/node" ]; then node="$base/../runtime/node/node"; else node=$(command -v node); fi
exec "$node" "$base/repair-profile-source.mjs" "$@"
