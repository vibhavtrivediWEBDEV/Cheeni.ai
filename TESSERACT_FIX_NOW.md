# 🔧 FIX OCR NOW - Simple Steps

## Current Status
✅ Python modules installed (pytesseract, mss, Pillow)
❌ Tesseract binary missing

---

## 🎯 Option 1: Fix Homebrew (RECOMMENDED - 2 minutes)

### Step 1: Fix Homebrew permissions
Copy and paste this command (requires your password):

```bash
sudo chown -R $(whoami) /opt/homebrew
```

**What this does:** Changes ownership of Homebrew folders from `root` to your user `benosupport`

---

### Step 2: Install Tesseract
```bash
brew install tesseract
```

**What this does:** Downloads and installs Tesseract OCR engine

---

### Step 3: Verify installation
```bash
tesseract --version
```

**Expected output:**
```
tesseract 5.3.x
```

---

### Step 4: Test OCR
```bash
python3 scripts/screenshot_ocr_alt.py
```

**Expected output:**
```json
{"success": true, "text": "...your screen text..."}
```

---

## 🎯 Option 2: Manual Download (NO SUDO REQUIRED)

### Step 1: Download Tesseract
Go to: **https://github.com/UB-Mannheim/tesseract/wiki**

Download the latest macOS `.pkg` file (e.g., `tesseract-5.3.3.pkg`)

---

### Step 2: Install
Double-click the `.pkg` file and follow the installer

---

### Step 3: Add to PATH (if needed)
```bash
export PATH="/usr/local/bin:$PATH"
```

Make it permanent:
```bash
echo 'export PATH="/usr/local/bin:$PATH"' >> ~/.zprofile
```

---

### Step 4: Verify
```bash
tesseract --version
```

---

## 🚀 Quick Reference Commands

### Fix everything in one go:
```bash
sudo chown -R $(whoami) /opt/homebrew && brew install tesseract && tesseract --version
```

### Test OCR immediately:
```bash
python3 scripts/screenshot_ocr_alt.py
```

### Restart the app:
```bash
npm start
```

---

## ✅ After Installation

1. **Restart the app:**
   ```bash
   npm start
   ```

2. **Use OCR:**
   - Click the 📸 button in the app
   - Screen text will be extracted
   - GLM-5 will analyze it

---

## 🎉 What You Get

- **100% offline OCR** (no network)
- **FREE** (no API costs)
- **Fast** (local processing)
- **Private** (data stays on your Mac)

---

## ❓ Why This Happened?

Homebrew was installed with `root` permissions instead of your user. This is common on macOS and easy to fix.

---

## 🆘 Alternative: Try EasyOCR (If Tesseract Accuracy is Low)

If Tesseract doesn't work well for your use case:

```bash
pip3 install easyocr --break-system-packages
```

EasyOCR is slower but more accurate for complex UIs and low-contrast text.

---

**Choose Option 1 (Fix Homebrew) if you have sudo password.**
**Choose Option 2 (Manual Download) if you don't have sudo access.**

Both work equally well!
