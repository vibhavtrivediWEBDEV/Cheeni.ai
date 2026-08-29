#!/usr/bin/env python3
"""
Test different OCR configurations to find the best one
"""
import pytesseract
from PIL import Image
import mss

print("🧪 Testing OCR Configurations")
print("="*60)

# Capture screenshot
with mss.MSS() as sct:
    monitor = sct.monitors[1]
    screenshot = sct.grab(monitor)
    img = Image.frombytes("RGB", screenshot.size, screenshot.rgb)

print(f"📸 Image size: {img.size}")
print()

# Test different configurations
configs = [
    ('Default (no config)', {}),
    ('PSM 3 (auto)', {'config': '--psm 3'}),
    ('PSM 6 (single block)', {'config': '--psm 6'}),
    ('PSM 11 (sparse text)', {'config': '--psm 11'}),
    ('OEM 1 (LSTM only)', {'config': '--oem 1 --psm 3'}),
    ('OEM 3 (default)', {'config': '--oem 3 --psm 3'}),
]

results = []

for name, params in configs:
    try:
        text = pytesseract.image_to_string(img, lang='eng', **params)
        char_count = len(text.strip())
        results.append((name, char_count, text.strip()[:100]))
        print(f"✅ {name}: {char_count} chars")
        if char_count > 0:
            print(f"   Preview: {text.strip()[:80]}...")
    except Exception as e:
        print(f"❌ {name}: Error - {e}")
        results.append((name, 0, str(e)))
    print()

print("="*60)
print("📊 Summary:")
print()

best = max(results, key=lambda x: x[1])
if best[1] > 0:
    print(f"🏆 Best config: {best[0]}")
    print(f"   Extracted: {best[1]} characters")
    print(f"   Preview: {best[2][:100]}")
    print()
    print(f"✅ Use this config in your script: {best[0]}")
else:
    print("❌ No text extracted with any configuration")
    print()
    print("This means:")
    print("  • Screen has no readable text")
    print("  • Text is in unsupported font/language")
    print("  • Text is too small or blurry")
    print("  • Screen resolution or contrast issue")
    print()
    print("💡 Try:")
    print("  1. Open a document with large, clear text")
    print("  2. Use a web page with good contrast")
    print("  3. Check debug_screenshot_test.png to see what was captured")
