#!/usr/bin/env python3
import json
import os
import struct
import sys
import tempfile
from array import array

from faster_whisper import WhisperModel


def raw_pcm_to_wav(raw_path):
    with open(raw_path, "rb") as raw_file:
        pcm_data = raw_file.read()

    if len(pcm_data) < 2:
        raise ValueError("No system audio samples were captured")
    if len(pcm_data) % 2:
        pcm_data = pcm_data[:-1]

    samples = array("h")
    samples.frombytes(pcm_data)
    peak = max(abs(sample) for sample in samples)
    if peak == 0:
        raise ValueError("Captured system audio is silent. Play audible meeting audio while recording.")

    gain = min(20.0, 28000 / peak)
    if gain > 1.0:
        samples = array("h", (
            max(-32768, min(32767, round(sample * gain)))
            for sample in samples
        ))
        pcm_data = samples.tobytes()

    wav_path = os.path.join(
        tempfile.gettempdir(),
        f"system_audio_{os.getpid()}_{os.path.basename(raw_path)}.wav",
    )
    data_size = len(pcm_data)
    header = b"".join((
        b"RIFF", struct.pack("<I", 36 + data_size), b"WAVEfmt ",
        struct.pack("<IHHIIHH", 16, 1, 1, 48000, 96000, 2, 16),
        b"data", struct.pack("<I", data_size),
    ))
    with open(wav_path, "wb") as wav_file:
        wav_file.write(header + pcm_data)
    return wav_path


def send(payload):
    print(json.dumps(payload), flush=True)


model = WhisperModel("tiny", device="cpu", compute_type="int8")
send({"status": "ready"})

WHISPER_LANGUAGES = {"en", "hi", "pt", "es", "zh"}

for line in sys.stdin:
    request = None
    wav_path = None
    try:
        request = json.loads(line)
        audio_path = request["path"]
        transcription_path = audio_path
        if request.get("format") == "raw":
            wav_path = raw_pcm_to_wav(audio_path)
            transcription_path = wav_path

        requested_language = request.get("language", "en")
        whisper_language = requested_language if requested_language in WHISPER_LANGUAGES else None

        segments, _ = model.transcribe(
            transcription_path,
            beam_size=1,
            vad_filter=False,
            condition_on_previous_text=False,
            language=whisper_language,
            task="transcribe",
        )
        text = " ".join(segment.text.strip() for segment in segments).strip()
        if not text:
            raise ValueError("No speech detected in the captured audio")
        send({"id": request["id"], "success": True, "text": text})
    except Exception as error:
        send({
            "id": request.get("id") if request else None,
            "success": False,
            "error": str(error),
        })
    finally:
        if wav_path:
            try:
                os.unlink(wav_path)
            except OSError:
                pass