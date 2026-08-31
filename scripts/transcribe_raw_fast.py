#!/usr/bin/env python3
"""
Convert raw PCM to WAV and transcribe (FAST like BlackHole)
Adds proper WAV header that Whisper needs
"""
import sys
import os
import json
import struct
from array import array
from faster_whisper import WhisperModel

def create_wav_header(data_size, sample_rate=48000, bits_per_sample=16, channels=1):
    """Create WAV header for raw PCM data - NOW MATCHES BlackHole rate!"""
    byte_rate = sample_rate * channels * bits_per_sample // 8
    block_align = channels * bits_per_sample // 8
    
    header = bytearray()
    # RIFF chunk
    header.extend(b'RIFF')
    header.extend(struct.pack('<I', 36 + data_size))
    header.extend(b'WAVE')
    # fmt chunk
    header.extend(b'fmt ')
    header.extend(struct.pack('<I', 16))
    header.extend(struct.pack('<H', 1))  # PCM format
    header.extend(struct.pack('<H', channels))
    header.extend(struct.pack('<I', sample_rate))
    header.extend(struct.pack('<I', byte_rate))
    header.extend(struct.pack('<H', block_align))
    header.extend(struct.pack('<H', bits_per_sample))
    # data chunk
    header.extend(b'data')
    header.extend(struct.pack('<I', data_size))
    
    return bytes(header)

def transcribe_raw_audio(raw_path):
    """Transcribe raw PCM audio file"""
    # Read raw PCM
    with open(raw_path, 'rb') as f:
        pcm_data = f.read()

    if len(pcm_data) < 2:
        raise ValueError("No system audio samples were captured")

    if len(pcm_data) % 2:
        pcm_data = pcm_data[:-1]

    samples = array('h')
    samples.frombytes(pcm_data)
    peak = max(abs(sample) for sample in samples)
    rms = (sum(sample * sample for sample in samples) / len(samples)) ** 0.5

    if peak == 0:
        raise ValueError("Captured system audio is silent. Play audible meeting audio while recording.")

    # ScreenCaptureKit can provide very quiet PCM. Lift it before Whisper while
    # preserving headroom and avoiding clipping.
    target_peak = 28000
    gain = min(20.0, target_peak / peak)
    if gain > 1.0:
        samples = array('h', (
            max(-32768, min(32767, round(sample * gain)))
            for sample in samples
        ))
        pcm_data = samples.tobytes()

    print(
        f"Audio level: samples={len(samples)}, peak={peak}, rms={rms:.1f}, gain={gain:.2f}",
        file=sys.stderr,
    )
    
    # Create WAV with header (ScreenCaptureKit: 48kHz matching system audio!)
    wav_header = create_wav_header(len(pcm_data), sample_rate=48000)
    wav_data = wav_header + pcm_data
    
    # Save to temp WAV
    temp_wav = f"/tmp/system_audio_{os.getpid()}.wav"
    with open(temp_wav, 'wb') as f:
        f.write(wav_data)
    
    # Use Whisper TINY model (FASTEST - same as BlackHole)
    model = WhisperModel("tiny", device="cpu", compute_type="int8")
    segments, info = model.transcribe(
        temp_wav,
        beam_size=1,
        vad_filter=False,
        condition_on_previous_text=False,
    )
    
    text = " ".join([segment.text.strip() for segment in segments])
    
    # Cleanup
    try:
        os.unlink(temp_wav)
    except:
        pass
    
    text = text.strip()
    if not text:
        raise ValueError(
            f"No speech detected in system audio (peak={peak}, rms={rms:.1f}). "
            "Play clear speech and record for at least 3 seconds."
        )

    return text

if __name__ == "__main__":
    if len(sys.argv) < 2:
        print(json.dumps({"success": False, "error": "No audio path provided"}))
        sys.exit(1)
    
    raw_path = sys.argv[1]
    try:
        result = transcribe_raw_audio(raw_path)
        print(json.dumps({"success": True, "text": result}))
    except Exception as e:
        print(json.dumps({"success": False, "error": str(e)}))
        sys.exit(1)
