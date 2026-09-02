#!/bin/bash

set -euo pipefail

NOTARY_PROFILE="${APPLE_NOTARY_PROFILE:-smartyai-notary}"

if ! security find-identity -v -p codesigning | grep -q '"Developer ID Application:'; then
  echo "Missing Developer ID Application certificate in the login keychain." >&2
  exit 1
fi

if ! xcrun notarytool history --keychain-profile "$NOTARY_PROFILE" >/dev/null 2>&1; then
  echo "Missing or invalid notarytool profile: $NOTARY_PROFILE" >&2
  echo "Create it with: xcrun notarytool store-credentials $NOTARY_PROFILE" >&2
  exit 1
fi

npm run test:release
npm run build:mac

for app_bundle in dist/mac/SmartyAI.app dist/mac-arm64/SmartyAI.app; do
  codesign --verify --deep --strict --verbose=2 "$app_bundle"
done

for disk_image in dist/SmartyAI-*-mac-*.dmg; do
  codesign --verify --verbose=2 "$disk_image"
  xcrun notarytool submit "$disk_image" --keychain-profile "$NOTARY_PROFILE" --wait
  xcrun stapler staple "$disk_image"
  xcrun stapler validate "$disk_image"
  spctl --assess --type open --context context:primary-signature --verbose=2 "$disk_image"
done

echo "Signed and notarized SmartyAI DMGs are ready in dist/."