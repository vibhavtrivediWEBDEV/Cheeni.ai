#!/bin/bash

set -euo pipefail

cd "$(dirname "$0")"

echo "Building ScreenCaptureKit system audio helper..."

swiftc -O \
    -o system_audio_capture \
    system_audio_screencapture.swift \
    -framework ScreenCaptureKit \
    -framework AVFoundation

echo "Built native-audio/system_audio_capture"
