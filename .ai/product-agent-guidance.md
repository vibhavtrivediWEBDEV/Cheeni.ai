# SmartyAI Product Agent Guidance

## Product Definition

SmartyAI is an Electron desktop assistant for interviews and other important conversations. It helps a user understand questions and prepare context-aware answers through a compact overlay while keeping sensitive operations explicit and controlled.

Core workflows:

1. Complete onboarding and grant only the permissions needed for selected features.
2. Add profile, resume, and job-description context.
3. Capture microphone or supported system audio and transcribe it locally where available.
4. Optionally capture the screen and extract text with the supported native OCR provider.
5. Send user-approved context to the configured AI backend and render an actionable response in the overlay.
6. Control the overlay through window modes, display selection, opacity, docking, and keyboard shortcuts.

## Architecture Map

| Area | Owning paths | Responsibility |
| --- | --- | --- |
| Electron process | `main.js` | Lifecycle, windows, IPC, permissions, shortcuts, orchestration |
| Renderer bridge | `preload.js` | Narrow `contextBridge` API exposed to trusted local pages |
| User interfaces | `public/` | Onboarding, permissions, overlay, chat, and transcription UI |
| AI context | `chat-service.js` | Prompt construction and profile-aware AI requests |
| Security services | `src/services/` | Encrypted storage, capability grants, screenshots |
| Platform operations | `src/platform/` | Shared contract and macOS/Windows implementations |
| Media pipeline | `src/audio/`, `src/stt/`, `system-audio-capture.js` | Capture and transcription provider selection |
| Native runtimes | `native-audio/`, `native-ocr/`, `native-whisper/` | ScreenCaptureKit, Apple Vision, and Whisper helpers |
| Backend proxy | `server/` | OIDC-authenticated chat endpoint and server-side provider credentials |

## Non-Negotiable Constraints

- Renderer pages stay sandboxed with context isolation and without Node.js integration.
- Sensitive IPC is origin checked, payload validated, and capability gated where appropriate.
- Profile data, job descriptions, access tokens, and durable permission decisions use OS-backed encryption.
- Production provider credentials never ship in the Electron client.
- Permissions are requested from onboarding or direct user actions, not probed automatically at startup.
- Screen-capture protection is best effort and must not be marketed as guaranteed invisibility.
- macOS 13+ supports the bundled OCR, Whisper, and ScreenCaptureKit paths. Windows OCR uses installed operating-system language packs; unavailable runtimes or languages must remain visible and fail gracefully.

## Product Quality Priorities

1. Reliability during a live conversation: clear recording state, recoverable errors, no accidental duplicate capture, and predictable shortcuts.
2. Privacy and consent: explicit actions, understandable permission state, minimal data exposure, and revocable capability grants.
3. Useful interview context: resume and job-description data should improve answers without fabricating experience.
4. Overlay ergonomics: readable responses, compact controls, keyboard access, stable sizing, and multi-display behavior.
5. Honest release behavior: packaged assets, native architecture support, signing expectations, and platform limitations match documentation.

## Validation Expectations

Start with the narrowest relevant check from `package.json`. Use `npm run test:ci` for shared JavaScript and cross-platform changes, and `npm run test:release` for release-critical security, capability, native-runtime, or packaging work. Exercise browser-renderable UI with browser tools, but use Electron and native checks for IPC, global shortcuts, operating-system permissions, capture protection, and bundled helpers.