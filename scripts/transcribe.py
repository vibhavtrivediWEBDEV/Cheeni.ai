#!/usr/bin/env python3
import sys
import json
from faster_whisper import WhisperModel

def transcribe(audio_path):
    """Transcribe audio file using faster-whisper"""
    # Use 'tiny' model for MAXIMUM SPEED (sacrifices some accuracy)
    # Options: 'tiny' (fastest), 'base', 'small', 'medium'
    model = WhisperModel("tiny", device="cpu", compute_type="int8")
    segments, info = model.transcribe(audio_path, beam_size=1)
    text = " ".join([segment.text for segment in segments])
    return text.strip()

if __name__ == "__main__":
    if len(sys.argv) < 2:
        print(json.dumps({"success": False, "error": "No audio path provided"}))
        sys.exit(1)
    
    audio_path = sys.argv[1]
    try:
        result = transcribe(audio_path)
        print(json.dumps({"success": True, "text": result}))
    except Exception as e:
        print(json.dumps({"success": False, "error": str(e)}))
