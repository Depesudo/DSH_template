#!/bin/sh
set -eu
base=$(CDPATH= cd -- "$(dirname "$0")" && pwd)
kit=$(CDPATH= cd -- "$base/.." && pwd)
mode=${1:-}
python=${2:-}
# Native preparation works with no DSH on PATH. Never replace a host launcher.
full=no
if [ -x "$kit/runtime/node/node" ]; then full=yes; node="$kit/runtime/node/node"; else node=$(command -v node) || { echo 'Node.js required for preinstalled-runtime kit' >&2; exit 1; }; fi
target="$base/linux-install-target.mjs"
# A single user-facing entry. --prepare remains an explicit advanced native
# preparation option (it never edits an existing profile).
if [ -z "$mode" ]; then
  echo 'Existing non-desktop DSH profiles:'
  "$node" "$target" profiles
  printf 'Enter the intended profile (e.g. web), or --prepare for native preparation: '
  IFS= read -r mode || exit 1
fi
case "$mode" in --prepare) ;; ''|*[!a-zA-Z0-9_-]*|desktop|node_modules) echo 'Usage: sh tools/install-offline.sh [--prepare | NON_DESKTOP_PROFILE] [ABSOLUTE_PYTHON_PATH]' >&2; exit 1;; esac
if [ -n "$python" ]; then "$node" "$base/verify-kit.mjs" --python "$python"; else "$node" "$base/verify-kit.mjs"; fi
if [ "$mode" != --prepare ]; then
  profile_dir=$("$node" "$target" profile-path "$mode")
  printf 'Target DSH profile: %s\n' "$profile_dir"
  launcher=${DSH_CLI_PATH:-}
  if [ -z "$launcher" ]; then launcher=$(command -v dsh || :); fi
  if [ -z "$launcher" ]; then
    echo 'dsh is not on PATH. Looking for already installed launchers (read-only):'
    "$node" "$target" launchers
    printf 'Enter the absolute path of the launcher belonging to this host/profile (empty to stop): '
    IFS= read -r launcher || exit 1
    if [ -z "$launcher" ]; then
      echo 'No compatible CLI selected. No profile files changed. Use the actual host launcher or its own native maintenance entry; do not install another DSH.' >&2
      exit 1
    fi
  fi
  case "$launcher" in /*) ;; *) echo 'DSH launcher must be an absolute path' >&2; exit 1;; esac
  printf 'Selected DSH launcher: %s\n' "$launcher"
  host_node=''
  if [ ! -x "$launcher" ] || [ -n "${DSH_HOST_NODE:-}" ]; then
    "$node" "$target" js "$launcher" || exit 1
    host_node=${DSH_HOST_NODE:-}
    if [ -z "$host_node" ]; then host_node=$(command -v node || :); fi
    case "$host_node" in /*) ;; *) echo 'Set DSH_HOST_NODE to the actual host Node executable' >&2; exit 1;; esac
    [ -x "$host_node" ] || { echo 'Selected host Node is not executable' >&2; exit 1; }
  fi
  # Use a selected launcher's adjacent runtime for this process only.
  # The private pnpm shim is added later; no system PATH mutation.
  PATH="$(dirname "$launcher"):$PATH"; export PATH
  run_dsh() { if [ -n "$host_node" ]; then "$host_node" "$launcher" "$@"; else "$launcher" "$@"; fi; }
  version=$(run_dsh --version)
  case "$version" in 0.2.2-rc.3|0.2.2-rc.5|0.2.3-alpha.3) ;; *) echo 'Unsupported DSH version; expected rc.3, rc.5 or alpha.3' >&2; exit 1;; esac
  printf 'Verified Harness version: %s\n' "$version"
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
[ "$(run_dsh --version)" = "$version" ] || { echo 'Host version changed; stop.' >&2; exit 1; }
# Use only this version. If the selected profile already refers to a local
# template-center tarball, rebind the single dependency before pnpm sees it.
# The host reconciles the lockfile; the old tarball is never copied or read.
action=$("$node" "${package%/*}/tools/repair-profile-source.mjs" --profile "$mode" --host-version "$version" --apply --action-only)
case "$action" in
  install) run_dsh plugin --profile "$mode" install --offline --no-frozen-lockfile ;;
  add) run_dsh plugin --profile "$mode" add "$package" --offline ;;
  *) echo 'Invalid source-repair result; stop.' >&2; exit 1 ;;
esac
if ! "$node" "$target" verify-installed "$mode" "${package%/*}"; then
  echo 'Host returned success, but post-install verification failed. Keep the current kit and backup; inspect the actual profile before retrying.' >&2
  exit 1
fi
echo 'Installation complete. Reopen the same host, enable plugin if needed and call template_health. Preinstalled kits use the approved installer Python path or detect trusted system Python; explicit plugin configuration takes precedence.'
