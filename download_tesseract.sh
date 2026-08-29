#!/bin/bash

echo "📥 Downloading Tesseract for macOS..."
echo ""

# Create temp directory
TEMP_DIR="/tmp/tesseract-install"
mkdir -p "$TEMP_DIR"
cd "$TEMP_DIR"

# Download Tesseract from official source
echo "📦 Downloading Tesseract 5.3.3 for macOS..."
curl -L -o tesseract.pkg "https://digi.bib.uni-mannheim.de/tesseract/tesseract-5.3.3.pkg"

if [ $? -eq 0 ]; then
    echo ""
    echo "✅ Download complete!"
    echo ""
    echo "🔧 Installing Tesseract..."
    echo "   (This will open a macOS installer window)"
    echo ""
    
    # Open the installer
    open tesseract.pkg
    
    echo "✅ Installer opened!"
    echo ""
    echo "📝 Next steps:"
    echo "   1. Complete the Tesseract installation in the installer window"
    echo "   2. After installation, run this command to verify:"
    echo "      tesseract --version"
    echo ""
    echo "   3. Then restart the app:"
    echo "      cd /Users/benosupport/Downloads/invisible-overlay && npm start"
    echo ""
else
    echo ""
    echo "❌ Download failed"
    echo ""
    echo "Alternative: Download manually from:"
    echo "https://github.com/UB-Mannheim/tesseract/wiki"
    echo ""
fi
