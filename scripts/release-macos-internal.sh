#!/bin/bash

set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT_DIR"

VERSION="$(node -p "require('./package.json').version")"
STAGING_DIR="$(mktemp -d)"
MOUNT_DIR="$(mktemp -d)"

cleanup() {
  hdiutil detach "$MOUNT_DIR" -quiet 2>/dev/null || true
  rm -rf "$STAGING_DIR" "$MOUNT_DIR"
}
trap cleanup EXIT

npm run test:release
CSC_IDENTITY_AUTO_DISCOVERY=false npx electron-builder --mac --x64 --arm64 --dir

for architecture in arm64 x64; do
  if [[ "$architecture" == "arm64" ]]; then
    app_bundle="dist/mac-arm64/SmartyAI.app"
  else
    app_bundle="dist/mac/SmartyAI.app"
  fi

  codesign --force --deep --sign - \
    --entitlements entitlements.mac.adhoc.plist \
    "$app_bundle"
  codesign --verify --deep --strict --verbose=2 "$app_bundle"

  architecture_stage="$STAGING_DIR/$architecture"
  mkdir -p "$architecture_stage"
  ditto "$app_bundle" "$architecture_stage/SmartyAI.app"
  ln -s /Applications "$architecture_stage/Applications"

  disk_image="dist/SmartyAI-${VERSION}-mac-${architecture}-internal.dmg"
  rm -f "$disk_image" "$disk_image.sha256"
  hdiutil create \
    -volname "SmartyAI Internal" \
    -srcfolder "$architecture_stage" \
    -ov \
    -format UDZO \
    "$disk_image"
  shasum -a 256 "$disk_image" > "$disk_image.sha256"

  mkdir -p "$MOUNT_DIR"
  hdiutil attach "$disk_image" -nobrowse -readonly -mountpoint "$MOUNT_DIR" -quiet
  mounted_app="$MOUNT_DIR/SmartyAI.app"
  unpacked_resources="$mounted_app/Contents/Resources/app.asar.unpacked"
  if [[ "$architecture" == "arm64" ]]; then
    architecture_pattern="arm64"
  else
    architecture_pattern="x86_64"
  fi

  codesign --verify --deep --strict --verbose=2 "$mounted_app"
  file "$mounted_app/Contents/MacOS/SmartyAI" | grep -q "$architecture_pattern"
  test -x "$unpacked_resources/native-whisper/whisper-cli"
  test -f "$unpacked_resources/native-whisper/ggml-tiny.bin"
  test -x "$unpacked_resources/native-ocr/vision_ocr"
  test -x "$unpacked_resources/native-audio/system_audio_capture"
  hdiutil detach "$MOUNT_DIR" -quiet
done

echo "Internal test DMGs and SHA-256 files are ready in dist/."
echo "These builds are ad-hoc signed, not Apple notarized. See FRIEND-INSTALL.md."