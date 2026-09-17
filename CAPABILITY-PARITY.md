# SmartyAI Capability Parity

Microphone transcription, system audio, and screenshot OCR on macOS versus Windows:

---

## macOS (current implementation)

| Area | Helper | Input format | Notes |
|------|--------|--------------|-------|
| Microphone transcription | `native-whisper/whisper-cli` | Raw PCM from macOS AV routed through renderer or WAV | Bundled Whisper runtime |
| System audio transcription | `swift-audio-helper-production.js` → `native-audio/system_audio_capture` | Raw PCM via ScreenCaptureKit | macOS-only helper |
| Screenshot OCR | `native-ocr/vision_ocr` (Apple Vision) | PNG image path | Bundled Swift helper |

---

## Windows (current implementation)

| Area | Helper | Input format | Notes |
|------|--------|--------------|-------|
| Microphone transcription | `native-whisper-win/whisper-cli.exe` | Renderer PCM encoded as 16 kHz mono WAV | Bundled Whisper runtime |
| System audio transcription | Renderer capture + desktop source (`electron-loopback`) | Renderer PCM encoded as WAV | Works via Electron API |
| Screenshot OCR | `native-ocr/windows_ocr.ps1` | PNG image path | Uses built-in Windows OCR and installed language packs |

---

## Windows microphone transcription
- The renderer captures microphone PCM with Web Audio.
- It downsamples the recording to 16 kHz mono WAV before invoking the bundled Windows Whisper runtime.
- No FFmpeg runtime or network transcription provider is required.

## Windows screenshot OCR
- The existing Electron screenshot service captures the selected display once and writes a temporary PNG.
- The Windows adapter passes that PNG to `Windows.Media.Ocr` and returns the same JSON contract as the macOS Vision helper.
- No Python, Tesseract, second screenshot implementation, or network OCR provider is required.
- Recognition depends on OCR language packs installed in Windows Settings.

---

## Summary
- macOS uses bundled native runtimes (Whisper, Vision OCR, ScreenCaptureKit).
- Windows uses its bundled Whisper runtime for microphone and system audio.
- Windows screenshot OCR reuses the shared capture pipeline with the built-in WinRT provider.
- Windows microphone, system audio, and OCR still require clean-machine validation.
