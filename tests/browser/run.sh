#!/usr/bin/env sh
# Headless browser smoke test. Usage: tests/browser/run.sh [steps-module] [hash] [out.png]
cd "$(dirname "$0")/../.."
STEPS=${1:-smoke-steps.js}; HASH=${2:-%23practice}; OUT=${3:-$PWD/.shots/smoke.png}; HOLD=${4:-6000}
mkdir -p .shots && rm -f .shots/smoke-result.txt
python3 tests/browser/smoke_server.py 8766 & PID=$!
sleep 0.7
PROFILE=$(mktemp -d -p "$PWD/.shots" profile.XXXX)
cat > "$PROFILE/user.js" <<'PREFS'
user_pref("media.navigator.streams.fake", true);
user_pref("media.navigator.permission.disabled", true);
user_pref("media.autoplay.default", 0);
user_pref("browser.shell.checkDefaultBrowser", false);
PREFS
timeout 90 firefox --headless -profile "$PROFILE" --no-remote --window-size=1700,1060 --screenshot "$OUT" "http://localhost:8766/tests/browser/smoke.html?steps=$STEPS&hash=$HASH&hold=$HOLD" >/dev/null 2>&1
kill $PID
rm -rf "$PROFILE"
cat .shots/smoke-result.txt 2>/dev/null | grep -E "✖|passed" || echo "no result written" 
echo "screenshot: $OUT"
