import Foundation
import Combine
import CoreImage
import CoreMedia
import ScreenCaptureKit
import ImageIO
import UniformTypeIdentifiers
import UserNotifications

/// Native full-display capture for the iOS 27+ companion target.
/// The user must explicitly start capture through Apple's system picker.
@MainActor
final class ScreenCaptureManager: NSObject, ObservableObject {
    @Published private(set) var status = "Chưa chia sẻ màn hình"

    /// Receives throttled JPEG frames. Connect this to the native board recognizer
    /// and Stockfish pipeline; do not forward frames to an untrusted endpoint.
    var onFrame: ((Data) -> Void)?

    private let picker = SCContentSharingPicker.shared
    private var stream: SCStream?
    private let frameQueue = DispatchQueue(label: "chess-ai.screen-frames", qos: .userInitiated)

    override init() {
        super.init()
        picker.add(self)
        picker.isActive = true
        picker.defaultConfiguration = SCContentSharingPickerConfiguration()
    }

    func requestNotifications() async -> Bool {
        do {
            let result = try await UNUserNotificationCenter.current()
                .requestAuthorization(options: [.alert, .sound, .badge])
            return result
        } catch {
            status = "Không cấp được quyền thông báo: \(error.localizedDescription)"
            return false
        }
    }

    func beginFullDisplayCapture() {
        guard #available(iOS 27.0, *) else {
            status = "Chia sẻ toàn màn hình ở nền cần iOS 27 trở lên."
            return
        }
        picker.present()
    }

    func stopCapture() {
        let current = stream
        stream = nil
        Task {
            try? await current?.stopCapture()
            status = "Đã dừng chia sẻ màn hình"
        }
    }

    func notifyBestMove(_ move: String, explanation: String? = nil) async {
        let content = UNMutableNotificationContent()
        content.title = "Chess AI · Nước đi mới"
        content.body = explanation ?? "Nước đi tốt nhất: \(move)"
        content.sound = .default
        let request = UNNotificationRequest(
            identifier: "chess-ai-\(UUID().uuidString)",
            content: content,
            trigger: nil
        )
        do {
            try await UNUserNotificationCenter.current().add(request)
        } catch {
            status = "Không gửi được thông báo: \(error.localizedDescription)"
        }
    }

    private func startCapture(with filter: SCContentFilter) async {
        guard #available(iOS 27.0, *) else { return }
        do {
            if let old = stream {
                try? await old.stopCapture()
                stream = nil
            }

            let configuration = SCStreamConfiguration()
            configuration.width = 1280
            configuration.height = 720
            configuration.minimumFrameInterval = CMTime(value: 1, timescale: 2)
            configuration.queueDepth = 3
            configuration.capturesAudio = false

            let newStream = SCStream(filter: filter, configuration: configuration, delegate: self)
            try newStream.addStreamOutput(self, type: .screen, sampleHandlerQueue: frameQueue)
            try await newStream.startCapture()
            stream = newStream
            status = "Đang thu màn hình · có thể tiếp tục khi ứng dụng xuống nền"
        } catch {
            status = "Không thể bắt đầu thu màn hình: \(error.localizedDescription)"
        }
    }
}

extension ScreenCaptureManager: SCContentSharingPickerObserver {
    nonisolated func contentSharingPicker(
        _ picker: SCContentSharingPicker,
        didUpdateWith filter: SCContentFilter,
        for stream: SCStream?
    ) {
        Task { @MainActor in
            await self.startCapture(with: filter)
        }
    }

    nonisolated func contentSharingPicker(
        _ picker: SCContentSharingPicker,
        didCancelFor stream: SCStream?
    ) {
        Task { @MainActor in
            self.status = "Bạn đã hủy chia sẻ màn hình"
        }
    }

    nonisolated func contentSharingPickerStartDidFailWithError(_ error: any Error) {
        Task { @MainActor in
            self.status = "Không mở được bộ chọn màn hình: \(error.localizedDescription)"
        }
    }
}

extension ScreenCaptureManager: SCStreamOutput {
    nonisolated func stream(
        _ stream: SCStream,
        didOutputSampleBuffer sampleBuffer: CMSampleBuffer,
        of outputType: SCStreamOutputType
    ) {
        guard outputType == .screen,
              CMSampleBufferIsValid(sampleBuffer),
              let pixelBuffer = CMSampleBufferGetImageBuffer(sampleBuffer) else { return }

        let image = CIImage(cvPixelBuffer: pixelBuffer)
        let context = CIContext()
        guard let cgImage = context.createCGImage(image, from: image.extent) else { return }
        let jpegData = NSMutableData()
        guard let destination = CGImageDestinationCreateWithData(
            jpegData,
            UTType.jpeg.identifier as CFString,
            1,
            nil
        ) else { return }
        CGImageDestinationAddImage(destination, cgImage, [kCGImageDestinationLossyCompressionQuality: 0.72] as CFDictionary)
        guard CGImageDestinationFinalize(destination) else { return }
        let frameData = jpegData as Data

        Task { @MainActor in
            self.onFrame?(frameData)
        }
    }
}

extension ScreenCaptureManager: SCStreamDelegate {
    nonisolated func stream(_ stream: SCStream, didStopWithError error: any Error) {
        Task { @MainActor in
            self.stream = nil
            self.status = "Phiên chia sẻ đã dừng: \(error.localizedDescription)"
        }
    }
}
