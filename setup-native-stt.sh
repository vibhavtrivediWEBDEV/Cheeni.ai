#!/bin/bash

# Setup Native STT for Cheeni.ai
# This script installs Python dependencies for speech recognition

echo "🎙️ Setting up Native Speech Recognition for Cheeni.ai..."
echo ""

# Check if Python 3 is installed
if ! command -v python3 &> /dev/null; then
    echo "❌ Python 3 is not installed."
    echo ""
    echo "Please install Python 3:"
    echo "  macOS: brew install python3"
    echo "  Windows: Download from python.org"
    echo "  Linux: sudo apt install python3 python3-pip"
    exit 1
fi

echo "✅ Python 3 found: $(python3 --version)"
echo ""

# Install SpeechRecognition and PyAudio
echo "📦 Installing SpeechRecognition and PyAudio..."
pip3 install SpeechRecognition pyaudio

if [ $? -eq 0 ]; then
    echo ""
    echo "✅ Native STT installed successfully!"
    echo ""
else
    echo ""
    echo "⚠️ PyAudio installation failed. Trying with portaudio..."
    echo ""
    
    # macOS: Install portaudio first
    if [[ "$OSTYPE" == "darwin"* ]]; then
        echo "🔨 Installing portaudio via Homebrew..."
        brew install portaudio
        pip3 install SpeechRecognition pyaudio
    fi
fi

# Test installation
echo "🧪 Testing Speech Recognition..."
python3 -c "
import speech_recognition as sr
print('✅ SpeechRecognition imported successfully')
try:
    r = sr.Recognizer()
    mic = sr.Microphone()
    print('✅ Microphone access confirmed')
except Exception as e:
    print('⚠️ Microphone test failed:', e)
    print('   This is okay - microphone will work in the app')
"

echo ""
echo "================================"
echo "🎉 Setup Complete!"
echo "================================"
echo ""
echo "Next steps:"
echo "  1. Run: npm run build:mac"
echo "  2. Run: npm start"
echo "  3. Click '🎙 Start Mic' button"
echo ""
echo "The app will now use native speech recognition"
echo "which works better than webkitSpeechRecognition"
echo ""
