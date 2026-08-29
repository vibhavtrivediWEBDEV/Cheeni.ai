#!/usr/bin/env python3
"""
Test OCR with sample text image
"""
import sys
import json
from PIL import Image, ImageDraw, ImageFont
import pytesseract

# Create test image with text
print("📝 Creating test image with text...", file=sys.stderr)
img = Image.new('RGB', (800, 200), color='white')
draw = ImageDraw.Draw(img)

# Use default font
try:
    font = ImageFont.truetype("/System/Library/Fonts/Helvetica.ttc", 40)
except:
    font = ImageFont.load_default()

# Draw text
draw.text((50, 70), "Test OCR: Hello from Cheeni.ai!", fill='black', font=font)

# Run OCR
text = pytesseract.image_to_string(img, lang='eng').strip()

print(f"✅ OCR Result: {text}", file=sys.stderr)
print(json.dumps({"success": True, "text": text}))
