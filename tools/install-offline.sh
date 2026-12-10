#!/bin/sh
set -eu
base=$(CDPATH= cd -- "$(dirname "$0")" && pwd)
kit=$(CDPATH= cd -- "$base/.." && pwd)
mode=${1:---prepare}
python=${2:-}
# Native preparation works with no DSH on PATH. Never replace a host launcher.
if [ -x "$kit/runtime/node/node" ]; then node="$kit/runtime/node/node"; else node=$(command -v node) || { echo 'Node.js required for preinstalled-runtime kit' >&2; exit 1; }; fi
case "$mode" in --prepare) ;; ''|*[!a-zA-Z0-9_-]*|desktop) echo 'Usage: sh tools/install-offline.sh [--prepare | NON_DESKTOP_PROFILE] [ABSOLUTE_PYTHON_PATH]' >&2; exit 1;; esac
if [ -n "$python" ]; then "$node" "$base/verify-kit.mjs" --python "$python"; else "$node" "$base/verify-kit.mjs"; fi
if [ "$mode" != --prepare ]; then
  launcher=$(command -v dsh) || { echo 'Compatible DSH launcher required for CLI mode' >&2; exit 1; }
  case "$launcher" in /*) ;; *) echo 'DSH launcher must be an absolute executable path' >&2; exit 1;; esac
  version=$("$launcher" --version)
  case "$version" in 0.2.2-rc.3|0.2.2-rc.5|0.2.3-alpha.3) ;; *) echo 'Unsupported DSH version; expected rc.3, rc.5 or alpha.3' >&2; exit 1;; esac
fi
printf 'Confirm trusted kit, intended host/profile, network disconnected and data backed up; continue? (y/N) '
read -r yes; [ "$yes" = y ] || exit 1
# Node helper validates, copies and re-verifies a persistent version without overwriting.
package=$("$node" "$base/prepare-linux-kit.mjs" "$kit" "$python")
printf 'Verified local plugin package: %s\n' "$package"
if [ "$mode" = --prepare ]; then
  echo 'Open the intended DSH plugin manager and install the local package above. Enable plugin and run template_health.'
  if [ -x "${package%/*}/runtime/bin/pnpm" ]; then
    printf 'If the host needs an external pnpm, fully quit it and use: sh "%s/tools/run-dsh-offline.sh" /absolute/path/to/your/dsh-launcher\n' "${package%/*}"
  fi
  exit 0
fi
export npm_config_offline=true npm_config_registry=http://127.0.0.1:9/ npm_config_fetch_retries=0 npm_config_audit=false npm_config_fund=false COREPACK_ENABLE_NETWORK=0
if [ -x "${package%/*}/runtime/bin/pnpm" ]; then
  PATH="${package%/*}/runtime/bin:$PATH"; export PATH
else
  command -v pnpm >/dev/null || { echo 'Preinstalled-runtime CLI mode requires pnpm on PATH' >&2; exit 1; }
fi
[ "$("$launcher" --version)" = "$version" ] || { echo 'Host version changed; stop.' >&2; exit 1; }
"$launcher" plugin --profile "$mode" add "$package" --offline
echo 'Enable plugin; call template_health. Preinstalled kits use the approved installer Python path or detect trusted system Python; explicit plugin configuration takes precedence.'
