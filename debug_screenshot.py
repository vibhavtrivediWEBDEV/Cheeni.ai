#!/usr/bin/env python3
"""
Debug script to verify screenshot capture
Checks if Python has Screen Recording permission
"""
import sys
import os
from datetime import datetime

print("🔍 Starting screenshot debug...")
print()

# Get Python executable path
python_path = sys.executable
print(f"📍 Python executable: {python_path}")
print()

# Import libraries
try:
    import mss
    from PIL import Image
    print("✅ Libraries imported successfully")
except ImportError as e:
    print(f"❌ Import failed: {e}")
    sys.exit(1)

# Capture screenshot
print()
print("📸 Capturing screenshot...")

try:
    with mss.MSS() as sct:
        monitor = sct.monitors[1]  # Primary monitor
        print(f"🖥️  Monitor: {monitor}")
        
        screenshot = sct.grab(monitor)
        print(f"📐 Size: {screenshot.size}")
        
        # Convert to PIL Image
        img = Image.frombytes("RGB", screenshot.size, screenshot.rgb)
        
        # Save debug image
        debug_file = "debug_screenshot_test.png"
        img.save(debug_file)
        
        print()
        print(f"💾 Screenshot saved: {debug_file}")
        print(f"📁 Full path: {os.path.abspath(debug_file)}")
        print()
        
        # Analyze image
        print("🔬 Analyzing image content...")
        
        # Get image statistics
        pixels = list(img.getdata())
        
        # Count different pixel types
        black_pixels = sum(1 for p in pixels if p == (0, 0, 0) or p == (0, 0, 0, 255))
        white_pixels = sum(1 for p in pixels if p == (255, 255, 255))
        color_pixels = len(pixels) - black_pixels - white_pixels
        
        total_pixels = len(pixels)
        black_pct = (black_pixels / total_pixels) * 100
        white_pct = (white_pixels / total_pixels) * 100
        color_pct = (color_pixels / total_pixels) * 100
        
        print(f"  Total pixels: {total_pixels:,}")
        print(f"  Black pixels: {black_pixels:,} ({black_pct:.1f}%)")
        print(f"  White pixels: {white_pixels:,} ({white_pct:.1f}%)")
        print(f"  Color pixels: {color_pixels:,} ({color_pct:.1f}%)")
        print()
        
        # Diagnose the issue
        if black_pct > 90:
            print("❌ ISSUE DETECTED: Image is mostly BLACK!")
            print()
            print("🔒 This means Python does NOT have Screen Recording permission")
            print()
            print("📋 TO FIX:")
            print()
            print("1. Open: System Settings → Privacy & Security → Screen Recording")
            print()
            print("2. Click the '+' button")
            print()
            print("3. Press Cmd+Shift+G and type this path:")
            print(f"   {python_path}")
            print()
            print("4. Add the Python binary and enable its checkbox")
            print()
            print("5. Also add Terminal app if running from terminal")
            print()
            print("6. Restart Terminal and try again")
            print()
            print("💡 Alternative: Try adding '/usr/bin/python3' if above doesn't work")
            print()
            
        elif color_pct > 10:
            print("✅ SUCCESS: Image has content (not all black)!")
            print()
            print("🎉 Python has Screen Recording permission")
            print()
            print(f"📸 Open {debug_file} to verify the screenshot")
            print()
            print("If you still see 'No text detected', it means:")
            print("  • Screen has no readable text")
            print("  • Text is too small or low contrast")
            print("  • Try opening a document/browser with clear text")
            print()
            
        else:
            print("⚠️ Image mostly white or empty")
            print()
            print("This could mean:")
            print("  • Screen is showing a white/blank window")
            print("  • Or there's a permission issue")
            print()
            print(f"📸 Open {debug_file} to check manually")
            print()
        
        print("="*60)
        print(f"📸 Image saved to: {os.path.abspath(debug_file)}")
        print("="*60)
        print()
        print("Run this command to open the image:")
        print(f"  open {debug_file}")
        print()
        
except Exception as e:
    print(f"❌ Error: {e}")
    import traceback
    traceback.print_exc()
    sys.exit(1)
