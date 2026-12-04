#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

dotnet build Api.sln
exec dotnet Api.Host/bin/Debug/net8.0/Api.Host.dll "$@"
