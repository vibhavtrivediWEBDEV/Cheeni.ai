# SmartyAI Friend Test Install

These internal test builds are ad-hoc signed but are not Apple notarized. Only
install a file received directly from the project owner and verify its SHA-256
checksum before bypassing Gatekeeper.

## Choose the DMG

On the friend's Mac, open Terminal and run:

```sh
uname -m
```

- `arm64`: use `SmartyAI-1.0.6-mac-arm64-internal.dmg` (Apple Silicon).
- `x86_64`: use `SmartyAI-1.0.6-mac-x64-internal.dmg` (Intel).

Verify the downloaded file against its matching `.sha256` file:

```sh
shasum -a 256 ~/Downloads/SmartyAI-1.0.6-mac-arm64-internal.dmg
```

## Install

1. Open the matching DMG and drag SmartyAI into Applications.
2. In Finder, Control-click SmartyAI and choose **Open**.
3. If macOS still blocks this trusted internal build, run:

   ```sh
   xattr -dr com.apple.quarantine /Applications/SmartyAI.app
   open /Applications/SmartyAI.app
   ```

4. Sign in or create an account during onboarding.
5. Allow Microphone and Screen Recording when macOS asks. Restart SmartyAI
   after enabling Screen Recording.
6. Upload the resume, enter the job description, complete onboarding, and send
   a typed test question before the meeting.

## Network Requirement

The app bundles local UI, Whisper transcription, OCR, and audio capture. GLM
responses are intentionally provided by the HTTPS SmartyAI backend so provider
credentials are never shipped inside the app. Keep this endpoint and its local
server/tunnel running for the entire meeting:

`https://2s24z27j-8080.inc1.devtunnels.ms`

The separate React dashboard URL is not required for the Electron overlay, but
it can be used to confirm that resume and job-description context synchronized.