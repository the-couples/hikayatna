import Foundation
import CoreVideo
#if canImport(UIKit)
import UIKit
import ReplayKit
#endif

/// Screen sharing in calls, the app's side: waits for the broadcast extension (HKScreen target) on a local socket and hands
/// its pictures to the call (HKCall). A screen that does not change sends no pictures: the last one is repeated twice a
/// second, so a partner whose connection just came back sees it too.
final class HKScreen {
    static let shared = HKScreen()
    /// any thread: a picture, its rotation in degrees
    var onFrame: ((CVPixelBuffer, Int) -> Void)?
    /// main thread
    var onState: ((Bool) -> Void)?
    private(set) var live = false

    private let lock = NSLock()
    private var lfd: Int32 = -1
    private var cfd: Int32 = -1
    private var gen = 0
    private var lastPB: CVPixelBuffer?
    private var lastRot = 0
    private var lastT = 0.0
    private var timer: DispatchSourceTimer?

    /// ready for the extension from now on (until stop)
    @discardableResult
    func listen() -> Bool {
        lock.lock(); defer { lock.unlock() }
        if lfd >= 0 { return true }
        guard let p = HKScreenWire.path, var a = HKScreenWire.address(p) else { return false }
        unlink(p)
        let fd = HKScreenWire.socket()
        guard fd >= 0 else { return false }
        let r = withUnsafePointer(to: &a) { $0.withMemoryRebound(to: sockaddr.self, capacity: 1) { bind(fd, $0, socklen_t(MemoryLayout<sockaddr_un>.size)) } }
        guard r == 0, Foundation.listen(fd, 1) == 0 else { close(fd); return false }
        lfd = fd
        gen += 1
        let g = gen
        Thread.detachNewThread { [weak self] in
            while true {
                let c = accept(fd, nil, nil)
                if c < 0 { if errno == EINTR { continue }; break }
                self?.serve(c, g)
            }
        }
        return true
    }

    /// sharing is over (stop button, the call ended): the extension sees the closed connection and stops
    func stop() {
        lock.lock()
        gen += 1
        if cfd >= 0 { shutdown(cfd, SHUT_RDWR) }
        if lfd >= 0 { shutdown(lfd, SHUT_RDWR); close(lfd); lfd = -1; if let p = HKScreenWire.path { unlink(p) } }
        lock.unlock()
    }

    private func serve(_ c: Int32, _ g: Int) {
        var one: Int32 = 1, big: Int32 = 1 << 20
        setsockopt(c, SOL_SOCKET, SO_NOSIGPIPE, &one, socklen_t(MemoryLayout<Int32>.size))
        setsockopt(c, SOL_SOCKET, SO_RCVBUF, &big, socklen_t(MemoryLayout<Int32>.size))
        lock.lock()
        guard g == gen else { lock.unlock(); close(c); return }
        cfd = c
        lock.unlock()
        var head = [UInt8](repeating: 0, count: HKScreenWire.headSize)
        var pool: CVPixelBufferPool?, key = (0, 0, false), told = false
        while head.withUnsafeMutableBytes({ HKScreenWire.receive(c, $0.baseAddress!, $0.count) }), let h = HKScreenWire.Head(head) {
            if pool == nil || key != (h.w, h.h, h.full) {
                let at: [String: Any] = [kCVPixelBufferPixelFormatTypeKey as String: h.full ? kCVPixelFormatType_420YpCbCr8BiPlanarFullRange : kCVPixelFormatType_420YpCbCr8BiPlanarVideoRange,
                                         kCVPixelBufferWidthKey as String: h.w, kCVPixelBufferHeightKey as String: h.h,
                                         kCVPixelBufferIOSurfacePropertiesKey as String: [String: Any]()]
                pool = nil
                CVPixelBufferPoolCreate(nil, nil, at as CFDictionary, &pool)
                key = (h.w, h.h, h.full)
            }
            var out: CVPixelBuffer?
            guard let pl = pool, CVPixelBufferPoolCreatePixelBuffer(nil, pl, &out) == kCVReturnSuccess, let pb = out else { break }
            guard fill(pb, h, c) else { break }
            lock.lock(); let mine = g == gen; if mine { lastPB = pb; lastRot = h.rot; lastT = ProcessInfo.processInfo.systemUptime }; lock.unlock()
            guard mine else { break }
            if !told { told = true; state(true); repeatLast(true) }
            onFrame?(pb, h.rot)
        }
        lock.lock(); if cfd == c { cfd = -1 }; lastPB = nil; lock.unlock()
        close(c)
        if told { repeatLast(false); state(false) }
    }

    private func fill(_ pb: CVPixelBuffer, _ h: HKScreenWire.Head, _ c: Int32) -> Bool {
        CVPixelBufferLockBaseAddress(pb, [])
        defer { CVPixelBufferUnlockBaseAddress(pb, []) }
        for (i, rows) in [(0, h.h), (1, h.h / 2)] {
            guard let b = CVPixelBufferGetBaseAddressOfPlane(pb, i) else { return false }
            let rb = CVPixelBufferGetBytesPerRowOfPlane(pb, i)
            if rb == h.w { if !HKScreenWire.receive(c, b, h.w * rows) { return false } }
            else { for y in 0..<rows where !HKScreenWire.receive(c, b + y * rb, h.w) { return false } }
        }
        return true
    }

    private func state(_ on: Bool) { DispatchQueue.main.async { self.live = on; self.onState?(on) } }

    private func repeatLast(_ on: Bool) {
        lock.lock(); defer { lock.unlock() }
        timer?.cancel(); timer = nil
        guard on else { return }
        let t = DispatchSource.makeTimerSource(queue: DispatchQueue.global(qos: .userInitiated))
        t.schedule(deadline: .now() + 0.5, repeating: 0.5)
        t.setEventHandler { [weak self] in
            guard let self = self else { return }
            self.lock.lock(); let pb = self.lastPB, r = self.lastRot, old = ProcessInfo.processInfo.systemUptime - self.lastT > 0.45; self.lock.unlock()
            if old, let pb = pb { self.onFrame?(pb, r) }
        }
        timer = t
        t.resume()
    }

    #if canImport(UIKit)
    /// iOS's own sheet "share the screen" with this app's extension already chosen; the user confirms there
    func ask(in v: UIView) {
        let p = RPSystemBroadcastPickerView(frame: CGRect(x: -80, y: -80, width: 44, height: 44))
        p.preferredExtension = (Bundle.main.bundleIdentifier ?? "com.hikayatna.app") + ".screen"
        p.showsMicrophoneButton = false
        v.addSubview(p)
        if let b = p.subviews.compactMap({ $0 as? UIButton }).first { b.sendActions(for: .touchUpInside) }
        DispatchQueue.main.asyncAfter(deadline: .now() + 2) { p.removeFromSuperview() }
    }
    #endif
}
