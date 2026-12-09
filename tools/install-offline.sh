#!/bin/sh
set -eu
base=$(CDPATH= cd -- "$(dirname "$0")" && pwd)
profile=${1:-}
python=${2:-}
case "$profile" in ''|*[!a-zA-Z0-9_-]*|desktop) echo 'Usage: sh tools/install-offline.sh NON_DESKTOP_PROFILE [ABSOLUTE_PYTHON_PATH]' >&2; exit 1;; esac
if [ -n "$python" ]; then node "$base/verify-kit.mjs" --python "$python"; else node "$base/verify-kit.mjs"; fi
version=$(dsh --version)
case "$version" in 0.2.2-rc.3|0.2.2-rc.5|0.2.3-alpha.3) ;; *) echo 'Unsupported DSH version; expected rc.3, rc.5 or alpha.3' >&2; exit 1;; esac
printf 'Confirm trusted kit, intended profile, network disconnected and profile backed up; install? (y/N) '
read -r yes; [ "$yes" = y ] || exit 1
data_root=${XDG_DATA_HOME:-$HOME/.local/share}/DSH-Template-Center
mkdir -p "$data_root/templates" "$data_root/output"
printf 'Template directory: %s\nOutput directory: %s\n' "$data_root/templates" "$data_root/output"
export npm_config_offline=true npm_config_registry=http://127.0.0.1:9/ npm_config_fetch_retries=0 npm_config_audit=false npm_config_fund=false COREPACK_ENABLE_NETWORK=0
[ "$(dsh --version)" = "$version" ] || { echo 'Host version changed; stop.' >&2; exit 1; }
dsh plugin --profile "$profile" add "$base/../plugin.tgz" --offline
echo 'Enable the plugin; default template/output directories are ready. Call template_health to confirm paths.'
