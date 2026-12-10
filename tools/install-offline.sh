#!/bin/sh
set -eu
base=$(CDPATH= cd -- "$(dirname "$0")" && pwd)
kit=$(CDPATH= cd -- "$base/.." && pwd)
mode=${1:---prepare}
python=${2:-}
# Native preparation works with no DSH on PATH. Never replace a host launcher.
full=no
if [ -x "$kit/runtime/node/node" ]; then full=yes; node="$kit/runtime/node/node"; else node=$(command -v node) || { echo 'Node.js required for preinstalled-runtime kit' >&2; exit 1; }; fi
case "$mode" in --prepare) ;; ''|*[!a-zA-Z0-9_-]*|desktop) echo 'Usage: sh tools/install-offline.sh [--prepare | NON_DESKTOP_PROFILE] [ABSOLUTE_PYTHON_PATH]' >&2; exit 1;; esac
if [ -n "$python" ]; then "$node" "$base/verify-kit.mjs" --python "$python"; else "$node" "$base/verify-kit.mjs"; fi
if [ "$mode" != --prepare ]; then
  if [ "$full" = yes ]; then
    launcher=$(command -v dsh) || { echo 'Compatible DSH launcher required for CLI mode' >&2; exit 1; }
    case "$launcher" in /*) ;; *) echo 'DSH launcher must be an absolute executable path' >&2; exit 1;; esac
  else
    # Legacy light-kit CLI: keep the host launcher resolution used before alpha.15.
    launcher=dsh
    command -v dsh >/dev/null || { echo 'Compatible DSH launcher required for CLI mode' >&2; exit 1; }
  fi
  version=$("$launcher" --version)
  case "$version" in 0.2.2-rc.3|0.2.2-rc.5|0.2.3-alpha.3) ;; *) echo 'Unsupported DSH version; expected rc.3, rc.5 or alpha.3' >&2; exit 1;; esac
fi
printf 'Confirm trusted kit, intended host/profile stopped, network disconnected and data backed up; continue? (y/N) '
read -r yes; [ "$yes" = y ] || exit 1
# The old lightweight CLI command installs directly from the extracted TGZ.
# Persistent version preparation is optional, not a new prerequisite.
if [ "$full" = no ] && [ "$mode" != --prepare ]; then
  data_root=${XDG_DATA_HOME:-$HOME/.local/share}/DSH-Template-Center
  mkdir -p "$data_root/templates" "$data_root/output"
  printf 'Template directory: %s\nOutput directory: %s\n' "$data_root/templates" "$data_root/output"
  if [ -n "$python" ]; then
    # Selection metadata is optional; never block the legacy install for it.
    if ! "$node" "$base/remember-linux-python.mjs" "$python"; then
      echo 'Python preference not saved; set pythonPath in the plugin if automatic detection is insufficient.' >&2
    fi
  fi
  package="$kit/plugin.tgz"
else
  # Full kit or explicitly selected --prepare retains strict staging checks.
  package=$("$node" "$base/prepare-linux-kit.mjs" "$kit" "$python")
fi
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
fi
# The lightweight host resolves its own package manager exactly as before.
[ "$("$launcher" --version)" = "$version" ] || { echo 'Host version changed; stop.' >&2; exit 1; }
# Use only this version. If the selected profile already refers to a local
# template-center tarball, rebind the single dependency before pnpm sees it.
# The host reconciles the lockfile; the old tarball is never copied or read.
action=$("$node" "${package%/*}/tools/repair-profile-source.mjs" --profile "$mode" --host-version "$version" --apply --action-only)
case "$action" in
  install) "$launcher" plugin --profile "$mode" install --offline --no-frozen-lockfile ;;
  add) "$launcher" plugin --profile "$mode" add "$package" --offline ;;
  *) echo 'Invalid source-repair result; stop.' >&2; exit 1 ;;
esac
echo 'Enable plugin; call template_health. Preinstalled kits use the approved installer Python path or detect trusted system Python; explicit plugin configuration takes precedence.'
