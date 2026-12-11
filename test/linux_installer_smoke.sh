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
export XDG_DATA_HOME="$work/data" HOME="$work/home" DSH_HOME="$work/dsh-home"
# Only the shell and dirname are present on PATH; no dsh, system node or python.
printf 'y\n' | env PATH="$work/bin" /bin/sh "$work/transfer/tools/install-offline.sh" --prepare
retained="$work/data/DSH-Template-Center-Install/versions/$version/self-contained"
[ -f "$retained/plugin.tgz" ] && [ -d "$root/templates" ] && [ -d "$root/output" ]
rm -rf "$work/transfer"
env PATH="$work/bin" /bin/sh "$retained/tools/check-offline.sh"
env PATH="$work/bin" /bin/sh "$retained/tools/doctor.sh" "$root/templates" "$root/output"
# Re-select identical kit, no overwrite of data.
printf 'original' > "$root/templates/existing.txt"
printf 'y\n' | env PATH="$work/bin" /bin/sh "$retained/tools/install-offline.sh" --prepare
[ "$(cat "$root/templates/existing.txt")" = original ]
# Verify the public host launcher and CLI installer use the private pnpm without
# introducing a second Node into the host PATH. The real host is a separate gate.
export MOCK_INSTALL_JS="$(realpath "$(dirname "$0")/../ci/fixtures/mock-linux-installed.mjs")"
export MOCK_INSTALL_NODE="$retained/runtime/node/node"
cat > "$work/bin/dsh" <<'SH'
#!/bin/sh
set -eu
if [ "${1:-}" = --version ]; then printf '0.2.2-rc.3\n'; exit 0; fi
[ "$(pnpm --version)" = 11.28.5 ]
if command -v node >/dev/null; then echo 'Unexpected system or shadowing Node' >&2; exit 1; fi
[ "$npm_config_offline" = true ]
[ "$npm_config_registry" = http://127.0.0.1:9/ ]
if [ "${1:-}" = plugin ]; then "$MOCK_INSTALL_NODE" "$MOCK_INSTALL_JS" "$3" "$5"; fi
printf 'PRIVATE PNPM HOST ENTRY PASS\n'
SH
chmod +x "$work/bin/dsh"
env PATH="$work/bin" /bin/sh "$retained/tools/run-dsh-offline.sh" "$work/bin/dsh" test
printf 'y\n' | env PATH="$work/bin" /bin/sh "$retained/tools/install-offline.sh" template-test
env PATH="$work/bin" /bin/sh "$retained/tools/rollback-offline.sh" "$version" self-contained
echo 'LINUX FULL KIT: native preparation, restricted PATH, retained runtime after transfer removal, idempotent reuse and rollback selection passed.'
