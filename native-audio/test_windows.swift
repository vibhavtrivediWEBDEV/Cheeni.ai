import ScreenCaptureKit
import Foundation

Task {
    let content = try await SCShareableContent.excludingDesktopWindows(false, onScreenWindowsOnly: true)
    
    print("📺 Total windows: \(content.windows.count)")
    
    for window in content.windows {
        let appName = window.owningApplication?.applicationName ?? "Unknown"
        let windowName = window.title ?? "No title"
        print("🪟 \(appName): \(windowName)")
    }
    
    exit(0)
}

RunLoop.main.run()
