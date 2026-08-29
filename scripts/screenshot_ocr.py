#!/usr/bin/env python3
import sys
import json
import mss
import pytesseract
from PIL import Image

def capture_and_extract():
    """Capture screen and extract text using OCR"""
    # Use MSS class instead of deprecated mss() function
    with mss.MSS() as sct:
        # Get primary monitor
        monitor = sct.monitors[1]  # [0] = all displays, [1] = primary
        screenshot = sct.grab(monitor)
        img = Image.frombytes("RGB", screenshot.size, screenshot.rgb)
    
    # Extract text with Tesseract (use PSM 11 for sparse text)
    text = pytesseract.image_to_string(img, lang='eng', config='--psm 11')
    return text.strip()

if __name__ == "__main__":
    try:
        result = capture_and_extract()
        print(json.dumps({"success": True, "text": result}))
    except Exception as e:
        print(json.dumps({"success": False, "error": str(e)}))
