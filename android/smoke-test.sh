#!/usr/bin/env bash
# Boots the assembled nodejs-project with the `node` on PATH, plays a generation
# against a computer player, restarts the server and checks that the game goes
# on. Run it with Node 18 (nvm use 18) to exercise the same runtime major the
# app embeds.
#
# Usage: android/smoke-test.sh [project dir]   (default: android/build/nodejs-project)
set -euo pipefail

ANDROID_DIR=$(CDPATH='' cd -- "$(dirname -- "$0")" && pwd)
PROJECT="${1:-$ANDROID_DIR/build/nodejs-project}"
PORT="${PORT:-8391}"
BASE="http://127.0.0.1:$PORT"
WORK=$(mktemp -d)
LOG="$WORK/server.log"

die() { echo "smoke-test.sh: $*" >&2; [ -f "$LOG" ] && tail -30 "$LOG" >&2; exit 1; }

[ -f "$PROJECT/main.js" ] || die "no nodejs-project at $PROJECT"

# Run from a scratch copy so the checked-in project stays free of db/ files.
cp -R "$PROJECT" "$WORK/nodejs-project"
echo "node $(node --version), project $PROJECT"
start_server() {
    node -r "$ANDROID_DIR/no-network.js" "$WORK/nodejs-project/main.js" --port "$PORT" >> "$LOG" 2>&1 &
    SERVER_PID=$!
    for _ in $(seq 1 120); do
        if curl -fsS -o /dev/null "$BASE/" 2>/dev/null; then
            return
        fi
        kill -0 $SERVER_PID 2>/dev/null || die "the server exited"
        sleep 0.25
    done
    die "the server did not answer on $BASE"
}
cleanup() {
    # The server dies by SIGTERM, so its wait status is never zero; that must
    # not become the script's exit code.
    kill $SERVER_PID 2>/dev/null || true
    wait $SERVER_PID 2>/dev/null || true
    rm -rf "$WORK"
}
SERVER_PID=
trap cleanup EXIT
start_server

PAGE=$(curl -fsS "$BASE/") || die "GET / failed"

# The client bundle the WebView asks for, in the encoding it asks for. Vite
# names the entry, its preloaded chunks and the stylesheet by content hash,
# so take them from the page.
ASSETS=$(grep -oE '(src|href)="/(main-[^"/]+\.js|client-[^"/]+\.css|chunks/[^"]+\.js)"' <<< "$PAGE" \
    | cut -d'"' -f2 || true)
grep -q '^/main-' <<< "$ASSETS" || die "the page links no /main-<hash>.js entry"
grep -q '^/client-' <<< "$ASSETS" || die "the page links no /client-<hash>.css stylesheet"
for asset in $ASSETS; do
    encoding=$(curl -fsS -H 'Accept-Encoding: br' -o /dev/null -w '%{http_code} %{size_download}' "$BASE$asset") \
        || die "GET $asset failed"
    echo "GET $asset (br): $encoding"
done
curl -fsS -o /dev/null "$BASE/favicon.ico" || die "GET /favicon.ico failed"

grep -q 'function leadsOut' <<< "$PAGE" || die "the page lacks offline-links.js"
# The same for what the client loads by itself (pictures, fonts, styles).
LOADED=$(grep -rhoE '(src:|url\()["'"'"']?https?://[^"'"'"')]+' "$PROJECT/build" --include='*.js' --include='*.css' || true)
[ -z "$LOADED" ] || die "the client loads from off the phone: $LOADED"

# The app has no network: OfflineRequests serves the Google Fonts stylesheet
# for Ubuntu from its assets and answers anything else off the phone with a
# 404, so a new off-device link in the page would go missing in the app.
OFF_DEVICE=$(grep -oE '(src|href)="(https?:)?//[^"]*"' <<< "$PAGE" \
    | grep -vxF 'href="https://fonts.googleapis.com/css?family=Ubuntu&display=swap"' || true)
[ -z "$OFF_DEVICE" ] || die "the page links off the phone, which the app answers with a 404: $OFF_DEVICE"

# A game against a computer player, then a restart while the computer player thinks. The database must keep the
# game, and the computer player must go on by itself.
STATE="$WORK/state.json"
node "$ANDROID_DIR/smoke-play.js" "$BASE" start "$STATE" || die "playing the first generation failed"
kill $SERVER_PID
wait $SERVER_PID 2>/dev/null || true
echo "server stopped; starting it again"
start_server
node "$ANDROID_DIR/smoke-play.js" "$BASE" resume "$STATE" || die "the game did not go on after the restart"

# The app's admin button relies on the fixed server id main.js sets.
curl -fsS -o /dev/null "$BASE/admin?serverId=offline" || die "GET /admin?serverId=offline failed"

if grep -q '^network: ' "$LOG"; then
    die "the server needs the network: $(grep '^network: ' "$LOG" | sort -u | head -3)"
fi
grep -q "nobody knows whether the bots have the rules" "$LOG" && die "build/bot-rules.json is missing, see build-apk.sh"

# A bot that fails still moves by simple rules, so only the log tells that its program did not play.
if grep -qE "bot: (no good answer|plain answer|something went wrong|.*A BOT ONLY PASSES|stuck)" "$LOG"; then
    die "the computer player failed"
fi
THOUGHTS="$WORK/thoughts.txt"
grep -oE "bot: thought (work|sure|time) [0-9]+ [0-9]+ in [0-9]+ ms" "$LOG" > "$THOUGHTS" || die "the computer player never thought ahead"
awk '{n++; games += $4; ms += $7; if ($3 == "time") late++}
    END {printf "computer player: %d thoughts, mean %d ms and %d imagined games, %d stopped by time\n", n, ms / n, games / n, late}' "$THOUGHTS"

if grep -qiE "uncaught exception|TypeError|ReferenceError" "$LOG"; then
    die "the server log has errors"
fi
# main.js keeps the server's output in logs/server.log for the diagnostics bundle.
grep -q "Server is ready" "$WORK/nodejs-project/logs/server.log" || die "logs/server.log lacks the server's own output"
echo "logs/server.log: $(wc -l < "$WORK/nodejs-project/logs/server.log") lines"
echo "smoke test passed"
