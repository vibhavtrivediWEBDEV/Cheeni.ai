# Tesseract OCR Setup Guide

## Option 1: Install via Homebrew (Recommended)

```bash
# Install Homebrew (requires admin password)
/bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)"

# Add to PATH (run after Homebrew installs)
echo 'eval "$(/opt/homebrew/bin/brew shellenv)"' >> ~/.zprofile
source ~/.zprofile

# Install Tesseract
brew install tesseract
```

## Option 2: Direct Binary Download

1. Download Tesseract: https://github.com/UB-Mannheim/tesseract/wiki
2. Install the .pkg file
3. Add to PATH:
   ```bash
   export PATH="/usr/local/bin:$PATH"
   ```

## Verify Installation

```bash
tesseract --version
```

Expected output: `tesseract 5.x.x`

## Test OCR

After installation, run the app:
```bash
cd /Users/benosupport/Downloads/invisible-overlay
npm start
```

Click the **📸** button to capture and analyze screen content!

## What This Does

- Captures primary display screenshot
- Extracts ALL visible text using OCR
- Sends extracted text to GLM-5 for analysis
- 100% offline, no network dependency
