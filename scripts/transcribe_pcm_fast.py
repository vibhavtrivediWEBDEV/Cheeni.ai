#!/usr/bin/env python3
"""
FAST transcription for system audio using Google Web Speech API
NO Whisper model - direct API call like BlackHole approach
"""

import sys
import os
import struct
import json
import requests
import tempfile

def create_wav_file(pcm_data, sample_rate=16000):
    """Create WAV file from raw PCM"""
    bits_per_sample = 16
    channels = 1
    byte_rate = sample_rate * channels * bits_per_sample // 8
    block_align = channels * bits_per_sample // 8
    
    # WAV header
    header = bytearray()
    header.extend(b'RIFF')
    header.extend(struct.pack('<I', 36 + len(pcm_data)))
    header.extend(b'WAVE')
    header.extend(b'fmt ')
    header.extend(struct.pack('<I', 16))
    header.extend(struct.pack('<H', 1))  # PCM
    header.extend(struct.pack('<H', channels))
    header.extend(struct.pack('<I', sample_rate))
    header.extend(struct.pack('<I', byte_rate))
    header.extend(struct.pack('<H', block_align))
    header.extend(struct.pack('<H', bits_per_sample))
    header.extend(b'data')
    header.extend(struct.pack('<I', len(pcm_data)))
    
    return bytes(header) + pcm_data

def transcribe_google_web(pcm_data):
    """
    Use Google Cloud Speech-to-Text API
    Fast and accurate, requires internet
    """
    try:
        wav_data = create_wav_file(pcm_data)
        
        # Save to temp file
        temp_wav = tempfile.NamedTemporaryFile(suffix='.wav', delete=False)
        temp_wav.write(wav_data)
        temp_wav.close()
        
        # Use SpeechRecognition library
        import speech_recognition as sr
        r = sr.Recognizer()
        
        with sr.AudioFile(temp_wav.name) as source:
            audio_data = r.record(source)
            
            try:
                # Google Web Speech API (FREE)
                text = r.recognize_google(audio_data, language='en-US')
                
                # Cleanup
                os.unlink(temp_wav.name)
                
                return {
                    "success": True,
                    "text": text,
                    "engine": "google-web"
                }
                
            except sr.UnknownValueError:
                return {
                    "success": True,
                    "text": "",
                    "engine": "google-web",
                    "note": "Could not understand audio"
                }
                
            except sr.RequestError as e:
                # Fallback to offline recognition
                return transcribe_offline(pcm_data, str(e))
                
    except Exception as e:
        return {
            "success": False,
            "error": str(e)
        }

def transcribe_offline(pcm_data, error_msg):
    """
    Fallback: Use faster-whisper tiny model (offline)
    """
    try:
        from faster_whisper import WhisperModel
        
        wav_data = create_wav_file(pcm_data)
        temp_wav = tempfile.NamedTemporaryFile(suffix='.wav', delete=False)
        temp_wav.write(wav_data)
        temp_wav.close()
        
        # Use fastest model
        model = WhisperModel("tiny", device="cpu", compute_type="int8")
        segments, info = model.transcribe(temp_wav.name, beam_size=1)
        
        text = " ".join([segment.text.strip() for segment in segments])
        
        # Cleanup
        os.unlink(temp_wav.name)
        
        return {
            "success": True,
            "text": text,
            "language": info.language,
            "engine": "whisper-tiny",
            "fallback_reason": error_msg
        }
        
    except Exception as e:
        return {
            "success": False,
            "error": f"Google API failed: {error_msg}. Whisper failed: {str(e)}"
        }

if __name__ == "__main__":
    if len(sys.argv) != 2:
        print(json.dumps({"success": False, "error": "Usage: transcribe_pcm_fast.py <pcm_file>"}))
        sys.exit(1)
    
    pcm_file = sys.argv[1]
    
    if not os.path.exists(pcm_file):
        print(json.dumps({"success": False, "error": f"File not found: {pcm_file}"}))
        sys.exit(1)
    
    # Read PCM
    with open(pcm_file, 'rb') as f:
        pcm_data = f.read()
    
    # Transcribe (try Google first, fallback to Whisper)
    result = transcribe_google_web(pcm_data)
    print(json.dumps(result))
