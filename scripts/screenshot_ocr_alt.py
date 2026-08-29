#!/usr/bin/env python3
"""
Screenshot OCR - Alternative implementation using pytesseract
Works without Homebrew Tesseract if tesseract binary is in PATH
"""
import sys
import json
import os
import re

# Try to import required modules
try:
    import mss
    from PIL import Image
    import pytesseract
except ImportError as e:
    print(json.dumps({"success": False, "error": f"Missing Python module: {e}. Run: pip3 install mss Pillow pytesseract"}))
    sys.exit(1)

def capture_and_extract():
    """Capture screen and extract text using OCR"""
    
    # Check if tesseract is available
    try:
        # Try to find tesseract binary
        tesseract_version = pytesseract.get_tesseract_version()
        print(f"🔍 Tesseract version: {tesseract_version}", file=sys.stderr)
    except Exception as e:
        error_msg = str(e)
        if "tesseract is not installed" in error_msg.lower() or "not found" in error_msg.lower():
            print(json.dumps({
                "success": False, 
                "error": "Tesseract OCR not found. Install it with:\n  brew install tesseract\nOr download from: https://github.com/UB-Mannheim/tesseract/wiki"
            }))
        else:
            print(json.dumps({"success": False, "error": f"Tesseract error: {error_msg}"}))
        sys.exit(1)
    
    # Capture screenshot
    try:
        # Use MSS class instead of deprecated mss() function
        with mss.MSS() as sct:
            # Get primary monitor
            monitor = sct.monitors[1]  # [0] = all displays, [1] = primary
            screenshot = sct.grab(monitor)
            img = Image.frombytes("RGB", screenshot.size, screenshot.rgb)
            
            print(f"📸 Screenshot captured: {screenshot.size[0]}x{screenshot.size[1]}", file=sys.stderr)
            print(f"🖼️ Image mode: {img.mode}, size: {img.size}", file=sys.stderr)
            
            # Save debug screenshot to project folder (easier to find)
            import os
            script_dir = os.path.dirname(os.path.abspath(__file__))
            project_dir = os.path.dirname(script_dir)
            debug_path = os.path.join(project_dir, 'last_screenshot.png')
            img.save(debug_path)
            print(f"💾 Screenshot saved to: {debug_path}", file=sys.stderr)
            print(f"📁 Open with: open {debug_path}", file=sys.stderr)
            print(f"🔍 File exists: {os.path.exists(debug_path)}", file=sys.stderr)
        
        # Try multiple OCR configurations
        print(f"🔄 Running OCR with multiple configs...", file=sys.stderr)
        
        # Try PSM 6 first (better for documents)
        text_psm6 = pytesseract.image_to_string(img, lang='eng', config='--psm 6').strip()
        
        # Try PSM 11 (better for sparse text)
        text_psm11 = pytesseract.image_to_string(img, lang='eng', config='--psm 11').strip()
        
        # Try default (PSM 3)
        text_default = pytesseract.image_to_string(img, lang='eng').strip()
        
        print(f"📊 OCR Results:", file=sys.stderr)
        print(f"   PSM 6:  {len(text_psm6)} chars - {text_psm6[:50]}...", file=sys.stderr)
        print(f"   PSM 11: {len(text_psm11)} chars - {text_psm11[:50]}...", file=sys.stderr)
        print(f"   Default: {len(text_default)} chars - {text_default[:50]}...", file=sys.stderr)
        
        # Choose the best result (most words, not just characters)
        def count_words(text):
            # Filter out garbage - only count actual words with letters
            words = re.findall(r'\b[a-zA-Z]{2,}\b', text)
            return len(words)
        
        results = [
            (text_psm6, count_words(text_psm6), 'PSM 6'),
            (text_psm11, count_words(text_psm11), 'PSM 11'),
            (text_default, count_words(text_default), 'Default')
        ]
        
        # Sort by number of valid words
        results.sort(key=lambda x: x[1], reverse=True)
        
        best_text, best_word_count, best_config = results[0]
        
        print(f"🏆 Best config: {best_config} with {best_word_count} valid words", file=sys.stderr)
        
        # Clean up the text
        # Remove excessive whitespace
        text = re.sub(r'\n\s*\n', '\n\n', best_text)
        # Remove lines that are mostly symbols
        lines = text.split('\n')
        clean_lines = []
        for line in lines:
            line = line.strip()
            if not line:
                continue
            # Count letters vs total chars
            letter_count = sum(1 for c in line if c.isalpha())
            total_chars = len(line.replace(' ', ''))
            if total_chars > 0:
                letter_ratio = letter_count / total_chars
                # Keep lines that are at least 30% letters
                if letter_ratio > 0.3:
                    clean_lines.append(line)
        
        text = '\n'.join(clean_lines)
        
        if not text:
            print(f"⚠️ No valid text found (all garbage filtered out)", file=sys.stderr)
            print(json.dumps({"success": False, "error": "No text detected in screenshot"}))
            sys.exit(0)
        
        print(f"✅ Final extracted text: {len(text)} chars, {best_word_count} words", file=sys.stderr)
        print(f"📝 Preview: {text[:100]}...", file=sys.stderr)
        
        return text
        
    except Exception as e:
        print(f"❌ Exception: {str(e)}", file=sys.stderr)
        import traceback
        traceback.print_exc(file=sys.stderr)
        print(json.dumps({"success": False, "error": f"Screenshot/OCR failed: {str(e)}"}))
        sys.exit(1)

if __name__ == "__main__":
    result = capture_and_extract()
    if result:
        print(json.dumps({"success": True, "text": result}))
