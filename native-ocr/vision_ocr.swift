import AppKit
import Foundation
import Vision

struct OCRResponse: Encodable {
    let success: Bool
    let text: String?
    let error: String?
}

func writeResponse(_ response: OCRResponse) {
    let encoder = JSONEncoder()
    guard let data = try? encoder.encode(response) else {
        FileHandle.standardOutput.write(Data("{\"success\":false,\"error\":\"Failed to encode OCR response\"}\n".utf8))
        return
    }
    FileHandle.standardOutput.write(data)
    FileHandle.standardOutput.write(Data("\n".utf8))
}

guard CommandLine.arguments.count == 2 else {
    writeResponse(OCRResponse(success: false, text: nil, error: "Usage: vision_ocr <image-path>"))
    exit(2)
}

let imagePath = CommandLine.arguments[1]
guard let image = NSImage(contentsOfFile: imagePath) else {
    writeResponse(OCRResponse(success: false, text: nil, error: "Unable to open screenshot"))
    exit(1)
}

var proposedRect = NSRect(origin: .zero, size: image.size)
guard let cgImage = image.cgImage(forProposedRect: &proposedRect, context: nil, hints: nil) else {
    writeResponse(OCRResponse(success: false, text: nil, error: "Unable to decode screenshot"))
    exit(1)
}

let request = VNRecognizeTextRequest()
request.recognitionLevel = .accurate
request.usesLanguageCorrection = true
request.recognitionLanguages = ["en-US"]

do {
    try VNImageRequestHandler(cgImage: cgImage).perform([request])
    let observations = (request.results ?? []).sorted { left, right in
        let verticalDifference = abs(left.boundingBox.midY - right.boundingBox.midY)
        if verticalDifference > 0.015 {
            return left.boundingBox.midY > right.boundingBox.midY
        }
        return left.boundingBox.minX < right.boundingBox.minX
    }
    let text = observations.compactMap { $0.topCandidates(1).first?.string }.joined(separator: "\n")
    guard !text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty else {
        writeResponse(OCRResponse(success: false, text: nil, error: "No text detected in screenshot"))
        exit(0)
    }
    writeResponse(OCRResponse(success: true, text: text, error: nil))
} catch {
    writeResponse(OCRResponse(success: false, text: nil, error: "Vision OCR failed: \(error.localizedDescription)"))
    exit(1)
}