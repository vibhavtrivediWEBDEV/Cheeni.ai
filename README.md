# SmartyAI Desktop

SmartyAI is a desktop conversation assistant built with Electron. It provides a multi-display overlay, contextual AI chat, screenshot OCR, microphone transcription, and capability-gated desktop actions.

## Supported Platforms

| Feature | macOS 13+ | Windows 10/11 x64 |
| --- | --- | --- |
| Overlay and AI chat | Supported | Supported |
| Encrypted local profile and grants | Keychain via Electron `safeStorage` | DPAPI via Electron `safeStorage` |
| Microphone transcription | Bundled offline Whisper | Bundled offline Whisper |
| Screenshot OCR | Bundled Apple Vision OCR | Built-in Windows OCR |
| System-audio capture | ScreenCaptureKit helper included | Chromium/WASAPI loopback capture |
| System-audio transcription | Bundled offline Whisper | Bundled offline Whisper |
| Capability-gated desktop actions | Supported | Supported |

Linux is not a supported release target.

## Security Model

- Renderer processes use context isolation, sandboxing, and no Node.js integration.
- IPC requests are accepted only from trusted local application pages and validated in the main process.
- Profile data, job descriptions, and durable capability decisions are encrypted with the operating system credential store.
- Desktop operations are queued behind explicit allow-once, allow-for-session, or always-allow decisions.
- `.env` files are excluded from source control and packaged applications.
- AI and model requests are made only after a user action; startup does not probe external services.

Do not place production provider secrets in a desktop build. Any credential bundled with Electron can ultimately be extracted. Production AI and resume-processing requests should use an authenticated backend proxy, with provider credentials stored only on that backend.

## Development Setup

Requirements:

- Node.js 20 or newer
- npm
- macOS 13+ or Windows 10/11

Install and start:

```bash
npm ci
cp .env.example .env
npm start
```

Configure development service values in `.env`. Never commit that file.

### Customer website

The separate Next.js customer website lives in `frontend/`. It includes public product pages, platform support documentation, authentication, and an account dashboard bound to the Express API.

```bash
cd frontend
cp .env.example .env.local
npm ci
npm run dev
```

Set `NEXT_PUBLIC_API_BASE_URL` to the public Express service origin. See `frontend/README.md` for supported account operations and current session/payment limitations.

Packaged chat can be configured from the in-app settings button with the proxy URL and an OIDC user access token. The token is encrypted by the operating system and is never returned to the renderer after it is saved. Managed deployments can instead provide `SMARTYAI_BACKEND_URL` and `SMARTYAI_BACKEND_TOKEN` as environment variables. The deployable service in `server/` exposes the expected `POST /v1/chat/completions` route, validates the token, and keeps the Bedrock provider key server-side. Direct Bedrock credentials are accepted only during unpackaged local development.

## Bundled macOS Runtimes

macOS packages include universal Intel and Apple Silicon native helpers:

- Apple Vision provides screenshot OCR without Python or Tesseract.
- `whisper.cpp` with the `ggml-tiny` model provides microphone and system-audio transcription without Python, PyAV, or a first-run model download.
- ScreenCaptureKit provides system-audio PCM capture.

Clean macOS builds require Xcode Command Line Tools and network access. The native build script downloads a temporary portable CMake when needed, compiles universal helpers, and downloads the fixed Whisper model before packaging.

## Permissions

Permissions are requested from onboarding or when a related feature is used, never automatically at startup.

macOS users may need to grant:

- Microphone for voice input
- Screen Recording for screenshot context and ScreenCaptureKit system audio

After changing Screen Recording permission, restart SmartyAI. On Windows, microphone transcription uses Chromium microphone capture with the bundled offline Whisper runtime. System-audio recording uses Chromium's WASAPI loopback path after the user grants the System Audio capability. Screenshot OCR uses the built-in Windows OCR runtime and the user's installed OCR language packs.

## Validation

Run the release checks before packaging:

```bash
npm run test:release
```

The suite covers JavaScript parsing, OS-backed encrypted storage, capability queue behavior, macOS/Windows platform parity, and audio-provider selection.

## Packaging

Build macOS DMG and ZIP artifacts for Intel and Apple Silicon:

```bash
npm run build:mac
```

Unsigned builds are for local validation. For a public macOS release, install a `Developer ID Application` certificate, save notarization credentials in Keychain, and run the fail-closed release command:

```bash
xcrun notarytool store-credentials smartyai-notary
npm run release:mac
```

Set `APPLE_NOTARY_PROFILE` when using a profile name other than `smartyai-notary`. The release command validates credentials before building, verifies both signed app bundles, notarizes and staples each DMG, and runs Gatekeeper assessment.

Build Windows x64 NSIS and portable artifacts on a Windows x64 build runner:

```bash
npm run build:win
```

macOS artifacts use `SmartyAI-<version>-mac-<arch>.<ext>`. Windows artifacts use `SmartyAI-Setup-<version>-x64.exe` and `SmartyAI-Portable-<version>-x64.exe` so the installer and portable executable cannot overwrite one another.

The `Build validation artifacts` GitHub Actions workflow runs automatically for version tags and can also be started manually from the Actions tab. It builds unsigned Windows x64 and macOS x64/arm64 artifacts on native runners and uploads them for installation testing.

Cross-building the Windows payload on Apple Silicon is useful for content inspection, but the final NSIS build requires Intel-compatible Wine/Rosetta or, preferably, a clean Windows CI runner. Final artifacts must be installed and exercised on clean machines for each supported OS.

## Release Requirements

The repository is package-ready, but a public production release still requires external release assets and infrastructure:

- Apple Developer ID Application signing and notarization credentials
- Windows Authenticode code-signing certificate
- Branded `.icns` and `.ico` application icons
- Authenticated backend proxy and rotation of any previously exposed provider credential
- Third-party notices and final license review for the bundled Whisper engine and model
- Clean macOS Intel, macOS Apple Silicon, and Windows x64 installation tests

Unsigned builds and builds using Electron's default icon are for internal validation only.

## Architecture

- `main.js`: application lifecycle, trusted IPC, permissions, capability registration, OCR and transcription orchestration
- `preload.js`: constrained renderer API bridge
- `chat-service.js`: AI request construction and encrypted profile context
- `src/services/`: encrypted storage, capability manager, and screenshot services
- `src/platform/`: common desktop-operation contract with macOS and Windows implementations
- `src/audio/`: platform audio providers
- `native-audio/`: macOS ScreenCaptureKit capture helper
- `native-ocr/`: macOS Apple Vision and Windows WinRT OCR helpers
- `native-whisper/`: universal Whisper CLI and bundled model
- `server/`: deployable OIDC-authenticated GLM provider proxy
- `public/`: onboarding and overlay interfaces

## Known Limitations

- Windows microphone and system-audio transcription use the bundled Whisper runtime; system audio is captured through Electron/Chromium WASAPI loopback. Windows screenshot OCR uses the operating system's installed OCR languages. These paths still require validation on clean Windows 10 and Windows 11 x64 machines.
- Screen-share exclusion behavior depends on the operating system and capture application and must not be described as guaranteed invisibility.
- A local desktop build cannot keep third-party API credentials secret.