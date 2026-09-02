#!/bin/bash

set -euo pipefail

cd "$(dirname "$0")"

echo "Building ScreenCaptureKit system audio helper..."

BUILD_DIR=".build-system-audio"
SDK_PATH="$(xcrun --sdk macosx --show-sdk-path)"
mkdir -p "$BUILD_DIR"

for ARCH in arm64 x86_64; do
    xcrun swiftc -O \
        -target "${ARCH}-apple-macos13.0" \
        -sdk "$SDK_PATH" \
        -o "$BUILD_DIR/system_audio_capture-$ARCH" \
        system_audio_screencapture.swift \
        -framework ScreenCaptureKit \
        -framework AVFoundation
done

xcrun lipo -create \
    "$BUILD_DIR/system_audio_capture-arm64" \
    "$BUILD_DIR/system_audio_capture-x86_64" \
    -output system_audio_capture
chmod 755 system_audio_capture
rm -rf "$BUILD_DIR"

echo "Built native-audio/system_audio_capture"
