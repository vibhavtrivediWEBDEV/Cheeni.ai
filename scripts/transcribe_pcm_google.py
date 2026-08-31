#!/usr/bin/env python3
"""
Transcribe raw PCM audio using Google Speech Recognition (FREE, FAST)
Same approach as BlackHole - no Whisper model, just Google API
"""

import sys
import os
import struct
import json
import speech_recognition as sr
from pathlib import Path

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

def transcribe_pcm_google(pcm_data):
    """Transcribe raw PCM audio data using Google Speech Recognition"""
    try:
        # Create WAV file in memory
        wav_header = create_wav_header(len(pcm_data))
        wav_data = wav_header + pcm_data
        
        # Save to temp file
        temp_wav = f"/tmp/pcm_google_{os.getpid()}.wav"
        with open(temp_wav, 'wb') as f:
            f.write(wav_data)
        
        # Use Google Speech Recognition (FREE and FAST)
        r = sr.Recognizer()
        with sr.AudioFile(temp_wav) as source:
            # Adjust for ambient noise
            r.adjust_for_ambient_noise(source, duration=0.5)
            # Record the audio
            audio = r.record(source)
            
            # Transcribe using Google Speech Recognition
            try:
                text = r.recognize_google(audio)
                
                # Clean up
                try:
                    os.unlink(temp_wav)
                except:
                    pass
                
                return {
                    "success": True,
                    "text": text,
                    "engine": "google"
                }
            except sr.UnknownValueError:
                return {
                    "success": True,
                    "text": "",
                    "engine": "google",
                    "note": "Could not understand audio"
                }
            except sr.RequestError as e:
                return {
                    "success": False,
                    "error": f"Google Speech Recognition error: {str(e)}"
                }
        
    except Exception as e:
        return {
            "success": False,
            "error": str(e)
        }

if __name__ == "__main__":
    if len(sys.argv) != 2:
        print(json.dumps({"success": False, "error": "Usage: transcribe_pcm_google.py <pcm_file>"}))
        sys.exit(1)
    
    pcm_file = sys.argv[1]
    
    if not os.path.exists(pcm_file):
        print(json.dumps({"success": False, "error": f"File not found: {pcm_file}"}))
        sys.exit(1)
    
    # Read raw PCM data
    with open(pcm_file, 'rb') as f:
        pcm_data = f.read()
    
    # Transcribe
    result = transcribe_pcm_google(pcm_data)
    print(json.dumps(result))
