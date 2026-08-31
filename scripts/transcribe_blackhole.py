#!/usr/bin/env python3
"""
Capture audio from BlackHole virtual device and transcribe
This is the PROVEN approach that works!
"""

import pyaudio
import struct
import json
import os
import sys
from faster_whisper import WhisperModel

# Audio settings (BlackHole default)
CHUNK = 1024
FORMAT = pyaudio.paInt16
CHANNELS = 1
RATE = 48000  # BlackHole default
RECORD_SECONDS = 2  # Capture 2 seconds at a time

def find_blackhole_device():
    """Find BlackHole audio device"""
    p = pyaudio.PyAudio()
    device_index = None
    
    for i in range(p.get_device_count()):
        info = p.get_device_info_by_index(i)
        if 'blackhole' in info['name'].lower():
            device_index = i
            print(f"✅ Found BlackHole at index {i}: {info['name']}", file=sys.stderr)
            break
    
    p.terminate()
    return device_index

def capture_and_transcribe():
    """Capture from BlackHole and transcribe"""
    # Find BlackHole device
    device_index = find_blackhole_device()
    
    if device_index is None:
        return {
            "success": False,
            "error": "BlackHole device not found. Install from https://existential.audio/blackhole/"
        }
    
    # Initialize PyAudio
    p = pyaudio.PyAudio()
    
    try:
        # Open stream from BlackHole
        stream = p.open(
            format=FORMAT,
            channels=CHANNELS,
            rate=RATE,
            input=True,
            input_device_index=device_index,
            frames_per_buffer=CHUNK
        )
        
        print("🎵 Capturing from BlackHole...", file=sys.stderr)
        
        # Read audio data
        frames = []
        for _ in range(0, int(RATE / CHUNK * RECORD_SECONDS)):
            data = stream.read(CHUNK, exception_on_overflow=False)
            frames.append(data)
        
        # Close stream
        stream.stop_stream()
        stream.close()
        p.terminate()
        
        # Combine frames
        raw_audio = b''.join(frames)
        
        # Save to temp WAV file (convert from 48kHz to 16kHz for Whisper)
        temp_wav = f"/tmp/blackhole_{os.getpid()}.wav"
        
        # Create WAV header for 16kHz (resample)
        import subprocess
        temp_raw = f"/tmp/blackhole_raw_{os.getpid()}.raw"
        
        # Save raw audio
        with open(temp_raw, 'wb') as f:
            f.write(raw_audio)
        
        # Resample to 16kHz using ffmpeg
        subprocess.run([
            'ffmpeg', '-y', '-f', 's16le', '-ar', str(RATE), '-ac', '1',
            '-i', temp_raw, '-ar', '16000', temp_wav
        ], capture_output=True)
        
        # Transcribe with Whisper TINY (fast!)
        model = WhisperModel("tiny", device="cpu", compute_type="int8")
        segments, info = model.transcribe(temp_wav, beam_size=1)
        
        text = " ".join([segment.text.strip() for segment in segments])
        
        # Cleanup
        os.unlink(temp_raw)
        os.unlink(temp_wav)
        
        return {
            "success": True,
            "text": text,
            "language": info.language
        }
        
    except Exception as e:
        return {
            "success": False,
            "error": str(e)
        }

if __name__ == "__main__":
    result = capture_and_transcribe()
    print(json.dumps(result))
