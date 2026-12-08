#!/bin/sh
set -eu
base=$(CDPATH= cd -- "$(dirname "$0")" && pwd)
profile=${1:-}
python=${2:-}
case "$profile" in ''|*[!a-zA-Z0-9_-]*) echo 'Usage: sh tools/install-offline.sh PROFILE [ABSOLUTE_PYTHON_PATH]' >&2; exit 1;; esac
if [ -n "$python" ]; then node "$base/verify-kit.mjs" --python "$python"; else node "$base/verify-kit.mjs"; fi
version=$(dsh --version)
printf '%s\n' "$version" | grep -Eq '^(0\.2\.2-rc\.(3|5)|0\.2\.3-alpha\.3)
printf 'Confirm network disconnected and profile backed up; install? (y/N) '
read -r yes; [ "$yes" = y ] || exit 1
export npm_config_offline=true npm_config_registry=http://127.0.0.1:9/ npm_config_fetch_retries=0 npm_config_audit=false npm_config_fund=false
dsh plugin --profile "$profile" add "$base/../plugin.tgz" --offline
echo 'Enable plugin, configure directories and Python path, then call template_health.'
 || { echo 'Unsupported DSH version; expected rc.3, rc.5 or alpha.3' >&2; exit 1; }
printf 'Confirm network disconnected and profile backed up; install? (y/N) '
read -r yes; [ "$yes" = y ] || exit 1
export npm_config_offline=true npm_config_registry=http://127.0.0.1:9/ npm_config_fetch_retries=0 npm_config_audit=false npm_config_fund=false
dsh plugin --profile "$profile" add "$base/../plugin.tgz"
echo 'Enable plugin, configure directories and Python path, then call template_health.'
