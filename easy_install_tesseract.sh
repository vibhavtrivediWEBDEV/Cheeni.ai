#!/bin/bash

echo "🚀 TESSERACT INSTALLATION"
echo ""
echo "Choose your installation method:"
echo ""
echo "  1) Homebrew (requires password) - RECOMMENDED"
echo "  2) Manual download (no password needed)"
echo ""
read -p "Enter choice (1 or 2): " choice

if [ "$choice" = "1" ]; then
    echo ""
    echo "📦 Installing via Homebrew..."
    echo ""

    echo "Step 1/3: Fixing Homebrew permissions..."
    sudo chown -R $(whoami) /opt/homebrew

    echo ""
    echo "Step 2/3: Installing Tesseract..."
    brew install tesseract

    echo ""
    echo "Step 3/3: Verifying installation..."
    tesseract --version

    echo ""
    echo "✅ Done! Testing OCR..."
    python3 /Users/benosupport/Downloads/invisible-overlay/scripts/screenshot_ocr_alt.py

elif [ "$choice" = "2" ]; then
    echo ""
    echo "📥 Manual Installation Steps:"
    echo ""
    echo "1. Open this link in your browser:"
    echo "   https://github.com/UB-Mannheim/tesseract/wiki"
    echo ""
    echo "2. Download the macOS .pkg installer"
    echo ""
    echo "3. Double-click and install it"
    echo ""
    echo "4. After installation, run:"
    echo "   bash check_tesseract.sh"
    echo ""
    echo "Opening download page..."
    open "https://github.com/UB-Mannheim/tesseract/wiki"
else
    echo ""
    echo "❌ Invalid choice. Run the script again."
fi
