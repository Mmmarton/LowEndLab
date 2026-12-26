#!/usr/bin/env sh
# Headless browser smoke test. Usage: tests/browser/run.sh [steps-module] [hash] [out.png]
cd "$(dirname "$0")/../.."
STEPS=${1:-smoke-steps.js}; HASH=${2:-%23practice}; OUT=${3:-$PWD/.shots/smoke.png}
mkdir -p .shots && rm -f .shots/smoke-result.txt
python3 tests/browser/smoke_server.py 8766 & PID=$!
sleep 0.7
timeout 90 firefox --headless --window-size=1700,1060 --screenshot "$OUT" "http://localhost:8766/tests/browser/smoke.html?steps=$STEPS&hash=$HASH" >/dev/null 2>&1
kill $PID
cat .shots/smoke-result.txt 2>/dev/null | grep -E "✖|passed" || echo "no result written" 
echo "screenshot: $OUT"
