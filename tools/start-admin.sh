#!/bin/sh
set -eu
exec node "$(dirname "$0")/launch-admin.mjs" "$@"
