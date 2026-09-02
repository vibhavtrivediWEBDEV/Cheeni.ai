#!/bin/bash

set -euo pipefail

cd "$(dirname "$0")"

echo "Building macOS Vision OCR helper..."

BUILD_DIR=".build-vision-ocr"
SDK_PATH="$(xcrun --sdk macosx --show-sdk-path)"
mkdir -p "$BUILD_DIR"

for ARCH in arm64 x86_64; do
    xcrun swiftc -O \
        -target "${ARCH}-apple-macos13.0" \
        -sdk "$SDK_PATH" \
        -o "$BUILD_DIR/vision_ocr-$ARCH" \
        vision_ocr.swift \
        -framework AppKit \
        -framework Vision
done

xcrun lipo -create \
    "$BUILD_DIR/vision_ocr-arm64" \
    "$BUILD_DIR/vision_ocr-x86_64" \
    -output vision_ocr
chmod 755 vision_ocr
rm -rf "$BUILD_DIR"

echo "Built native-ocr/vision_ocr"