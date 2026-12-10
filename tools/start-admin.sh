#!/bin/sh
set -eu
base=$(CDPATH= cd -- "$(dirname "$0")" && pwd)
if [ -x "$base/../runtime/node/node" ]; then node="$base/../runtime/node/node"; else node=$(command -v node); fi
exec "$node" "$base/launch-admin.mjs" "$@"
