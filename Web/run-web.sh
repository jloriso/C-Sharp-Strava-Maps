#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd -- "$SCRIPT_DIR/.." && pwd)"
cd "$REPO_ROOT"
printf 'This starts the Web process. Start ./Api/run-api.sh in another terminal first.\n'
export GPXWORLDMAP_TEMPLATE_DIR="$REPO_ROOT/Web/Web.Pages/dist"
READY_FILE="${TMPDIR:-/tmp}/gpxworldmap-ready-$$"
export GPXWORLDMAP_READY_FILE="$READY_FILE"

SERVER_PID=""
APP_DLL="Web/Web.App/bin/Debug/net8.0/GpxWorldMap.dll"

start_server() {
    printf 'Starting server and waiting for its ready signal...\n'
    rm -f "$READY_FILE"
    dotnet "$APP_DLL" "$@" &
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
        printf 'Stopping server...\n'
        kill -TERM "$SERVER_PID" 2>/dev/null || true
        wait "$SERVER_PID" || true
    fi
    SERVER_PID=""
    rm -f "$READY_FILE"
}

reload_frontend() {
    printf 'Building frontend (CSS, TypeScript, and HTML)...\n'
    if (cd Web/Web.App && npm run build); then
        printf 'Frontend build succeeded. Refresh the browser page to see the changes.\n'
    else
        printf 'Frontend build failed; the running server was not restarted.\n' >&2
        return 1
    fi
}

rebuild_csharp() {
    stop_server
    printf 'Building C# application...\n'
    if dotnet build Web/Web.sln -p:SkipClientBuild=true; then
        printf 'C# build succeeded.\n'
        start_server "$@"
    else
        printf 'C# build failed; the server remains stopped.\n' >&2
    fi
}

trap 'stop_server' EXIT
trap 'exit 130' INT TERM

printf 'Building application and frontend...\n'
if ! dotnet build Web/Web.sln; then
    printf 'Initial build failed; server was not started.\n' >&2
    exit 1
fi

if ! start_server "$@"; then
    exit 1
fi

while true; do
    printf '\nReload options (CSS, TypeScript, and HTML are bundled together):\n'
    printf '  1) Reload frontend\n'
    printf '  2) Rebuild C# (restarts server)\n'
    printf '  3) Reload all (restarts server)\n'
    printf '  q) Quit\n'
    read -r -p 'Select an option: ' choice || break

    case "$choice" in
        1)
            reload_frontend || true
            ;;
        2)
            rebuild_csharp "$@"
            ;;
        3)
            if reload_frontend; then
                rebuild_csharp "$@"
            fi
            ;;
        q|Q)
            break
            ;;
        *)
            printf 'Choose 1, 2, 3, or q.\n'
            ;;
    esac
done
