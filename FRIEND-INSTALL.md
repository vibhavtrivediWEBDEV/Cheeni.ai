# SmartyAI 1.0.9 Internal Install

The macOS builds are ad-hoc signed but not Apple notarized. The Windows build
is unsigned. Verify each downloaded file against the SHA-256 below before
installing; use only the official SmartyAI download page.

**Release: 6 Oct 2026 - SmartyAI 1.0.9 internal build**

## Choose the DMG

On the friend's Mac, open Terminal and run:

```sh
uname -m
```

- `arm64`: download `SmartyAI-1.0.9-mac-arm64-interna-091026.dmg` (Apple Silicon) from the official page.
- `x86_64`: the Intel build is not published yet.

Verify the downloaded file against the expected hash before opening it:

```sh
shasum -a 256 ~/Downloads/SmartyAI-1.0.9-mac-arm64-interna-091026.dmg
```

- Apple Silicon (arm64): `c705c4d172b0ddf45b6c0acdb92f662b2de6095494c60e86f5c237bef51fa424`

Stop if the checksum does not match. These builds cannot pass Gatekeeper's
Apple verification without Developer ID signing and notarization.

## Install

1. Open the DMG and drag SmartyAI into Applications.
2. Try opening SmartyAI. If macOS blocks it, open System Settings > Privacy &
   Security and click Open Anyway for SmartyAI, then confirm Open.
3. If Open Anyway is unavailable, only after verifying the checksum above,
   remove quarantine from the installed copy and open it:

   ```sh
   xattr -dr com.apple.quarantine /Applications/SmartyAI.app
   open /Applications/SmartyAI.app
   ```

4. During onboarding, use this backend URL: `https://bhavishya.site`
5. Sign in or create an account. The app now connects directly to bhavishya.site.
6. Allow Microphone and Screen Recording when macOS asks. Restart SmartyAI
   after enabling Screen Recording.
7. Upload the resume, enter the job description, complete onboarding, and send
   a typed interview question before the meeting.

## Windows

Download `SmartyAI-Setup-1.0.9-x64.exe` and verify it in PowerShell:

```powershell
Get-FileHash "$env:USERPROFILE\Downloads\SmartyAI-Setup-1.0.9-x64.exe" -Algorithm SHA256
```

Expected SHA-256: `fab3363cc77af7afa7f16acf54740149a025125ddc4d4b8f2dd380311120731e`.
If SmartScreen appears, continue only when the hash matches and the installer
came from the official SmartyAI download page. Choose More info, then Run
anyway. Do not disable Windows Security.

## Network Requirement

The app bundles local UI, Whisper transcription, OCR, and audio capture. GLM
responses are intentionally provided by the HTTPS SmartyAI backend so provider
credentials are never shipped inside the app. Keep this endpoint running for the entire meeting:

`https://bhavishya.site`

The separate React dashboard URL is not required for the Electron overlay, but
it can be used to confirm that resume and job-description context synchronized.