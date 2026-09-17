# SmartyAI Friend Test Install

These internal test builds are ad-hoc signed but are not Apple notarized. Only
install a file received directly from the project owner and verify its SHA-256
checksum before bypassing Gatekeeper.

**Latest build: 15 Sep 2026 - Signed internal build with current UI**

## Choose the DMG

On the friend's Mac, open Terminal and run:

```sh
uname -m
```

- `arm64`: use `SmartyAI-1.0.9-mac-arm64-internal.dmg` (Apple Silicon).
- `x86_64`: use `SmartyAI-1.0.9-mac-x64-internal.dmg` (Intel).

Verify the downloaded file against its matching `.sha256` file:

```sh
shasum -a 256 ~/Downloads/SmartyAI-1.0.9-mac-arm64-internal.dmg
```

## Install

1. Before opening the downloaded DMG, remove the browser quarantine attribute:

   ```sh
   xattr -d com.apple.quarantine ~/Downloads/SmartyAI-1.0.9-mac-arm64-internal.dmg
   ```

   Intel users should replace `arm64` with `x64`.

2. Open the DMG and drag SmartyAI into Applications.
3. Open SmartyAI normally. If the DMG was opened before step 1, recover with:

   ```sh
   xattr -dr com.apple.quarantine /Applications/SmartyAI.app
   open /Applications/SmartyAI.app
   ```

4. During onboarding, use this backend URL: `https://bhavishya.site`
5. Sign in or create an account. The app now connects directly to bhavishya.site.
6. Allow Microphone and Screen Recording when macOS asks. Restart SmartyAI
   after enabling Screen Recording.
7. Upload the resume, enter the job description, complete onboarding, and send
   a typed test question before the meeting.

## Network Requirement

The app bundles local UI, Whisper transcription, OCR, and audio capture. GLM
responses are intentionally provided by the HTTPS SmartyAI backend so provider
credentials are never shipped inside the app. Keep this endpoint running for the entire meeting:

`https://bhavishya.site`

The separate React dashboard URL is not required for the Electron overlay, but
it can be used to confirm that resume and job-description context synchronized.