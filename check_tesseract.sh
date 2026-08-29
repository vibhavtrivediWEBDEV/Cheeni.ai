#!/bin/bash

echo "🔍 Checking if Tesseract is installed..."
echo ""

# Check if tesseract is in PATH
if command -v tesseract &> /dev/null; then
    echo "✅ Tesseract found!"
    echo ""
    echo "📦 Version:"
    tesseract --version
    echo ""
    echo "📝 Installation location:"
    which tesseract
    echo ""
    
    # Test OCR
    echo "🧪 Testing OCR..."
    python3 /Users/benosupport/Downloads/invisible-overlay/scripts/screenshot_ocr_alt.py
    
    if [ $? -eq 0 ]; then
        echo ""
        echo "🎉 OCR is working!"
        echo ""
        echo "✅ You can now use the 📸 button in the app"
        echo ""
        echo "To restart the app:"
        echo "  cd /Users/benosupport/Downloads/invisible-overlay && npm start"
    else
        echo ""
        echo "⚠️ OCR test failed - check the error above"
    fi
else
    echo "❌ Tesseract not found in PATH"
    echo ""
    echo "📝 Troubleshooting:"
    echo ""
    
    # Check if it was installed but not in PATH
    if [ -f "/usr/local/bin/tesseract" ]; then
        echo "✅ Tesseract found at /usr/local/bin/tesseract"
        echo "   Adding to PATH..."
        echo ""
        export PATH="/usr/local/bin:$PATH"
        echo 'export PATH="/usr/local/bin:$PATH"' >> ~/.zprofile
        echo "✅ PATH updated!"
        echo ""
        echo "Run this again: bash check_tesseract.sh"
    elif [ -f "/opt/homebrew/bin/tesseract" ]; then
        echo "✅ Tesseract found at /opt/homebrew/bin/tesseract"
        echo "   Adding to PATH..."
        echo ""
        export PATH="/opt/homebrew/bin:$PATH"
        echo 'export PATH="/opt/homebrew/bin:$PATH"' >> ~/.zprofile
        echo "✅ PATH updated!"
        echo ""
        echo "Run this again: bash check_tesseract.sh"
    else
        echo "📦 Tesseract installation methods:"
        echo ""
        echo "Method 1: Download installer (NO sudo needed)"
        echo "  bash download_tesseract.sh"
        echo "  (opens macOS installer)"
        echo ""
        echo "Method 2: Install via Homebrew (needs sudo)"
        echo "  sudo chown -R \$(whoami) /opt/homebrew"
        echo "  brew install tesseract"
        echo ""
        echo "Method 3: Manual download"
        echo "  https://github.com/UB-Mannheim/tesseract/wiki"
    fi
fi
