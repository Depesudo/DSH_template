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
