#!/bin/sh
set -eu
version=${1:-}
kind=${2:-self-contained}
case "$version" in ''|*[!a-zA-Z0-9.-]*|.*|*..*) echo 'Usage: sh tools/rollback-offline.sh VERSION [self-contained|preinstalled-preview] [ABSOLUTE_PYTHON_PATH]' >&2; exit 1;; esac
case "$kind" in self-contained|preinstalled-preview) ;; *) echo 'Invalid kit kind' >&2; exit 1;; esac
base=$(CDPATH= cd -- "$(dirname "$0")" && pwd)
if [ -x "$base/../runtime/node/node" ]; then node="$base/../runtime/node/node"; else node=$(command -v node); fi
root=$("$node" "$base/locate-linux-kit.mjs" "$version" "$kind")
if [ -n "${3:-}" ]; then sh "$root/tools/check-offline.sh" --python "$3"; else sh "$root/tools/check-offline.sh"; fi
printf 'Verified package to restore: %s\n' "$root/plugin.tgz"
echo 'Restore through the intended DSH plugin manager; keep template data and backups.'
