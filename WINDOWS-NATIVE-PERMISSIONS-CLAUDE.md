# SmartyAI Native Capture and Windows Permissions Brief

This document describes what SmartyAI currently uses for microphone input, speaker/system audio, and screenshot OCR on macOS and Windows. It also lists the Windows permission gaps and provides a prompt that can be sent directly to Claude.

## Product and security constraints

- SmartyAI is an Electron 33 CommonJS desktop application.
- Renderer windows use context isolation, sandboxing, and disabled Node integration.
- Privileged work stays in the main process, platform adapters, or native helpers.
- Renderer access is exposed through narrow APIs in `preload.js`.
- Capture starts only after an explicit user action and capability grant.
- A permission must not be reported as granted merely because a provider binary or API exists.
- macOS and Windows behavior must be reported separately.

## Current implementation summary

| Capability | macOS implementation | Windows implementation |
|---|---|---|
| Microphone capture | Renderer Web Audio/getUserMedia, macOS TCC microphone permission, bundled Whisper CLI | Renderer Web Audio/getUserMedia, Windows microphone privacy controls, bundled `native-whisper-win/whisper-cli.exe` |
| Speaker/system audio | ScreenCaptureKit helper `native-audio/system_audio_capture`, then bundled Whisper | Electron desktop source plus Chromium desktop audio constraints, using Windows/WASAPI loopback internally, then bundled Windows Whisper |
| Screenshot capture | Electron `desktopCapturer`, selected display thumbnail | Electron `desktopCapturer`, selected display thumbnail |
| Screenshot OCR | Bundled Apple Vision helper `native-ocr/vision_ocr` | PowerShell/WinRT adapter `native-ocr/windows_ocr.ps1` using `Windows.Media.Ocr` |

In this document, **speaker audio** means system playback/loopback audio. It does not mean recording from a physical speaker through the microphone.

## macOS details

### Microphone

- Permission API: `systemPreferences.getMediaAccessStatus('microphone')` and `systemPreferences.askForMediaAccess('microphone')` in `main.js`.
- Runtime capture: renderer `navigator.mediaDevices.getUserMedia({ audio: true })`.
- Transcription: bundled `native-whisper/whisper-cli` and model.
- Required declaration: `NSMicrophoneUsageDescription` in `Info.plist`.
- User-facing OS control: System Settings > Privacy & Security > Microphone.

### Speaker/system audio

- Provider: `src/audio/macAudioProvider.js`.
- Native path: `swift-audio-helper-production.js` to `native-audio/system_audio_capture`.
- Apple framework: ScreenCaptureKit.
- Transcription: captured PCM is sent to bundled Whisper.
- Required declarations include `NSAudioCaptureUsageDescription` and `NSScreenCaptureUsageDescription` in `Info.plist`.
- Screen Recording or system-audio authorization can require a Settings change and application restart.

### Screenshot and OCR

- Screenshot: `src/services/screenshotService.js` calls Electron `desktopCapturer.getSources({ types: ['screen'] })`.
- Permission check/request: `systemPreferences.getMediaAccessStatus('screen')`; source enumeration triggers the macOS flow, and the app can open Screen Recording settings.
- OCR: bundled Swift executable `native-ocr/vision_ocr` uses Apple Vision.
- User-facing OS control: System Settings > Privacy & Security > Screen Recording.

## Windows details

### Microphone

- Capture: renderer `navigator.mediaDevices.getUserMedia({ audio: true })`.
- Electron session handlers in `main.js` allow `media` only for trusted local renderer files.
- Transcription: renderer audio is converted to 16 kHz mono WAV and passed to bundled `native-whisper-win/whisper-cli.exe`.
- Windows controls that can block capture:
  - Settings > Privacy & security > Microphone > Microphone access.
  - Let apps access your microphone.
  - Let desktop apps access your microphone.
  - Device disabled, missing, disconnected, or unavailable to the current session.
- Current weakness: `requestMicrophoneAccess()` treats any status other than `denied` or `restricted` as granted on Windows. The real proof is successfully opening a live audio track and confirming it is not immediately ended or muted.

### Speaker/system audio

- Source selection: `src/platform/windowsNode.js` enumerates Electron desktop sources and accepts only an ID beginning with `screen:`.
- Provider: `src/audio/windowsAudioProvider.js` returns an `electron-loopback` renderer capture request.
- Renderer capture uses `navigator.mediaDevices.getUserMedia()` with:
  - `chromeMediaSource: 'desktop'`
  - `chromeMediaSourceId: sourceId`
- Audio is converted to WAV and transcribed using the bundled Windows Whisper runtime.
- There normally is no single Windows privacy permission named "speaker recording." This path is playback loopback capture, commonly backed by WASAPI loopback through Chromium/Electron.
- Capture may still fail because of no active/default output device, protected/DRM content, exclusive-mode devices, Remote Desktop/virtual audio behavior, driver problems, or Electron version limitations.
- Current weakness: onboarding currently treats provider availability as permission success. Availability proves that source selection code exists, not that an audio track can actually be opened and deliver samples.

### Screenshot and OCR

- Screenshot: shared Electron `desktopCapturer` service captures a selected display.
- OCR adapter: `native-ocr/windows_ocr.ps1` loads `Windows.Media.Ocr.OcrEngine`, opens the captured PNG, and calls `RecognizeAsync`.
- OCR depends on installed Windows OCR language packs.
- Windows does not have the same Screen Recording TCC permission used by macOS. Depending on the chosen API, Windows may show a capture picker, a capture indicator/border, or rely on desktop-app behavior.
- Current implementation uses Electron desktop source enumeration and currently reports Windows screen permission as granted without proving that a screenshot was captured.
- Current weakness: permission verification should perform a user-initiated, one-shot capture probe and verify a non-empty image. OCR readiness should be checked separately from screen-capture readiness.

## Existing permission architecture

`main.js` registers capability gates for:

- `microphone.capture`
- `system.audio`
- `screen.capture`
- `screen.capture.image`

Electron session permission handlers allow `media` and `display-capture` only when `isTrustedWebContents()` confirms that the caller is a trusted local renderer page.

The onboarding page performs Windows media probes, and contract coverage exists in:

- `scripts/verify-capability-manager.js`
- `scripts/verify-platform-nodes.js`
- `scripts/verify-audio-providers.js`
- `scripts/verify-windows-contracts.js`

These are contract tests. They do not replace clean-machine tests on physical Windows hardware.

## What Windows should do

There is no honest one-click API that silently grants every Windows permission. The application should request or verify each capability after a clear user action.

1. **Microphone:** call `getUserMedia({ audio: true })`, require a live audio track, handle `NotAllowedError`, `NotFoundError`, `NotReadableError`, and timeout separately, then stop the probe track.
2. **System audio:** select an allowed display source, request the desktop audio track, require a live audio track, collect a short sample, then stop all tracks. Do not equate provider availability with permission success.
3. **Screenshot:** perform one explicit capture, require a non-empty image, and report capture failure separately from OCR failure.
4. **OCR:** check that a WinRT OCR engine can be created for the requested language. If unavailable, direct the user to install the matching Windows language/OCR feature.
5. **Recovery:** provide buttons that open the relevant Windows Settings pages where possible, but do not claim the application can enable privacy toggles itself.
6. **State:** store only the user's capability decision securely. Re-probe runtime readiness because devices, policies, drivers, and privacy settings can change.
7. **Security:** retain the trusted-renderer origin check and validate every IPC payload. Never grant media or display capture to arbitrary web content.

## Questions for Claude

Copy the prompt below and include this repository or the relevant files.

```text
I have an Electron 33 CommonJS application named SmartyAI. Review the implementation facts and propose the smallest secure Windows-native implementation that reliably requests, verifies, and recovers microphone, system playback audio, and screenshot/OCR capabilities.

Current macOS implementation:
- Microphone: Electron systemPreferences/TCC + renderer getUserMedia + bundled Whisper.
- System audio: bundled ScreenCaptureKit Swift helper + bundled Whisper.
- Screenshot: Electron desktopCapturer + bundled Apple Vision OCR.
- Info.plist declares microphone, audio capture, and screen capture usage descriptions.

Current Windows implementation:
- Microphone: renderer getUserMedia, WAV encoding, bundled whisper-cli.exe.
- System audio: Electron desktop screen source + chromeMediaSource desktop constraints, expected to use Chromium/WASAPI loopback, then bundled Whisper.
- Screenshot: Electron desktopCapturer.
- OCR: PowerShell adapter using Windows.Media.Ocr and installed OCR language packs.
- Electron permission handlers allow media/display-capture only for trusted local renderer files.

Current problems:
- Windows microphone permission is considered granted from a coarse status instead of a successful live-track probe.
- System-audio provider availability is considered granted without opening a live audio track or checking samples.
- Windows screen permission is always reported true without a one-shot capture probe.
- Screen capture readiness and WinRT OCR readiness are not reported separately.

Please answer with:
1. The correct Windows permission model for Win32/Electron desktop apps. Clearly state which capabilities have OS privacy toggles, Electron/Chromium prompts, pickers, or no grantable permission.
2. Whether Electron desktopCapturer plus Chromium desktop audio is a supported/reliable WASAPI loopback strategy in Electron 33, including version-specific APIs such as session.setDisplayMediaRequestHandler and useSystemPicker where appropriate.
3. A recommended architecture that preserves contextIsolation, sandboxing, disabled Node integration, trusted-renderer checks, narrow preload APIs, and explicit user consent.
4. Concrete CommonJS code changes for main.js, preload.js, and the renderer to request and verify each capability independently.
5. Exact error handling and Windows Settings deep links for microphone privacy, sound devices, screenshot/display capture, and OCR language packs where supported.
6. Whether package manifests, app capabilities, code signing, MSIX identity, or installer changes are required for NSIS and portable Win32 builds. Do not suggest UWP declarations unless they genuinely apply to unpackaged Electron apps.
7. A physical clean-machine Windows 10/11 test matrix covering allowed, denied, no device, disabled device, multiple monitors, DPI scaling, RDP, protected content, missing OCR language, and restart/recovery behavior.
8. Any places where Windows cannot provide a single native permission prompt. Do not claim that permissions can be silently enabled or bypassed.

Relevant files:
- main.js
- preload.js
- public/onboarding.html
- public/index-stt-only.html
- src/platform/windowsNode.js
- src/audio/windowsAudioProvider.js
- src/services/screenshotService.js
- native-ocr/windows_ocr.ps1
- system-audio-capture.js
- scripts/verify-windows-contracts.js
- package.json

Prefer built-in Windows and Electron APIs. Avoid Python, FFmpeg, Tesseract, cloud capture, broad renderer privileges, or a second screenshot pipeline unless there is a demonstrated technical requirement.
```

## Windows validation checklist

- Test on clean Windows 10 and Windows 11 x64 machines, not only a development VM.
- Test NSIS-installed and portable builds separately.
- Test microphone allow, deny, revoke, no-device, muted-track, and busy-device states.
- Test system audio with speakers, headphones, multiple outputs, silence, active playback, RDP, and protected content.
- Test screenshots on one and multiple monitors at 100%, 125%, 150%, and mixed DPI.
- Test OCR with supported English/Hindi packs and with the requested OCR language missing.
- Confirm every capture starts only after a visible user action and stops all media tracks.
- Confirm remote pages cannot receive `media`, `display-capture`, or privileged IPC access.
- Confirm errors state whether failure occurred in permission, source selection, capture, transcription, or OCR.

## Relevant repository checks

Run these after implementation:

```bash
node --check main.js
node --check preload.js
npm run test:capabilities
npm run test:platform
npm run test:audio
npm run test:windows
npm run test:native-runtime
```

Packaging and physical Windows permission prompts still require real Windows validation; macOS cannot prove those runtime behaviors.