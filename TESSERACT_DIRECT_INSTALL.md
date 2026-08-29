# 🔧 TESSERACT OCR INSTALLATION

## ✅ QUICK METHOD - Just 3 Steps

### Step 1: Download Tesseract
The installer was already downloaded! Check your Downloads folder or run:

```bash
open /tmp/tesseract-install/tesseract.pkg
```

**OR download directly:**
- Go to: https://digi.bib.uni-mannheim.de/tesseract/tesseract-5.3.3.pkg
- The file will download automatically
- Double-click to install

---

### Step 2: Install Tesseract
1. Double-click `tesseract-5.3.3.pkg` (in Downloads or /tmp)
2. Click through the installer
3. Enter your Mac password when prompted
4. Complete installation

---

### Step 3: Verify Installation
```bash
tesseract --version
```

Should show: `tesseract 5.3.3`

---

## 🧪 TEST OCR

After installation:

```bash
cd /Users/benosupport/Downloads/invisible-overlay
bash check_tesseract.sh
```

---

## 🚀 START THE APP

```bash
cd /Users/benosupport/Downloads/invisible-overlay
npm start
```

Then click the **📸 button** to extract text from screen!

---

## 🔄 ALTERNATIVE: If Installer Doesn't Open

### Option A: Download manually
1. Visit: https://github.com/UB-Mannheim/tesseract/wiki
2. Download the macOS .pkg file
3. Install it

### Option B: Use Homebrew (requires sudo)
```bash
sudo chown -R $(whoami) /opt/homebrew
brew install tesseract
```

### Option C: Use pre-built binary
```bash
# Download and extract
cd /tmp
curl -L -o tesseract.tar.gz "https://github.com/UB-Mannheim/tesseract/releases/download/v5.3.3/tesseract-5.3.3-osx.tar.gz"
tar -xzf tesseract.tar.gz

# Add to PATH
sudo mv tesseract-5.3.3-osx/tesseract /usr/local/bin/
tesseract --version
```

---

## ✅ AFTER INSTALLATION

1. **Verify:**
   ```bash
   tesseract --version
   ```

2. **Test OCR:**
   ```bash
   python3 /Users/benosupport/Downloads/invisible-overlay/scripts/screenshot_ocr_alt.py
   ```

3. **Start App:**
   ```bash
   npm start
   ```

4. **Use OCR:**
   - Click 📸 button
   - Screen text extracted
   - GLM-5 analyzes it

---

## 📦 WHAT YOU GET

✅ 100% offline OCR
✅ FREE forever
✅ No API costs
✅ Fast processing (1-2 sec)
✅ Privacy (data stays on Mac)

---

## 🆘 TROUBLESHOOTING

**"tesseract: command not found"**
→ Add to PATH:
```bash
export PATH="/usr/local/bin:$PATH"
```

**"Unable to open installer"**
→ Right-click installer → Open → Approve

**"OCR test failed"**
→ Make sure Tesseract installed:
```bash
which tesseract
tesseract --version
```

---

## 🎯 CURRENT STATUS

✅ Python modules installed: pytesseract, mss, Pillow
✅ Downloaded: tesseract-5.3.3.pkg
⏳ Install the .pkg file (double-click it)
⏳ Verify: `tesseract --version`
⏳ Restart app: `npm start`

---

**NEXT ACTION:** Install the .pkg file, then run `bash check_tesseract.sh`
