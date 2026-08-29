#!/bin/bash

echo "🚀 Installing Tesseract OCR..."
echo ""

# Method 1: Try to fix Homebrew and install
echo "Method 1: Using Homebrew (recommended)"
echo "Running: sudo chown -R \$(whoami) /opt/homebrew && brew install tesseract"
echo ""

sudo chown -R $(whoami) /opt/homebrew && brew install tesseract

if [ $? -eq 0 ]; then
    echo ""
    echo "✅ Tesseract installed successfully!"
    echo ""
    
    # Verify installation
    echo "🔍 Verifying installation..."
    tesseract --version
    
    echo ""
    echo "🎉 Setup complete!"
    echo ""
    echo "📌 Next steps:"
    echo "   1. Restart the app: npm start"
    echo "   2. Click the 📸 button to test OCR"
    echo ""
    
    # Test OCR
    echo "🧪 Testing OCR now..."
    python3 scripts/screenshot_ocr_alt.py
    
    exit 0
else
    echo ""
    echo "❌ Homebrew installation failed"
    echo ""
    echo "📝 Alternative: Download Tesseract manually"
    echo "   1. Go to: https://github.com/UB-Mannheim/tesseract/wiki"
    echo "   2. Download the macOS .pkg file"
    echo "   3. Install it"
    echo "   4. Run: tesseract --version"
    echo ""
    echo "Or try:"
    echo "   brew install tesseract"
    echo ""
    exit 1
fi
