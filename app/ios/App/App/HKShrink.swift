import AVFoundation
import CoreGraphics
import ImageIO

/// Makes a phone video small enough to send in the chat, with the iPhone's own video chip (used by HKVid).
/// 1280 px on the long side at most, 30 frames a second, H.264 + AAC in an .mp4 that starts playing while it loads.
/// HDR is turned into normal colours (a browser or an older phone would show it washed out) and the picture is
/// stored upright. No page and no picker here, so it can also be tried on a Mac.
enum HKShrink {
    struct Info { var dur = 0.0, w = 0, h = 0, h264 = false, size: Int64 = 0 }
    enum Fail: Error { case noVideo, read(String), write(String), cancelled }

    static let maxSend: Int64 = 8_000_000        // an H.264 video up to this size is sent as it is
    static let roof = 22e6 * 8.0                 // never above this many bits (the server takes 25 MB)
    static var maxDur: Double { roof / 450e3 }   // about 6 and a half minutes

    private static func upright(_ t: AVAssetTrack) -> CGRect {
        CGRect(origin: .zero, size: t.naturalSize).applying(t.preferredTransform)
    }

    static func info(_ url: URL) -> Info? {
        let a = AVURLAsset(url: url)
        guard let v = a.tracks(withMediaType: .video).first else { return nil }
        var i = Info(); let r = upright(v)
        i.dur = CMTimeGetSeconds(a.duration); if !i.dur.isFinite { i.dur = 0 }
        i.w = Int(abs(r.width).rounded()); i.h = Int(abs(r.height).rounded())
        if let f = v.formatDescriptions.first { i.h264 = CMFormatDescriptionGetMediaSubType(f as! CMFormatDescription) == kCMVideoCodecType_H264 }
        i.size = ((try? FileManager.default.attributesOfItem(atPath: url.path))?[.size] as? NSNumber)?.int64Value ?? 0
        return i
    }

    /// The first picture, 480 px at most, as JPEG
    static func poster(_ url: URL) -> Data? {
        let a = AVURLAsset(url: url), g = AVAssetImageGenerator(asset: a)
        g.appliesPreferredTrackTransform = true; g.maximumSize = CGSize(width: 480, height: 480)
        g.requestedTimeToleranceBefore = CMTime(seconds: 0.5, preferredTimescale: 600); g.requestedTimeToleranceAfter = CMTime(seconds: 0.5, preferredTimescale: 600)
        let at = CMTime(seconds: min(0.15, max(0, CMTimeGetSeconds(a.duration) / 2)), preferredTimescale: 600)
        guard let img = (try? g.copyCGImage(at: at, actualTime: nil)) ?? (try? g.copyCGImage(at: .zero, actualTime: nil)) else { return nil }
        let out = NSMutableData()
        guard let d = CGImageDestinationCreateWithData(out, "public.jpeg" as CFString, 1, nil) else { return nil }
        CGImageDestinationAddImage(d, img, [kCGImageDestinationLossyCompressionQuality: 0.72] as CFDictionary)
        return CGImageDestinationFinalize(d) ? out as Data : nil
    }

    /// Bits per second for the picture, and its long side. Up to ~45 s the best quality; longer videos aim at about 12 MB
    /// (then a slightly smaller picture looks better than a big one full of blocks) and never go over the server's limit.
    static func plan(dur: Double) -> (bits: Double, side: Double) {
        guard dur > 0 else { return (1.8e6, 1280) }
        let want = 12e6 * 8 / dur - 110e3, most = roof / dur - 110e3
        let b = max(450e3, min(2.2e6, most, max(want, 1.0e6)))
        return (b, b >= 1.5e6 ? 1280 : b >= 0.9e6 ? 960 : 854)
    }

    /// Blocks until the smaller copy is written. Call it on a background queue.
    static func run(_ src: URL, to dst: URL, stop: @escaping () -> Bool = { false }, progress: @escaping (Double) -> Void) throws {
        let a = AVURLAsset(url: src)
        guard let vt = a.tracks(withMediaType: .video).first else { throw Fail.noVideo }
        let len = a.duration, dur = CMTimeGetSeconds(len), (bits, side) = plan(dur: dur)
        let r = upright(vt), w0 = abs(r.width), h0 = abs(r.height)
        guard w0 > 0, h0 > 0 else { throw Fail.noVideo }
        let k = min(1, side / Double(max(w0, h0)))
        func even(_ x: Double) -> CGFloat { CGFloat(max(2, (x / 2).rounded() * 2)) }
        let size = CGSize(width: even(Double(w0) * k), height: even(Double(h0) * k))
        let fps = min(30, max(1, vt.nominalFrameRate > 0 ? vt.nominalFrameRate : 30))

        // the picture: upright, scaled, normal colours
        let comp = AVMutableVideoComposition()
        comp.renderSize = size
        comp.frameDuration = CMTime(value: 1000, timescale: CMTimeScale((fps * 1000).rounded()))
        comp.colorPrimaries = AVVideoColorPrimaries_ITU_R_709_2
        comp.colorTransferFunction = AVVideoTransferFunction_ITU_R_709_2
        comp.colorYCbCrMatrix = AVVideoYCbCrMatrix_ITU_R_709_2
        let layer = AVMutableVideoCompositionLayerInstruction(assetTrack: vt)
        layer.setTransform(vt.preferredTransform
            .concatenating(CGAffineTransform(translationX: -r.minX, y: -r.minY))
            .concatenating(CGAffineTransform(scaleX: size.width / w0, y: size.height / h0)), at: .zero)
        let ins = AVMutableVideoCompositionInstruction()
        ins.timeRange = CMTimeRange(start: .zero, duration: len)
        ins.layerInstructions = [layer]
        comp.instructions = [ins]

        let reader = try AVAssetReader(asset: a)
        let vOut = AVAssetReaderVideoCompositionOutput(videoTracks: [vt], videoSettings: [
            kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_420YpCbCr8BiPlanarVideoRange])
        vOut.videoComposition = comp; vOut.alwaysCopiesSampleData = false
        guard reader.canAdd(vOut) else { throw Fail.read("video") }
        reader.add(vOut)

        try? FileManager.default.removeItem(at: dst)
        let writer = try AVAssetWriter(outputURL: dst, fileType: .mp4)
        writer.shouldOptimizeForNetworkUse = true
        let vIn = AVAssetWriterInput(mediaType: .video, outputSettings: [
            AVVideoCodecKey: AVVideoCodecType.h264, AVVideoWidthKey: Int(size.width), AVVideoHeightKey: Int(size.height),
            AVVideoColorPropertiesKey: [AVVideoColorPrimariesKey: AVVideoColorPrimaries_ITU_R_709_2,
                                        AVVideoTransferFunctionKey: AVVideoTransferFunction_ITU_R_709_2,
                                        AVVideoYCbCrMatrixKey: AVVideoYCbCrMatrix_ITU_R_709_2],
            AVVideoCompressionPropertiesKey: [AVVideoAverageBitRateKey: Int(bits), AVVideoProfileLevelKey: AVVideoProfileLevelH264HighAutoLevel,
                                              AVVideoH264EntropyModeKey: AVVideoH264EntropyModeCABAC,
                                              AVVideoExpectedSourceFrameRateKey: Int(fps.rounded()), AVVideoMaxKeyFrameIntervalDurationKey: 3]])
        vIn.expectsMediaDataInRealTime = false
        guard writer.canAdd(vIn) else { throw Fail.write("video") }
        writer.add(vIn)

        // the sound. A new iPhone also stores a second, "spatial" track: only the normal one is taken
        var aOut: AVAssetReaderAudioMixOutput?, aIn: AVAssetWriterInput?
        let sounds = a.tracks(withMediaType: .audio)
        if let at = sounds.first(where: { $0.isEnabled }) ?? sounds.first {
            let o = AVAssetReaderAudioMixOutput(audioTracks: [at], audioSettings: [
                AVFormatIDKey: kAudioFormatLinearPCM, AVSampleRateKey: 44100, AVNumberOfChannelsKey: 2,
                AVLinearPCMBitDepthKey: 16, AVLinearPCMIsFloatKey: false, AVLinearPCMIsBigEndianKey: false, AVLinearPCMIsNonInterleaved: false])
            let i = AVAssetWriterInput(mediaType: .audio, outputSettings: [
                AVFormatIDKey: kAudioFormatMPEG4AAC, AVSampleRateKey: 44100, AVNumberOfChannelsKey: 2, AVEncoderBitRateKey: 96000])
            i.expectsMediaDataInRealTime = false
            if reader.canAdd(o), writer.canAdd(i) { reader.add(o); writer.add(i); aOut = o; aIn = i }
        }

        guard writer.startWriting() else { throw Fail.write("start \(String(describing: writer.error))") }
        guard reader.startReading() else { writer.cancelWriting(); throw Fail.read("start \(String(describing: reader.error))") }
        writer.startSession(atSourceTime: .zero)

        let g = DispatchGroup(), total = max(0.1, dur)
        func pump(_ input: AVAssetWriterInput, _ output: AVAssetReaderOutput, _ name: String, _ seen: @escaping (Double) -> Void) {
            g.enter()
            var over = false
            input.requestMediaDataWhenReady(on: DispatchQueue(label: "hk.vid." + name, qos: .userInitiated)) {
                while !over, input.isReadyForMoreMediaData {
                    autoreleasepool {
                        if !stop(), reader.status == .reading, let b = output.copyNextSampleBuffer(), input.append(b) {
                            seen(CMTimeGetSeconds(CMSampleBufferGetPresentationTimeStamp(b)))
                        } else { over = true; input.markAsFinished(); g.leave() }
                    }
                }
            }
        }
        var told = 0.0
        pump(vIn, vOut, "v") { t in let p = min(1, t / total); if p - told >= 0.02 { told = p; progress(p) } }
        if let aOut = aOut, let aIn = aIn { pump(aIn, aOut, "a") { _ in } }
        g.wait()

        if stop() { reader.cancelReading(); writer.cancelWriting(); try? FileManager.default.removeItem(at: dst); throw Fail.cancelled }
        if reader.status == .failed || writer.status == .failed {
            let e = "\(String(describing: reader.error)) / \(String(describing: writer.error))"
            reader.cancelReading(); writer.cancelWriting(); try? FileManager.default.removeItem(at: dst); throw Fail.write(e)
        }
        let done = DispatchSemaphore(value: 0)
        writer.finishWriting { done.signal() }
        done.wait()
        guard writer.status == .completed else { try? FileManager.default.removeItem(at: dst); throw Fail.write("finish \(String(describing: writer.error))") }
        progress(1)
    }
}
