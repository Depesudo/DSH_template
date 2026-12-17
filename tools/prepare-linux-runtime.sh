#!/bin/sh
# Connected build host only. Native Linux glibc runtime distributions.
set -eu
[ "$(uname -s)" = Linux ] || exit 1
case "$(uname -m)" in
  x86_64) arch=x64; triple=x86_64 ;;
  aarch64) arch=arm64; triple=aarch64 ;;
  *) echo 'Linux x86_64 or aarch64 build required' >&2; exit 1 ;;
esac
out=$(realpath -m "${1:-dist/linux-runtime}")
[ ! -e "$out" ] || { echo 'Runtime output already exists' >&2; exit 1; }
mkdir -p "$out"
node_version=24.9.0
python_version=3.12.12
node_name=node-v$node_version-linux-$arch.tar.xz
node_base=https://nodejs.org/dist/v$node_version
python_name=cpython-3.12.12+20251031-$triple-unknown-linux-gnu-install_only_stripped.tar.gz
python_url=https://github.com/astral-sh/python-build-standalone/releases/download/20251031/cpython-3.12.12%2B20251031-$triple-unknown-linux-gnu-install_only_stripped.tar.gz
python_sha=1ca5a1a0f6505cfd16c37285ecf0b60040bfb1e4edcff6e719f385b34952ebb9
if [ "$arch" = arm64 ]; then
  curl -fsSL --retry 3 --proto '=https' -o "$out/standalone-release.json" https://api.github.com/repos/astral-sh/python-build-standalone/releases/tags/20251031
  python_sha=$(python3 - "$out/standalone-release.json" "$python_name" <<'PYTHON'
import json,sys,re
asset=next(x for x in json.load(open(sys.argv[1]))['assets'] if x['name']==sys.argv[2])
if not re.fullmatch('sha256:[a-f0-9]{64}',asset.get('digest') or ''):raise ValueError('Missing ARM64 release digest')
print(asset['digest'][7:])
PYTHON
)
fi
curl --fail --location --retry 3 --proto '=https' -o "$out/$node_name" "$node_base/$node_name"
curl --fail --location --retry 3 --proto '=https' -o "$out/SHASUMS256.txt" "$node_base/SHASUMS256.txt"
node_sha=$(awk -v n="$node_name" '$2==n {print $1}' "$out/SHASUMS256.txt")
[ "${#node_sha}" = 64 ] || { echo 'Official Node digest missing' >&2; exit 1; }
printf '%s  %s\n' "$node_sha" "$out/$node_name" | sha256sum -c -
curl --fail --location --retry 3 --proto '=https' -o "$out/$python_name" "$python_url"
printf '%s  %s\n' "$python_sha" "$out/$python_name" | sha256sum -c -
# Extract only trusted, digest-checked distributions with Python 3.12 data filter.
python3 - "$out" "$node_name" "$python_name" "$node_sha" "$python_sha" "$python_url" <<'PY'
import json, pathlib, shutil, sys, tarfile
out=pathlib.Path(sys.argv[1])
for name in sys.argv[2:4]:
    with tarfile.open(out/name) as tar:
        tar.extractall(out,filter="data")
source=out/'python'
# Normalize only internal links, so npm/kit inventory cannot lose symbolic links.
for p in source.rglob('*'):
    if p.is_symlink():
        target=p.resolve(strict=True)
        if not target.is_relative_to(source.resolve()) or not target.is_file():
            raise ValueError(f'Unexpected Python runtime link: {p}')
normalized=out/'python-normalized'
shutil.copytree(source,normalized,symlinks=False,ignore=shutil.ignore_patterns('.*','__pycache__','*.pyc','*.pyo'))
record={"node":{"version":"24.9.0","url":"https://nodejs.org/dist/v24.9.0/"+sys.argv[2],"sha256":sys.argv[4]},"python":{"version":"3.12.12","url":sys.argv[6],"sha256":sys.argv[5],"source":"astral-sh/python-build-standalone 20251031 (third-party distribution of CPython)"},"verification":"Official Node HTTPS checksum; GitHub release asset SHA256 for portable CPython; not publisher signature verification"}
(out/'runtime-provenance.json').write_text(json.dumps(record,indent=2)+'\n',encoding='utf8')
PY
"$out/node-v$node_version-linux-$arch/bin/node" --version
"$out/python-normalized/bin/python3" -I -B -c 'import sys,zipfile,zlib,xml.dom.minidom; assert sys.version_info[:3]==(3,12,12); print(sys.version)'
