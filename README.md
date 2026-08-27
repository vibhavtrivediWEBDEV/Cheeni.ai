# 🤖 GLM-5 Chat Overlay

A production-ready Electron desktop application featuring **live AI chat with GLM-5** with one overlay window per display. Each screen gets its own independent, always-on-top chat window with screen-share exclusion and modern glassmorphism design.

![Electron](https://img.shields.io/badge/Electron-33.2.0-47848F?logo=electron)
![Platform](https://img.shields.io/badge/Platform-Windows%20%7C%20macOS%20%7C%20Linux-lightgrey)
![AI](https://img.shields.io/badge/AI-GLM--5-blue)
![Multi-Display](https://img.shields.io/badge/Mode-One_Window_Per_Screen-green)
![License](https://img.shields.io/badge/License-MIT-blue)

---

## 📋 Table of Contents

- [Features](#-features)
- [Prerequisites](#-prerequisites)
- [Installation](#-installation)
- [Running the App](#-running-the-app)
- [How It Works](#-how-it-works)
- [Building for Production](#-building-for-production)
- [Platform-Specific Notes](#-platform-specific-notes)
- [Testing Screen Share Protection](#-testing-screen-share-protection)
- [Project Structure](#-project-structure)
- [Customization](#-customization)
- [Troubleshooting](#-troubleshooting)
- [Contributing](#-contributing)
- [License](#-license)

---

## ✨ Features

### Core Features
- ✅ **Live GLM-5 AI Chat** - Real-time conversations with GLM-5 AI via Bedrock Mantle API
- ✅ **Chat UI** - Modern messaging interface with input box and message history
- ✅ **One Window Per Display** - Each screen gets its own overlay window
- ✅ **Floating Dark Overlay Window** - Modern glassmorphism design with blur effect
- ✅ **Always on Top** - Highest level (`screen-saver`) ensures window stays above all others
- ✅ **Frameless Window** - Clean, borderless design without title bar
- ✅ **Transparent Background** - Allows for modern glassmorphism effects
- ✅ **Draggable Window** - Drag from header to move the window
- ✅ **Close Button** - Top-right clean close button with hover effects
- ✅ **Screen Share Protection** - `setContentProtection(true)` hides window from Zoom, Google Meet, Teams, etc. (Windows)
- ✅ **Hidden from Taskbar** - Window doesn't appear in taskbar (`skipTaskbar: true`)
- ✅ **Resizable** - User can resize the window as needed
- ✅ **Right-Side Positioning** - Window opens on the right side of each screen

### AI Chat Features ⭐ NEW
- 🤖 **Live GLM-5 Responses** - Real-time AI chat powered by Bedrock Mantle API
- 🤖 **Conversation Context** - Maintains full conversation history for contextual responses
- 🤖 **Typing Indicator** - Shows "GLM-5 is thinking..." while processing
- 🤖 **Persistent Messages** - Chat history saved across app restarts
- 🤖 **Message Bubbles** - Blue for sent, gray for received messages
- 🤖 **Error Handling** - Graceful error messages with retry capability

### Multi-Display Support ⭐ 
- 🖥️ **One Overlay Per Screen** - Automatically creates a window for each connected display
- 🖥️ **Display Hot-Plug** - Automatically creates window when new display is connected
- 🖥️ **Display Removal** - Automatically closes window when display is disconnected
- 🖥️ **Independent Windows** - Each window is independent and draggable
- 🖥️ **Consistent Positioning** - Each window appears in the same relative position (top-right)
- 🖥️ **macOS Spaces Support** - Visible on all Desktops/Spaces/full-screen apps
- 🖥️ **Display Metrics Handling** - Updates position when display resolution changes

### Security Features
- 🔒 **Context Isolation** - Secure renderer-main process communication
- 🔒 **No Node Integration** - Renderer process has no direct Node.js access
- 🔒 **Preload Script** - Safe API bridge between processes
- 🔒 **Content Security Policy** - CSP headers for XSS protection

### UI/UX Features
- 🎨 Modern glassmorphism design
- 🎨 Smooth hover animations
- 🎨 Platform detection badge (Windows/macOS/Linux)
- 🎨 Display ID indicator
- 🎨 Keyboard shortcut (ESC to close)
- 🎨 Well-commented, beginner-friendly code

---

## 🛠️ Prerequisites

Before running this application, ensure you have the following installed:

- **Node.js** (v16.0.0 or higher) - [Download Node.js](https://nodejs.org/)
- **npm** (comes with Node.js) or **yarn**

To check your Node.js version:
```bash
node --version
```

---

## 📥 Installation

1. **Clone or download the repository**
   ```bash
   cd invisible-overlay
   ```

2. **Install dependencies**
   ```bash
   npm install
   ```

---

## 🚀 Running the App

### Development Mode
```bash
npm start
```
or
```bash
npm run dev
```

**What happens:**
- ✅ Tests GLM-5 API connection on startup
- ✅ Electron scans all connected displays
- ✅ Creates one overlay window for each screen
- ✅ Each window appears in the top-right corner of its display
- ✅ All windows stay on top of everything

**Expected Output:**
```
========================================
🤖 Testing GLM-5 Connection...
========================================
✅ GLM-5 Connected Successfully!
========================================

Screen Recording permission status: granted
✅ Screen Recording permission granted - overlay will work!
Found 1 display(s)
Created overlay window for display 1 at position (1020, 80)
```

### Quick Test
1. Run the app: `npm start`
2. Type a message in the chat input box
3. Press Enter or click "Send ↵"
4. Wait for GLM-5 AI response (shows typing indicator)
5. Response appears as gray message bubble
6. Conversation maintains context across messages

---

## 🧠 How It Works

### GLM-5 Integration Flow

```
User Message → Renderer Process
                     ↓
              Preload Script (IPC)
                     ↓
              Main Process (Node.js)
                     ↓
              Chat Service (Axios)
                     ↓
              Bedrock Mantle API
                     ↓
              GLM-5 Model Response
```

### Architecture: One Window Per Display

The app creates a separate BrowserWindow for each connected display:

```
Display 1 (Primary)     Display 2 (Secondary)     Display 3 (Third)
┌──────────────────┐   ┌──────────────────┐   ┌──────────────────┐
│  Overlay Window  │   │  Overlay Window  │   │  Overlay Window  │
│  (Display ID: 1) │   │  (Display ID: 2) │   │  (Display ID: 3) │
└──────────────────┘   └──────────────────┘   └──────────────────┘
```

### Window Creation Flow

1. **App Start**: `createOverlaysForAllDisplays()` is called
2. **Display Scan**: Uses `screen.getAllDisplays()` to get all monitors
3. **Window Creation**: For each display, creates a BrowserWindow
4. **Positioning**: Places each window at top-right of its display
5. **Event Listeners**: Sets up display add/remove handlers

### Key Technical Details

1. **Screen Share Protection**
   - `setContentProtection(true)` is used on Windows
   - Prevents window content from being captured by screen sharing apps
   - Works with: Zoom, Google Meet, Microsoft Teams, OBS (sometimes), etc.

2. **Always on Top**
   - Uses `setAlwaysOnTop(true, 'screen-saver')`
   - Highest level ensures window stays above everything
   - Re-applied after position changes

3. **Frameless + Transparent**
   - `frame: false` removes window borders
   - `transparent: true` enables see-through background
   - CSS `backdrop-filter: blur()` creates glassmorphism effect

4. **Dragging**
   - CSS `-webkit-app-region: drag` makes entire window draggable
   - Buttons use `no-drag` to remain clickable

5. **Multi-Display Management**
   - `Map<displayId, BrowserWindow>` stores all windows
   - Display events: `display-added`, `display-removed`, `display-metrics-changed`
   - Each window is passed its display ID via `additionalArguments`

---

## 🔨 Building for Production

### Build for all platforms
```bash
npm run build
```

### Build for specific platform
```bash
# Windows
npm run build:win

# macOS
npm run build:mac
```

Built files will be saved in the `dist/` directory.

---

## 💻 Platform-Specific Notes

### Windows ✅ (Recommended)
- **Best platform for screen share protection**
- `setContentProtection(true)` works reliably
- Hides from most screen capture apps
- Tested with Zoom, Teams, Google Meet

### macOS ⚠️ (Limited Screen Share Protection)
- Screen share protection support is limited
- May not hide from all screen capture tools
- Works best with macOS 10.15+
- **Excellent Spaces support**
- Window visible across all Desktops and full-screen apps
- **Screen Recording permission REQUIRED (macOS Sonoma+)**
- **App hides from Dock** (accessory-style app)
- **Works over fullscreen Zoom/Meet/Chrome**
- **Visible during screen-sharing**

### Linux ⚠️ (Limited)
- Screen share protection depends on compositor
- GNOME/KDE support varies
- May not work with all screen recorders

---

## 🧪 Testing Screen Share Protection

### Method 1: Use a Second Device
1. Start a Zoom/Google Meet call from another device
2. Share your screen from the device running this app
3. Check if the overlay windows are visible to others on **all screens**

### Method 2: Multi-Monitor Test
1. Connect multiple monitors to your computer
2. Run the app: `npm start`
3. Verify overlay appears on each screen
4. Check that each window stays on top independently
5. Drag one window - others should not be affected

---

## 📁 Project Structure

```
invisible-overlay/
├── main.js              # Electron main process - manages multiple windows
├── preload.js           # Secure bridge (main ↔ renderer)
├── package.json         # Project dependencies & scripts
├── README.md            # This file
└── public/
    └── index.html       # UI (HTML + CSS + JS)
```

### File Descriptions

| File | Purpose |
|------|---------|
| `main.js` | Manages multiple BrowserWindows (one per display), handles display events |
| `preload.js` | Exposes display ID and display info to renderer via contextBridge |
| `public/index.html` | Contains UI, styling, and renderer process logic |
| `package.json` | Dependencies, scripts, and build configuration |

---

## 🎨 Customization

### Change Window Size
Edit `main.js`:
```javascript
const windowWidth = 420;   // Change width
const windowHeight = 300;  // Change height
```

### Change Default Position
Edit `main.js`:
```javascript
const paddingX = 30;  // Padding from right edge
const paddingY = 80; // Padding from top edge
```

### Change Background Color/Opacity
Edit `public/index.html` CSS:
```css
#container {
  background: rgba(12, 12, 14, 0.92);
  /* Change the RGBA values: */
  /* Red: 12, Green: 12, Blue: 14, Alpha: 0.92 */
}
```

### Enable DevTools (Debugging)
Uncomment in `main.js`:
```javascript
win.webContents.openDevTools({ mode: 'detach' });
```

---

## 🔧 Troubleshooting

### macOS: Overlay not appearing over fullscreen apps
**REQUIRED STEPS:**
1. Grant **Screen Recording permission** when prompted
2. **Restart the app** after granting permission (macOS requirement)
3. Verify: App icon should NOT appear in Dock
4. Test: Open Zoom/Meet in fullscreen - overlay should be visible

**Permission Check:**
```bash
# Run app and check console output
npm start
# Should show: "Screen Recording permission status: granted"
```

**Manual Permission Grant:**
- System Settings → Privacy & Security → Screen Recording
- Find "Invisible Overlay" and enable it
- **Restart the app**

### Windows don't appear
- Check if Electron is installed: `npm install`
- Check console for errors: uncomment DevTools in `main.js`
- Verify displays are connected: `screen.getAllDisplays()` should return an array

### Window not on top of browser windows
- The window uses highest always-on-top level (`screen-saver`)
- On macOS, ensure `setVisibleOnAllWorkspaces` is set
- Browser windows may temporarily focus when clicked, but overlay will stay visible

### Can't drag the window
- Buttons use `no-drag` CSS property
- Make sure you're clicking on the container, not on the close button

### Screen share protection not working
- Only fully supported on Windows
- macOS and Linux have limited support
- Some screen capture tools may still see the windows

### Build errors
- Run `npm install` to ensure all dependencies are installed
- Check Node.js version: `node --version` (should be v16+)

### Window disappears when monitor disconnects
- This is expected behavior - the window for that monitor is automatically closed
- Other windows on remaining monitors stay open

### App keeps restarting after quitting (macOS)
**Cause:** Registered as Launch Agent
**Solution:**
```bash
# Check for launch agent
launchctl list | grep invisible

# Remove it
launchctl remove application.com.invisible-overlay.app.XXXXXX

# Kill processes
pkill -9 -f "Invisible Overlay"
```

### macOS: Permission popup not appearing
**Manual trigger:**
- System Settings → Privacy & Security → Screen Recording
- Click the + button
- Navigate to Applications → Invisible Overlay
- Add it and restart the app

---

## 🤝 Contributing

Contributions are welcome! Please feel free to submit a Pull Request.

---

## 📄 License

This project is licensed under the MIT License - see the LICENSE file for details.

---

## 📝 Additional Resources

- [Electron Documentation](https://www.electronjs.org/docs)
- [Electron Screen API](https://www.electronjs.org/docs/latest/api/screen)
- [Electron BrowserWindow](https://www.electronjs.org/docs/latest/api/browser-window)
- [Glassmorphism Design](https://uxdesign.cc/glassmorphism-in-user-interfaces-1f39bb1308c9)

---

**Built with ❤️ using Electron**
# Cheeni.ai
