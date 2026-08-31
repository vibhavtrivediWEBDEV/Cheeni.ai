#!/usr/bin/env python3
"""
Transcribe raw PCM audio from ScreenCaptureKit using faster-whisper
Converts raw PCM (16kHz, 16-bit, mono) to WAV format
"""

import sys
import os
import struct
import json
from pathlib import Path

# Add parent directory to path for imports
sys.path.insert(0, str(Path(__file__).parent.parent))

try:
    from faster_whisper import WhisperModel
except ImportError:
    print(json.dumps({"success": False, "error": "faster-whisper not installed"}))
    sys.exit(1)

def create_wav_header(data_size, sample_rate=16000, bits_per_sample=16, channels=1):
    """Create WAV file header for raw PCM data"""
    byte_rate = sample_rate * channels * bits_per_sample // 8
    block_align = channels * bits_per_sample // 8
    
    # WAV header structure
    header = bytearray()
    
    # RIFF chunk
    header.extend(b'RIFF')
    header.extend(struct.pack('<I', 36 + data_size))  # File size - 8
    header.extend(b'WAVE')
    
    # fmt chunk
    header.extend(b'fmt ')
    header.extend(struct.pack('<I', 16))  # Chunk size
    header.extend(struct.pack('<H', 1))   # Audio format (PCM)
    header.extend(struct.pack('<H', channels))
    header.extend(struct.pack('<I', sample_rate))
    header.extend(struct.pack('<I', byte_rate))
    header.extend(struct.pack('<H', block_align))
    header.extend(struct.pack('<H', bits_per_sample))
    
    # data chunk
    header.extend(b'data')
    header.extend(struct.pack('<I', data_size))
    
    return bytes(header)

def transcribe_pcm(pcm_data):
    """Transcribe raw PCM audio data"""
    try:
        # Create WAV file in memory
        wav_header = create_wav_header(len(pcm_data))
        wav_data = wav_header + pcm_data
        
        # Save to temp file
        temp_wav = f"/tmp/pcm_{os.getpid()}.wav"
        with open(temp_wav, 'wb') as f:
            f.write(wav_data)
        
        # Load model (use 'tiny' for MAXIMUM SPEED like BlackHole approach)
        model = WhisperModel("tiny", device="cpu", compute_type="int8")
        
        # Transcribe (use beam_size=1 for speed like transcribe.py)
        segments, info = model.transcribe(temp_wav, beam_size=1)
        
        # Clean up
        try:
            os.unlink(temp_wav)
        except:
            pass
        
        # Collect transcription
        text = " ".join([segment.text.strip() for segment in segments])
        
        return {
            "success": True,
            "text": text,
            "language": info.language,
            "probability": info.language_probability
        }
        
    except Exception as e:
        return {
            "success": False,
            "error": str(e)
        }

if __name__ == "__main__":
    if len(sys.argv) != 2:
        print(json.dumps({"success": False, "error": "Usage: transcribe_pcm.py <pcm_file>"}))
        sys.exit(1)
    
    pcm_file = sys.argv[1]
    
    if not os.path.exists(pcm_file):
        print(json.dumps({"success": False, "error": f"File not found: {pcm_file}"}))
        sys.exit(1)
    
    # Read raw PCM data
    with open(pcm_file, 'rb') as f:
        pcm_data = f.read()
    
    # Transcribe
    result = transcribe_pcm(pcm_data)
    print(json.dumps(result))
