#!/bin/sh
set -eu
source=$(realpath "$1")
python=$2
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT HUP INT TERM
mkdir "$work/home" "$work/data"
export XDG_DATA_HOME="$work/data" HOME="$work/home"
cp -a "$source" "$work/transfer"
version=$(node -p "require('$work/transfer/package.json').version")
printf 'y\n' | sh "$work/transfer/tools/install-offline.sh" --prepare "$python"
retained="$work/data/DSH-Template-Center/versions/$version/preinstalled-preview"
rm -rf "$work/transfer"
sh "$retained/tools/check-offline.sh"
node --input-type=module - "$retained" "$python" <<'JS'
import {pathToFileURL} from 'node:url';
import {join} from 'node:path';
import assert from 'node:assert/strict';
const [root,python]=process.argv.slice(2);
const {resolvePython}=await import(pathToFileURL(join(root,'src/runtime.js')));
const auto=await resolvePython({pythonPath:''});
assert(auto.ready&&auto.source==='installer'&&auto.executable===python,JSON.stringify(auto));
const invalid=await resolvePython({pythonPath:'/missing/invalid/python'});
assert(!invalid.ready&&invalid.source==='configured');
JS
sh "$retained/tools/rollback-offline.sh" "$version" preinstalled-preview
echo 'LINUX LIGHT KIT: explicit installer preference, automatic reuse, invalid override rejection and rollback passed.'


# Reproduce the previous Linux installation command with an existing linked
# data directory. The optional private preference must not prevent install.
mkdir "$work/legacy-data" "$work/legacy-storage" "$work/legacy-bin"
ln -s "$work/legacy-storage" "$work/legacy-data/DSH-Template-Center"
cp -a "$source" "$work/legacy-transfer"
export EXPECTED_TGZ="$work/legacy-transfer/plugin.tgz"
export MOCK_RECORD="$work/legacy-call"
cat > "$work/legacy-bin/dsh" <<'SH'
#!/bin/sh
set -eu
if [ "${1:-}" = --version ]; then printf '0.2.2-rc.3\n'; exit 0; fi
[ "$#" -eq 6 ] && [ "$1" = plugin ] && [ "$2" = --profile ] && [ "$3" = default ] && [ "$4" = add ] && [ "$5" = "$EXPECTED_TGZ" ] && [ "$6" = --offline ] || exit 1
[ "$npm_config_offline" = true ] && [ "$npm_config_registry" = http://127.0.0.1:9/ ] || exit 1
printf 'legacy-direct-tgz\n' > "$MOCK_RECORD"
SH
chmod +x "$work/legacy-bin/dsh"
printf 'y\n' | env XDG_DATA_HOME="$work/legacy-data" PATH="$work/legacy-bin:$PATH" sh "$work/legacy-transfer/tools/install-offline.sh" default "$python"
[ "$(cat "$MOCK_RECORD")" = legacy-direct-tgz ]
[ -d "$work/legacy-storage/templates" ] && [ -d "$work/legacy-storage/output" ] && [ ! -e "$work/legacy-storage/versions" ]
echo 'LINUX LEGACY LIGHT KIT: original CLI command and direct TGZ path passed with linked data directory; no forced staging.'
