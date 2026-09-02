#!/bin/bash

set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
RUNTIME_DIR="$ROOT_DIR/native-whisper"
BUILD_DIR="$ROOT_DIR/.build-whisper"
VERSION="1.7.6"
MODEL_URL="https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-tiny.bin"
CMAKE_VERSION="3.31.6"

rm -rf "$BUILD_DIR"
mkdir -p "$BUILD_DIR" "$RUNTIME_DIR"

if command -v cmake >/dev/null 2>&1; then
    CMAKE_BIN="$(command -v cmake)"
else
    curl -L --fail --retry 3 \
        "https://github.com/Kitware/CMake/releases/download/v${CMAKE_VERSION}/cmake-${CMAKE_VERSION}-macos-universal.tar.gz" \
        | tar -xz -C "$BUILD_DIR"
    CMAKE_BIN="$BUILD_DIR/cmake-${CMAKE_VERSION}-macos-universal/CMake.app/Contents/bin/cmake"
fi

curl -L --fail --retry 3 \
    "https://github.com/ggerganov/whisper.cpp/archive/refs/tags/v${VERSION}.tar.gz" \
    | tar -xz -C "$BUILD_DIR" --strip-components=1

for ARCH in arm64 x86_64; do
    "$CMAKE_BIN" -S "$BUILD_DIR" -B "$BUILD_DIR/build-$ARCH" \
        -DCMAKE_BUILD_TYPE=Release \
        -DCMAKE_OSX_ARCHITECTURES="$ARCH" \
        -DCMAKE_OSX_DEPLOYMENT_TARGET=13.0 \
        -DBUILD_SHARED_LIBS=OFF \
        -DWHISPER_BUILD_TESTS=OFF \
        -DWHISPER_BUILD_SERVER=OFF \
        -DGGML_METAL=OFF \
        -DGGML_BLAS=OFF \
        -DGGML_NATIVE=OFF
    "$CMAKE_BIN" --build "$BUILD_DIR/build-$ARCH" --config Release --target whisper-cli -j 4
done

xcrun lipo -create \
    "$BUILD_DIR/build-arm64/bin/whisper-cli" \
    "$BUILD_DIR/build-x86_64/bin/whisper-cli" \
    -output "$RUNTIME_DIR/whisper-cli"
chmod 755 "$RUNTIME_DIR/whisper-cli"

if [[ ! -f "$RUNTIME_DIR/ggml-tiny.bin" ]]; then
    curl -L --fail --retry 3 "$MODEL_URL" -o "$RUNTIME_DIR/ggml-tiny.bin"
fi

rm -rf "$BUILD_DIR"
echo "Built native-whisper/whisper-cli and downloaded ggml-tiny.bin"