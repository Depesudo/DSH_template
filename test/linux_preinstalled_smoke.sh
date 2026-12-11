#!/bin/sh
set -eu
source=$(realpath "$1")
python=$2
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT HUP INT TERM
mkdir "$work/home" "$work/data"
export XDG_DATA_HOME="$work/data" HOME="$work/home" DSH_HOME="$work/fresh-dsh"
cp -a "$source" "$work/transfer"
version=$(node -p "require('$work/transfer/package.json').version")
printf 'y\n' | sh "$work/transfer/tools/install-offline.sh" --prepare "$python"
retained="$work/data/DSH-Template-Center-Install/versions/$version/preinstalled-preview"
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
export MOCK_INSTALL_JS="$(realpath "$(dirname "$0")/../ci/fixtures/mock-linux-installed.mjs")"
cat > "$work/legacy-bin/dsh" <<'SH'
#!/bin/sh
set -eu
if [ "${1:-}" = --version ]; then printf '0.2.2-rc.3\n'; exit 0; fi
[ "$#" -eq 6 ] && [ "$1" = plugin ] && [ "$2" = --profile ] && [ "$3" = default ] && [ "$4" = add ] && [ "$5" = "$EXPECTED_TGZ" ] && [ "$6" = --offline ] || exit 1
[ "$npm_config_offline" = true ] && [ "$npm_config_registry" = http://127.0.0.1:9/ ] || exit 1
node "$MOCK_INSTALL_JS" "$3" "$5"
printf 'legacy-direct-tgz\n' > "$MOCK_RECORD"
SH
chmod +x "$work/legacy-bin/dsh"
printf 'y\n' | env XDG_DATA_HOME="$work/legacy-data" PATH="$work/legacy-bin:$PATH" sh "$work/legacy-transfer/tools/install-offline.sh" default "$python"
[ "$(cat "$MOCK_RECORD")" = legacy-direct-tgz ]
[ -d "$work/legacy-storage/templates" ] && [ -d "$work/legacy-storage/output" ] && [ ! -e "$work/legacy-storage/versions" ]
echo 'LINUX LEGACY LIGHT KIT: original CLI command and direct TGZ path passed with linked data directory; no forced staging.'


# The original command must switch to the host install/reconcile path when the
# selected profile points to a missing older tarball. No old file is recreated.
export DSH_HOME="$work/legacy-dsh"
mkdir -p "$DSH_HOME/profiles/default"
node --input-type=module - "$DSH_HOME/profiles/default" "$work" <<'JS'
import {writeFile} from 'node:fs/promises';
import {join} from 'node:path';
const [profile,work]=process.argv.slice(2);
await writeFile(join(profile,'package.json'),JSON.stringify({name:'fixture',dependencies:{'dsh-template-center':'file:'+join(work,'missing old','plugin.tgz')},custom:'keep'}));
await writeFile(join(profile,'pnpm-lock.yaml'),'old lock\n');
await writeFile(join(profile,'cordis.patch.yml'),'[]\n');
JS
cat > "$work/legacy-bin/dsh" <<'SH'
#!/bin/sh
set -eu
if [ "${1:-}" = --version ]; then printf '0.2.2-rc.3\n'; exit 0; fi
[ "$#" -eq 6 ] && [ "$1" = plugin ] && [ "$2" = --profile ] && [ "$3" = default ] && [ "$4" = install ] && [ "$5" = --offline ] && [ "$6" = --no-frozen-lockfile ] || exit 1
[ "$npm_config_offline" = true ] || exit 1
node "$MOCK_INSTALL_JS" "$3" "$EXPECTED_TGZ"
printf 'legacy-upgrade-reconcile\n' > "$MOCK_RECORD"
SH
chmod +x "$work/legacy-bin/dsh"
printf 'y\n' | env XDG_DATA_HOME="$work/legacy-data" PATH="$work/legacy-bin:$PATH" sh "$work/legacy-transfer/tools/install-offline.sh" default "$python"
[ "$(cat "$MOCK_RECORD")" = legacy-upgrade-reconcile ]
node --input-type=module - "$DSH_HOME/profiles/default" "$EXPECTED_TGZ" <<'JS'
import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
import {join} from 'node:path';
const [p,tgz]=process.argv.slice(2);
const doc=JSON.parse(await readFile(join(p,'package.json'),'utf8'));
assert.equal(doc.dependencies['dsh-template-center'],'file:'+tgz);assert.equal(doc.custom,'keep');
assert.match(await readFile(join(p,'pnpm-lock.yaml'),'utf8'),/mock reconciled dsh-template-center/);
assert((await readdir(p)).some(x=>x.startsWith('template-source-backup-')));
JS
[ ! -e "$work/missing old/plugin.tgz" ]
echo 'LINUX PUBLIC LEGACY UPGRADE: missing old source, current TGZ rebind and host offline install passed.'


# User field regression: Chinese download path and web profile with no
# global dsh on PATH. The same public entrypoint discovers and selects an
# existing off-PATH launcher and performs the repair, install, postcheck.
export DSH_HOME="$work/field-dsh"
mkdir -p "$DSH_HOME/profiles/web" "$HOME/.local/bin"
mkdir -p "$work/field-path"
for cmd in node dirname mkdir; do ln -s "$(command -v "$cmd")" "$work/field-path/$cmd"; done
node --input-type=module - "$DSH_HOME/profiles/web" "$work" <<'JS'
import {writeFile} from 'node:fs/promises';
import {join} from 'node:path';
const [p,w]=process.argv.slice(2),old=join(w,'下载','dsh-template-center-0.1.0-alpha.14-linux-preinstalled-preview-attempt-1','plugin.tgz');
await writeFile(join(p,'package.json'),JSON.stringify({name:'field',dsh:{profile:{bundles:['dsh-template-center']}},dependencies:{'dsh-template-center':'file:'+old}}));
await writeFile(join(p,'pnpm-lock.yaml'),'dsh-template-center: file:'+old+'\n');
JS
cat > "$HOME/.local/bin/dsh" <<'SH'
#!/bin/sh
set -eu
if [ "$1" = --version ]; then printf '0.2.2-rc.3\n'; exit 0; fi
[ "$#" -eq 6 ] && [ "$1" = plugin ] && [ "$2" = --profile ] && [ "$3" = web ] && [ "$4" = install ] && [ "$5" = --offline ] && [ "$6" = --no-frozen-lockfile ] || exit 1
node "$MOCK_INSTALL_JS" "$3" "$EXPECTED_TGZ"
printf 'field-reconciled\n' > "$MOCK_RECORD"
SH
chmod +x "$HOME/.local/bin/dsh"
env PATH="$work/field-path" /bin/sh -c '! command -v dsh >/dev/null'
printf '%s\ny\n' "$HOME/.local/bin/dsh" | env PATH="$work/field-path" XDG_DATA_HOME="$work/legacy-data" /bin/sh "$work/legacy-transfer/tools/install-offline.sh" web "$python" > "$work/field-output"
grep -F "$HOME/.local/bin/dsh" "$work/field-output"
grep -F 'Installation verified:' "$work/field-output"
[ "$(cat "$MOCK_RECORD")" = field-reconciled ]
[ ! -e "$work/下载" ]
# Explicit absence/cancel must not edit the profile.
before=$(cat "$DSH_HOME/profiles/web/package.json")
if printf '\n' | env PATH="$work/field-path" /bin/sh "$work/legacy-transfer/tools/install-offline.sh" web "$python"; then echo 'Unselected launcher unexpectedly succeeded' >&2; exit 1; fi
[ "$(cat "$DSH_HOME/profiles/web/package.json")" = "$before" ]
echo 'LINUX NO GLOBAL DSH: one entrypoint, discovered off-PATH launcher, Chinese stale path, verified current installed version and safe cancellation passed.'

# Field regression: GUI-only host; explicitly choose native when no CLI is
# usable. Repair and verify remain in the same public script.
export DSH_HOME="$work/native-dsh" HOME="$work/native-home" XDG_DATA_HOME="$work/native-data"
mkdir -p "$HOME" "$XDG_DATA_HOME" "$DSH_HOME/profiles/web" "$work/native-business"
ln -s "$work/native-business" "$XDG_DATA_HOME/DSH-Template-Center"
chmod 0775 "$DSH_HOME/profiles/web"
node --input-type=module - "$DSH_HOME/profiles/web" "$work" <<'JS'
import {writeFile} from "node:fs/promises";
import {join} from "node:path";
const [p,w]=process.argv.slice(2),old=join(w,"下载","dsh-template-center-0.1.0-alpha.14-linux-preinstalled-preview-attempt-1","plugin.tgz");
await writeFile(join(p,"package.json"),JSON.stringify({name:"native-field",dependencies:{"dsh-template-center":"file:"+old},custom:"keep"}));
await writeFile(join(p,"pnpm-lock.yaml"),"dsh-template-center: file:"+old+"\n");
await writeFile(join(p,"cordis.patch.yml"),"[]\n");
JS
chmod 0664 "$DSH_HOME/profiles/web/package.json" "$DSH_HOME/profiles/web/pnpm-lock.yaml"
before=$(cat "$DSH_HOME/profiles/web/package.json")
lock_before=$(cat "$DSH_HOME/profiles/web/pnpm-lock.yaml")
if printf "unsupported\n" | env DSH_CLI_PATH= PATH="$work/field-path" /bin/sh "$source/tools/install-offline.sh" --native web "$python"; then echo "Unsupported native version unexpectedly succeeded" >&2; exit 1; fi
[ "$(cat "$DSH_HOME/profiles/web/package.json")" = "$before" ]
if printf "0.2.2-rc.3\nn\n" | env DSH_CLI_PATH= PATH="$work/field-path" /bin/sh "$source/tools/install-offline.sh" --native web "$python"; then echo "Cancelled native repair unexpectedly succeeded" >&2; exit 1; fi
[ "$(cat "$DSH_HOME/profiles/web/package.json")" = "$before" ]
[ "$(cat "$DSH_HOME/profiles/web/pnpm-lock.yaml")" = "$lock_before" ]
printf "native\n0.2.2-rc.3\ny\n\n" | env DSH_CLI_PATH= PATH="$work/field-path" /bin/sh "$source/tools/install-offline.sh" web > "$work/native-output"
grep -F "Native installation pending" "$work/native-output"
grep -F "ERR_PNPM_UNEXPECTED_STORE" "$work/native-output"
if grep -F "Installation verified:" "$work/native-output"; then echo "Premature native installation success" >&2; exit 1; fi
native_retained="$XDG_DATA_HOME/DSH-Template-Center-Install/versions/$version/preinstalled-preview"
[ -f "$native_retained/plugin.tgz" ]
[ "$(stat -c %a "$DSH_HOME/profiles/web")" = 775 ]
[ "$(stat -c %a "$DSH_HOME/profiles/web/package.json")" = 664 ]
[ -L "$XDG_DATA_HOME/DSH-Template-Center" ]
# Exact documented field command with omitted Python; also check retry does
# not recreate the old source or issue a second backup for already-current.
printf "0.2.2-rc.3\ny\n\n" | env DSH_CLI_PATH= PATH="$work/field-path" /bin/sh "$source/tools/install-offline.sh" --native web > "$work/native-retry-output"
grep -F "already-current" "$work/native-retry-output"
grep -F "Native installation pending" "$work/native-retry-output"
grep -F "$native_retained/plugin.tgz" "$DSH_HOME/profiles/web/package.json"
[ "$(cat "$DSH_HOME/profiles/web/pnpm-lock.yaml")" = "$lock_before" ]
[ "$(cat "$DSH_HOME/profiles/web/cordis.patch.yml")" = "[]" ]
if env PATH="$work/field-path" /bin/sh "$native_retained/tools/install-offline.sh" --verify-native web; then echo "Native postcheck succeeded before host installed" >&2; exit 1; fi
node "$MOCK_INSTALL_JS" web "$native_retained/plugin.tgz"
env PATH="$work/field-path" /bin/sh "$native_retained/tools/install-offline.sh" --verify-native web
[ ! -e "$work/下载" ]
echo "LINUX NATIVE REPAIR: unsupported version and cancellation safe; retained source, manifest-only repair, host completion and postcheck passed."
