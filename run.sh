#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"
export GPXWORLDMAP_TEMPLATE_DIR="$SCRIPT_DIR/Web.App/dist"
READY_FILE="${TMPDIR:-/tmp}/gpxworldmap-ready-$$"
export GPXWORLDMAP_READY_FILE="$READY_FILE"

SERVER_PID=""

start_server() {
    local build_mode="$1"
    shift
    rm -f "$READY_FILE"
    if [[ "$build_mode" == "no-build" ]]; then
        dotnet run --no-build --project Web.App -- "$@" &
    else
        dotnet run --project Web.App -- "$@" &
    fi
    SERVER_PID=$!
    while [[ ! -f "$READY_FILE" ]]; do
        if ! kill -0 "$SERVER_PID" 2>/dev/null; then
            wait "$SERVER_PID" || true
            SERVER_PID=""
            printf 'Server exited before it finished starting.\n' >&2
            return 1
        fi
        sleep 0.1
    done
}

stop_server() {
    if [[ -n "$SERVER_PID" ]] && kill -0 "$SERVER_PID" 2>/dev/null; then
        kill -INT "$SERVER_PID" 2>/dev/null || true
        wait "$SERVER_PID" || true
    fi
    SERVER_PID=""
    rm -f "$READY_FILE"
}

reload_frontend() {
    local part="$1"
    printf 'Rebuilding the bundled frontend (%s)...\n' "$part"
    if (cd Web.App && npm run build); then
        printf 'Frontend reloaded. Refresh the browser page to see the changes.\n'
    else
        printf 'Frontend build failed; the running server was not restarted.\n' >&2
    fi
}

trap 'stop_server' EXIT
trap 'exit 130' INT TERM

if ! start_server build "$@"; then
    exit 1
fi

while true; do
    printf '\nReload options (frontend bundles CSS, TypeScript, and HTML together):\n'
    printf '  1) Reload styling\n'
    printf '  2) Reload TypeScript\n'
    printf '  3) Reload frontend (CSS + TypeScript)\n'
    printf '  4) Rebuild C#\n'
    printf '  5) Reload all\n'
    printf '  q) Quit\n'
    read -r -p 'Select an option: ' choice || break

    case "$choice" in
        1) reload_frontend "styling" ;;
        2) reload_frontend "TypeScript" ;;
        3) reload_frontend "CSS + TypeScript" ;;
        4)
            stop_server
            if dotnet build Web.App -p:SkipClientBuild=true; then
                start_server no-build "$@"
            else
                printf 'C# build failed; the server remains stopped.\n' >&2
            fi
            ;;
        5)
            stop_server
            if (cd Web.App && npm run build) &&
                dotnet build Web.App -p:SkipClientBuild=true; then
                start_server no-build "$@"
            else
                printf 'Reload all failed; the server remains stopped.\n' >&2
            fi
            ;;
        q|Q)
            break
            ;;
        *)
            printf 'Choose 1, 2, 3, 4, 5, or q.\n'
            ;;
    esac
done
