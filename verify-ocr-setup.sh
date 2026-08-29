#!/bin/bash

echo "🔍 Checking OCR Setup..."
echo ""

# Check Tesseract binary
echo "📦 Checking Tesseract binary..."
if command -v tesseract &> /dev/null; then
    echo "✅ Tesseract installed: $(tesseract --version | head -n 1)"
    TESSERACT_OK=true
else
    echo "❌ Tesseract binary NOT found"
    echo "   Install with: brew install tesseract"
    echo "   Or download from: https://github.com/UB-Mannheim/tesseract/wiki"
    TESSERACT_OK=false
fi

echo ""

# Check Python modules
echo "📦 Checking Python modules..."

modules_ok=true

if python3 -c "import pytesseract" &> /dev/null; then
    echo "✅ pytesseract installed"
else
    echo "❌ pytesseract NOT installed"
    echo "   Install with: pip3 install pytesseract"
    modules_ok=false
fi

if python3 -c "import mss" &> /dev/null; then
    echo "✅ mss installed"
else
    echo "❌ mss NOT installed"
    echo "   Install with: pip3 install mss"
    modules_ok=false
fi

if python3 -c "import PIL" &> /dev/null; then
    echo "✅ Pillow installed"
else
    echo "❌ Pillow NOT installed"
    echo "   Install with: pip3 install Pillow"
    modules_ok=false
fi

echo ""

# Test OCR if everything is installed
if [ "$TESSERACT_OK" = true ] && [ "$modules_ok" = true ]; then
    echo "🎉 All OCR components installed!"
    echo ""
    echo "🧪 Testing OCR..."
    python3 /Users/benosupport/Downloads/invisible-overlay/scripts/screenshot_ocr_alt.py 2>/dev/null
    
    if [ $? -eq 0 ]; then
        echo ""
        echo "✅ OCR test successful!"
        echo "   You can now use the 📸 button in the app"
    else
        echo ""
        echo "⚠️ OCR test failed - check output above"
    fi
else
    echo ""
    echo "❌ Setup incomplete"
    echo ""
    echo "📝 Quick fix:"
    echo ""
    if [ "$TESSERACT_OK" = false ]; then
        echo "   1. Fix Homebrew permissions:"
        echo "      sudo chown -R \$(whoami) /opt/homebrew"
        echo ""
        echo "   2. Install Tesseract:"
        echo "      brew install tesseract"
        echo ""
        echo "   OR download manually:"
        echo "      https://github.com/UB-Mannheim/tesseract/wiki"
    fi
    
    if [ "$modules_ok" = false ]; then
        echo "   3. Install Python modules:"
        echo "      pip3 install pytesseract mss Pillow --break-system-packages"
    fi
fi

echo ""
