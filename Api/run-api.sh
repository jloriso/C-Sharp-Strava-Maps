#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd -- "$SCRIPT_DIR/.." && pwd)"
cd "$REPO_ROOT"

dotnet build Api/Api.sln
exec dotnet Api/Api.Host/bin/Debug/net8.0/Api.Host.dll "$@"
