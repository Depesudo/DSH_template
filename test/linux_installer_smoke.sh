#!/bin/sh
set -eu
source=$(realpath "$1")
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT HUP INT TERM
mkdir "$work/bin" "$work/home" "$work/data"
ln -s /bin/sh "$work/bin/sh"
ln -s "$(command -v dirname)" "$work/bin/dirname"
cp -a "$source" "$work/transfer"
version=$("$work/transfer/runtime/node/node" -p "require('$work/transfer/package.json').version")
root="$work/data/DSH-Template-Center"
export XDG_DATA_HOME="$work/data" HOME="$work/home"
# Only the shell and dirname are present on PATH; no dsh, system node or python.
printf 'y\n' | env PATH="$work/bin" /bin/sh "$work/transfer/tools/install-offline.sh" --prepare
retained="$root/versions/$version/self-contained"
[ -f "$retained/plugin.tgz" ] && [ -d "$root/templates" ] && [ -d "$root/output" ]
rm -rf "$work/transfer"
env PATH="$work/bin" /bin/sh "$retained/tools/check-offline.sh"
env PATH="$work/bin" /bin/sh "$retained/tools/doctor.sh" "$root/templates" "$root/output"
# Re-select identical kit, no overwrite of data.
printf 'original' > "$root/templates/existing.txt"
printf 'y\n' | env PATH="$work/bin" /bin/sh "$retained/tools/install-offline.sh" --prepare
[ "$(cat "$root/templates/existing.txt")" = original ]
env PATH="$work/bin" /bin/sh "$retained/tools/rollback-offline.sh" "$version" self-contained
echo 'LINUX FULL KIT: native preparation, restricted PATH, retained runtime after transfer removal, idempotent reuse and rollback selection passed.'
