#!/bin/bash

echo "🧹 Clearing Electron cache and settings..."
echo ""

# Kill all Electron processes
pkill -9 Electron 2>/dev/null || true

# Remove settings to force onboarding
rm -rf ~/Library/Application\ Support/invisible-overlay/settings.json 2>/dev/null || true

echo "✅ Cache cleared!"
echo ""
echo "📱 Starting app..."
echo ""

# Start the app
cd /Users/benosupport/Downloads/invisible-overlay
npm start
