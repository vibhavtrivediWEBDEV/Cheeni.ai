#!/bin/bash

echo "📡 Installing Tesseract OCR and dependencies..."
echo ""

# Check if Homebrew is installed
if ! command -v brew &> /dev/null; then
    echo "❌ Homebrew not found. Installing Homebrew..."
    /bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)"
    
    # Add to PATH for Apple Silicon Macs
    if [[ $(uname -m) == 'arm64' ]]; then
        echo 'eval "$(/opt/homebrew/bin/brew shellenv)"' >> ~/.zprofile
        eval "$(/opt/homebrew/bin/brew shellenv)"
    fi
fi

echo "✅ Homebrew found"
echo ""

# Install Tesseract
echo "📦 Installing Tesseract OCR..."
brew install tesseract

# Install Python dependencies
echo "📦 Installing Python dependencies..."
pip3 install pytesseract mss Pillow

# Verify installation
echo ""
echo "🔍 Verifying installation..."
echo ""

if command -v tesseract &> /dev/null; then
    echo "✅ Tesseract installed: $(tesseract --version | head -n 1)"
else
    echo "❌ Tesseract installation failed"
    exit 1
fi

if python3 -c "import pytesseract" &> /dev/null; then
    echo "✅ pytesseract installed"
else
    echo "❌ pytesseract installation failed"
    exit 1
fi

if python3 -c "import mss" &> /dev/null; then
    echo "✅ mss installed"
else
    echo "❌ mss installation failed"
    exit 1
fi

if python3 -c "import PIL" &> /dev/null; then
    echo "✅ Pillow installed"
else
    echo "❌ Pillow installation failed"
    exit 1
fi

echo ""
echo "🎉 OCR Setup Complete!"
echo ""
echo "📸 You can now use the screenshot OCR feature:"
echo "   • Click the 📸 button to capture screen content"
echo "   • Text will be extracted and sent to GLM-5 for analysis"
echo ""
