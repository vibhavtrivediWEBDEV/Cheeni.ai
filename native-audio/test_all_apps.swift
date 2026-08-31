import ScreenCaptureKit
import Foundation

Task {
    let content = try await SCShareableContent.excludingDesktopWindows(false, onScreenWindowsOnly: false)
    
    print("📺 All applications:")
    var apps = Set<String>()
    
    for window in content.windows {
        if let app = window.owningApplication?.applicationName, !app.isEmpty {
            apps.insert(app)
        }
    }
    
    for app in apps.sorted() {
        print("📱 \(app)")
    }
    
    print("\n🔍 Browser windows:")
    for window in content.windows {
        let app = window.owningApplication?.applicationName ?? ""
        let title = window.title ?? ""
        if app.lowercased().contains("chrome") || 
           app.lowercased().contains("safari") || 
           app.lowercased().contains("firefox") ||
           app.lowercased().contains("edge") ||
           title.lowercased().contains("youtube") {
            print("🌐 \(app): \(title)")
        }
    }
    
    exit(0)
}

RunLoop.main.run()
