# 🔧 How to Fix "Cannot Be Opened" Error

## **The Problem**
macOS blocks apps from "unidentified developers" for security. Since this app isn't signed with an Apple Developer certificate ($99/year), macOS shows this error.

## **Quick Fix (Choose One)**

### **Method 1: Right-Click Open (Easiest)**
1. Right-click (or Control+click) on the DMG file
2. Select **"Open"** from the menu
3. Click **"Open"** when prompted
4. Done! ✅

### **Method 2: System Settings**
1. Try to open the DMG (it will show the error)
2. Go to: **System Settings** → **Privacy & Security**
3. Scroll down and click **"Open Anyway"**
4. Enter your password if asked
5. Done! ✅

### **Method 3: Use the Fix Script**
1. Double-click `FIX-DMG-ISSUE.sh`
2. Click "Open" when prompted
3. Enter your password
4. Done! ✅

### **Method 4: Terminal Command**
Open Terminal and run:

```bash
# For DMG file:
xattr -cr ~/Downloads/Invisible\ Overlay.dmg

# OR if app is already installed:
sudo xattr -cr /Applications/Invisible\ Overlay.app
```

## **Why This Happens**
Apple requires developers to pay $99/year for a signing certificate. Since this is a personal project, it's not signed. The `xattr -cr` command removes the quarantine flag that macOS adds.

## **Still Having Issues?**
Contact me and I'll help you manually fix it!

## **Security Note**
This app is safe - it's a local Electron app that helps with interviews. You can inspect the source code to verify.
