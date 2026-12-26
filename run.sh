#!/usr/bin/env sh
# Start Low End Lab (offline). Opens your browser automatically.
cd "$(dirname "$0")" && exec python3 serve.py "$@"
