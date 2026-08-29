#!/bin/bash

echo "🔧 OCR SETUP - Simple Solution"
echo ""
echo "This will install Tesseract OCR for screenshot text extraction"
echo ""

# Method 1: Try installing via Homebrew with permission fix
echo "Method 1: Homebrew Installation (Recommended)"
echo ""

read -p "Do you have admin password? (y/n): " has_password

if [[ $has_password == "y" ]] || [[ $has_password == "Y" ]]; then
    echo ""
    echo "📦 Installing Tesseract via Homebrew..."
    echo ""

    # Fix Homebrew permissions
    echo "Step 1: Fixing Homebrew permissions..."
    sudo chown -R $(whoami) /opt/homebrew

    if [ $? -eq 0 ]; then
        echo "✅ Homebrew permissions fixed"
        echo ""

        # Install Tesseract
        echo "Step 2: Installing Tesseract..."
        brew install tesseract

        if [ $? -eq 0 ]; then
            echo ""
            echo "✅ Tesseract installed successfully!"
            echo ""

            # Verify
            echo "Step 3: Verifying installation..."
            tesseract --version

            echo ""
            echo "🎉 OCR is ready!"
            echo ""
            echo "To test OCR:"
            echo "  python3 scripts/screenshot_ocr_alt.py"
            echo ""
            echo "To restart app:"
            echo "  npm start"
            exit 0
        else
            echo ""
            echo "❌ Homebrew installation failed"
            show_manual_instructions
            exit 1
        fi
    else
        echo ""
        echo "❌ Permission fix failed"
        show_manual_instructions
        exit 1
    fi
else
    show_manual_instructions
fi

function show_manual_instructions() {
    echo ""
    echo "📦 Manual Installation (No sudo required)"
    echo ""
    echo "Step 1: Download Tesseract"
    echo "  Go to: https://github.com/UB-Mannheim/tesseract/wiki"
    echo "  Download the macOS installer (.pkg file)"
    echo ""
    echo "Step 2: Install it"
    echo "  Double-click the downloaded .pkg file"
    echo "  Follow the installer"
    echo ""
    echo "Step 3: Verify"
    echo "  Run: tesseract --version"
    echo ""
    echo "Step 4: Restart app"
    echo "  Run: npm start"
    echo ""
}
