# OCR Installation Guide - Choose Your Method

## 🚨 Current Issue
Homebrew has permission issues. You need to fix permissions OR use alternative methods.

---

## ✅ Method 1: Fix Homebrew Permissions (Recommended)

Run this command in your terminal (requires password):

```bash
sudo chown -R $(whoami) /opt/homebrew
```

Then install Tesseract:
```bash
brew install tesseract
```

---

## ✅ Method 2: Manual Tesseract Download (No Homebrew)

1. **Download Tesseract:**
   - Go to: https://github.com/UB-Mannheim/tesseract/wiki
   - Download latest macOS version (e.g., `tesseract-5.3.3.pkg`)
   
2. **Install the .pkg file:**
   - Double-click and install

3. **Verify installation:**
   ```bash
   tesseract --version
   ```

---

## ✅ Method 3: Use Existing Python Modules (Alternative)

The Python modules are already installed! Check:
```bash
python3 -c "import pytesseract; print('✅ pytesseract OK')"
python3 -c "import mss; print('✅ mss OK')"
python3 -c "import PIL; print('✅ Pillow OK')"
```

You just need the Tesseract binary (from Method 1 or 2).

---

## 🧪 Test OCR After Installation

```bash
cd /Users/benosupport/Downloads/invisible-overlay
python3 scripts/screenshot_ocr_alt.py
```

Should output:
```json
{"success": true, "text": "...extracted text..."}
```

---

## 🎯 Quick Fix Steps (Copy-Paste)

### Option A: Fix Homebrew (5 min)
```bash
sudo chown -R $(whoami) /opt/homebrew
brew install tesseract
```

### Option B: Manual Install (3 min)
1. Download: https://github.com/UB-Mannheim/tesseract/wiki
2. Install .pkg file
3. Verify: `tesseract --version`

---

## 📦 Verify Everything is Installed

Run the verification script:
```bash
bash verify-ocr-setup.sh
```

Or manually check:
```bash
# Check Tesseract binary
which tesseract
tesseract --version

# Check Python modules
python3 -c "import pytesseract, mss, PIL; print('✅ All modules installed')"
```

---

## 🎉 After Installation

1. **Restart the app:**
   ```bash
   cd /Users/benosupport/Downloads/invisible-overlay
   npm start
   ```

2. **Test OCR:**
   - Click the 📸 button
   - Screen text will be extracted
   - GLM-5 will analyze it

---

## ❓ Why This Error?

Homebrew is owned by `root` instead of your user `benosupport`. This happens when:
- Homebrew was installed with sudo
- macOS security settings changed
- System updates

Fix it once with `sudo chown` and it works forever.

---

## 🆘 Still Having Issues?

If Tesseract still doesn't work, the app has a fallback:
- Screenshot capture will still work
- Just won't extract text automatically
- You can manually type what you see on screen

---

**Quick Decision:**
- **Have sudo password?** → Use Method 1 (Fix Homebrew)
- **No sudo access?** → Use Method 2 (Manual download)
- **Just want to test?** → Python modules already installed, just need Tesseract binary
