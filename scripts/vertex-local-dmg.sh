#!/bin/bash
# Local Vertex test: starts Smarty-Backend (Gemini via LLM_* in its .env) on :8080,
# builds an ad-hoc signed SmartyAI DMG for this Mac, mounts it and launches the
# app pointed at the local backend with a separate profile.
set -euo pipefail

CHEENI="$(cd "$(dirname "$0")/.." && pwd)"
BACKEND="$(cd "$CHEENI/../Smarty-Backend" && pwd)"
if [[ "$(uname -m)" == "arm64" ]]; then ARCH=arm64; APP_DIR="dist/mac-arm64"; else ARCH=x64; APP_DIR="dist/mac"; fi
VERSION="$(node -p "require('$CHEENI/package.json').version")"
LOG=/tmp/smarty-backend-vertex.log
PROFILE="$HOME/Library/Application Support/smartyai-vertex-test"
VOLUME="SmartyAI Vertex Test"

echo "== 1/5 Vertex credential check"
cd "$BACKEND"
[[ -d node_modules ]] || npm ci
node scripts/test-llm-provider.mjs

echo "== 2/5 Local backend on :8080"
if [[ -f /tmp/smarty-backend-vertex.pid ]] && kill -0 "$(cat /tmp/smarty-backend-vertex.pid)" 2>/dev/null \
   && curl -sf http://localhost:8080/health >/dev/null; then
  echo "Pichhla local backend abhi bhi chal raha hai, wahi use kar rahe hain."
elif curl -sf http://localhost:8080/health >/dev/null; then
  echo "Port 8080 pe SmartyAI backend pehle se chal raha hai (khud chalaya hua), wahi use kar rahe hain."
elif lsof -ti tcp:8080 >/dev/null 2>&1; then
  echo "Port 8080 pe koi aur process chal raha hai. Use band karke dobara chalao:"; lsof -i tcp:8080; exit 1
else
  PORT=8080 nohup node index.js > "$LOG" 2>&1 &
  echo $! > /tmp/smarty-backend-vertex.pid
fi
for _ in $(seq 1 30); do curl -sf http://localhost:8080/health >/dev/null && break; sleep 1; done
curl -sf http://localhost:8080/health >/dev/null || { echo "Backend start nahi hua:"; cat "$LOG"; exit 1; }
grep 'AI provider' "$LOG" || true

DMG="$CHEENI/dist/SmartyAI-${VERSION}-mac-${ARCH}-vertex-local.dmg"
if [[ -f "$DMG" && "${REBUILD:-0}" != "1" ]]; then
  echo "== 3-4/5 DMG pehle se bani hai ($DMG), build skip. Naya build chahiye toh: REBUILD=1 bash $0"
else
echo "== 3/5 Build SmartyAI.app ($ARCH)"
cd "$CHEENI"
[[ -d node_modules ]] || npm ci
launch_from_source() {
  echo
  echo "DMG build nahi hua. App ko seedha source se khol rahe hain (backend: http://localhost:8080)."
  if [[ ! -d node_modules/electron/dist/Electron.app/Contents/Frameworks ]]; then
    rm -rf node_modules/electron/dist node_modules/electron/path.txt
    node node_modules/electron/install.js
  fi
  if [[ ! -d node_modules/electron/dist/Electron.app/Contents/Frameworks ]]; then
    echo "Electron poora download nahi hua, source se bhi nahi khul sakta. Upar ka error bhejo."; exit 1
  fi
  mkdir -p "$PROFILE"
  SMARTYAI_BACKEND_URL=http://localhost:8080 nohup node_modules/.bin/electron . --user-data-dir="$PROFILE" \
    > /tmp/smartyai-vertex-app.log 2>&1 &
  echo "App log: tail -f /tmp/smartyai-vertex-app.log"
  echo "Backend log: tail -f $LOG"
  exit 0
}

if ! DEBUG=electron-builder CSC_IDENTITY_AUTO_DISCOVERY=false npx electron-builder --mac "--$ARCH" --dir \
     > /tmp/smartyai-electron-builder.log 2>&1; then
  echo "electron-builder fail hua. Log ka last hissa:"; tail -40 /tmp/smartyai-electron-builder.log
  launch_from_source
fi
# Desktop is often synced by iCloud/File Provider, which keeps re-adding Finder
# xattrs ("detritus not allowed"). Copy the app to /tmp without xattrs and sign there.
STAGE="$(mktemp -d /tmp/smartyai-dmg.XXXXXX)"
ditto --norsrc --noextattr --noqtn "$APP_DIR/SmartyAI.app" "$STAGE/SmartyAI.app"
xattr -cr "$STAGE/SmartyAI.app"
codesign --force --deep --sign - --entitlements entitlements.mac.adhoc.plist "$STAGE/SmartyAI.app"
codesign --verify --deep --strict "$STAGE/SmartyAI.app"
echo "Signed OK"

echo "== 4/5 Create DMG"
ln -s /Applications "$STAGE/Applications"
DMG="$CHEENI/dist/SmartyAI-${VERSION}-mac-${ARCH}-vertex-local.dmg"
hdiutil detach "/Volumes/$VOLUME" -quiet 2>/dev/null || true
hdiutil create -volname "$VOLUME" -srcfolder "$STAGE" -ov -format UDZO "$DMG"
rm -rf "$STAGE"
fi

echo "== 5/5 Mount + launch (backend: http://localhost:8080)"
if [[ ! -d "/Volumes/$VOLUME/SmartyAI.app" ]]; then hdiutil attach "$DMG" -quiet; fi
open "/Volumes/$VOLUME"
mkdir -p "$PROFILE"
SMARTYAI_BACKEND_URL=http://localhost:8080 nohup "/Volumes/$VOLUME/SmartyAI.app/Contents/MacOS/SmartyAI" \
  --user-data-dir="$PROFILE" > /tmp/smartyai-vertex-app.log 2>&1 &

echo
echo "DMG: $DMG"
echo "Backend log: tail -f $LOG"
echo "Backend band karna: kill \$(cat /tmp/smarty-backend-vertex.pid)"
