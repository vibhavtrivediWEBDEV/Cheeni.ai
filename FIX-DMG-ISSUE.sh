#!/bin/bash

# Fix DMG "cannot be opened" issue on macOS
# This script removes the quarantine attribute from the app

echo "==================================="
echo "🔧 Fixing DMG/App Security Issue"
echo "==================================="
echo ""
echo "This will fix the 'cannot be opened' error by removing macOS quarantine."
echo ""

# Check if app is already installed
if [ -d "/Applications/Invisible Overlay.app" ]; then
    echo "✅ Found app in /Applications"
    echo "Removing quarantine from app..."
    sudo xattr -cr "/Applications/Invisible Overlay.app"
    echo "✅ Fixed! Try opening the app now."
    
elif [ -f "$HOME/Downloads/Invisible Overlay.dmg" ]; then
    echo "✅ Found DMG in Downloads"
    echo "Removing quarantine from DMG..."
    xattr -cr "$HOME/Downloads/Invisible Overlay.dmg"
    echo "✅ Fixed! Double-click the DMG to install."
    
else
    echo "❌ App not found in Applications or Downloads"
    echo ""
    echo "Please drag the DMG or App file onto this script, or run:"
    echo ""
    echo "  xattr -cr /path/to/your-file"
    echo ""
    exit 1
fi

echo ""
echo "==================================="
echo "✨ Done! The app should now open."
echo "==================================="
