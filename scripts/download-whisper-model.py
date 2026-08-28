#!/usr/bin/env python3
"""
Pre-download Whisper model for offline use
Run this ONCE with internet, then STT works offline forever
"""

from faster_whisper import WhisperModel
import os

print("🔽 Downloading Whisper 'base' model (150MB)...")
print("⚠️  This requires internet ONE TIME only")
print("✅ After download, STT will work 100% offline\n")

# This downloads the model to ~/.cache/huggingface/hub
model = WhisperModel("base", device="cpu", compute_type="int8")

print("\n✅ Model downloaded successfully!")
print("📍 Location: ~/.cache/huggingface/hub/")
print("🎤 Now you can use STT without internet!\n")
