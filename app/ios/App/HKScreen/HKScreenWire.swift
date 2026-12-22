import Foundation
import CoreVideo
import Accelerate

/// Screen sharing in calls (2026-12-22): how the screen's pictures travel from the broadcast extension (HKScreen, a
/// separate small program started by iOS) to the app, which sends them inside the running call. A local socket inside the
/// App Group: nothing is written to the disk and nothing leaves the phone here. Used by both programs.
///
/// One picture = 24-byte head (magic, rotation, width, height, time) + the picture's two planes (NV12, no padding).
enum HKScreenWire {
    static let magic: UInt32 = 0x484B_5331  // "HKS1"
    static let headSize = 24
    /// longest side that is sent: sharp enough to read text, small enough for the extension's 50 MB memory limit
    static let maxSide = 1280
    static let fps = 15.0

    static var path: String? {
        #if targetEnvironment(simulator) || os(macOS)
        return "/private/tmp/hkscreen.sock"  // tests on the Mac (iOS has no screen broadcast in the simulator)
        #else
        return FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: "group.com.hikayatna.app")?.appendingPathComponent("hkscr").path
        #endif
    }

    struct Head { var rot: Int; var w: Int; var h: Int; var t: Int64
        /// brightness goes 0...255 (else 16...235): what the screen recorder gave
        var full = true
        /// bytes of the two planes
        var size: Int { w * h + w * (h / 2) }
        var ok: Bool { w >= 2 && h >= 2 && w <= 4096 && h <= 4096 && w % 2 == 0 && h % 2 == 0 && [0, 90, 180, 270].contains(rot) }
        func bytes() -> [UInt8] {
            var b = [UInt8](repeating: 0, count: HKScreenWire.headSize)
            b.withUnsafeMutableBytes { p in
                p.storeBytes(of: HKScreenWire.magic, toByteOffset: 0, as: UInt32.self)
                p.storeBytes(of: UInt32(rot) | (full ? 0x1_0000 : 0), toByteOffset: 4, as: UInt32.self)
                p.storeBytes(of: UInt32(w), toByteOffset: 8, as: UInt32.self)
                p.storeBytes(of: UInt32(h), toByteOffset: 12, as: UInt32.self)
                p.storeBytes(of: t, toByteOffset: 16, as: Int64.self)
            }
            return b
        }
        init(rot: Int, w: Int, h: Int, t: Int64, full: Bool) { self.rot = rot; self.w = w; self.h = h; self.t = t; self.full = full }
        init?(_ b: [UInt8]) {
            guard b.count == HKScreenWire.headSize else { return nil }
            let v = b.withUnsafeBytes { p in (p.load(fromByteOffset: 0, as: UInt32.self), p.load(fromByteOffset: 4, as: UInt32.self), p.load(fromByteOffset: 8, as: UInt32.self), p.load(fromByteOffset: 12, as: UInt32.self), p.load(fromByteOffset: 16, as: Int64.self)) }
            guard v.0 == HKScreenWire.magic else { return nil }
            rot = Int(v.1 & 0xFFFF); full = v.1 & 0x1_0000 != 0; w = Int(v.2); h = Int(v.3); t = v.4
            guard ok else { return nil }
        }
    }

    // MARK: socket

    static func address(_ path: String) -> sockaddr_un? {
        var a = sockaddr_un()
        a.sun_family = sa_family_t(AF_UNIX)
        let b = Array(path.utf8CString)
        guard b.count <= MemoryLayout.size(ofValue: a.sun_path) else { return nil }
        withUnsafeMutableBytes(of: &a.sun_path) { p in b.withUnsafeBytes { p.copyMemory(from: $0) } }
        a.sun_len = UInt8(MemoryLayout<sockaddr_un>.size)
        return a
    }

    static func socket() -> Int32 {
        let fd = Foundation.socket(AF_UNIX, SOCK_STREAM, 0)
        guard fd >= 0 else { return -1 }
        var one: Int32 = 1, buf: Int32 = 1 << 20
        setsockopt(fd, SOL_SOCKET, SO_NOSIGPIPE, &one, socklen_t(MemoryLayout<Int32>.size))
        setsockopt(fd, SOL_SOCKET, SO_SNDBUF, &buf, socklen_t(MemoryLayout<Int32>.size))
        setsockopt(fd, SOL_SOCKET, SO_RCVBUF, &buf, socklen_t(MemoryLayout<Int32>.size))
        return fd
    }

    /// the extension: connect to the app (-1: the app is not waiting for a screen)
    static func connect() -> Int32 {
        guard let p = path, var a = address(p) else { return -1 }
        let fd = socket()
        guard fd >= 0 else { return -1 }
        let r = withUnsafePointer(to: &a) { $0.withMemoryRebound(to: sockaddr.self, capacity: 1) { Foundation.connect(fd, $0, socklen_t(MemoryLayout<sockaddr_un>.size)) } }
        if r != 0 { close(fd); return -1 }
        return fd
    }

    static func send(_ fd: Int32, _ p: UnsafeRawPointer, _ n: Int) -> Bool {
        var o = 0
        while o < n {
            let r = write(fd, p + o, n - o)
            if r < 0 { if errno == EINTR { continue }; return false }
            if r == 0 { return false }
            o += r
        }
        return true
    }

    static func receive(_ fd: Int32, _ p: UnsafeMutableRawPointer, _ n: Int) -> Bool {
        var o = 0
        while o < n {
            let r = read(fd, p + o, n - o)
            if r < 0 { if errno == EINTR { continue }; return false }
            if r == 0 { return false }
            o += r
        }
        return true
    }
}

/// The extension's side: makes each screen picture smaller and sends it. One picture at a time in a single reused block of
/// memory; while one is still on its way the next ones are skipped.
final class HKScreenSender {
    private let fd: Int32
    private let q = DispatchQueue(label: "hk.screen.send")
    private let lock = NSLock()
    private var busy = false
    private var dead = false
    private var last = 0.0
    private var buf: UnsafeMutableRawPointer?
    private var cap = 0
    private var tmp: UnsafeMutableRawPointer?
    private var tmpCap = 0
    /// the app closed the connection (sharing stopped there, or the call ended)
    var onClosed: (() -> Void)?

    init(fd: Int32) {
        self.fd = fd
        Thread.detachNewThread { [weak self] in
            var c: UInt8 = 0
            while true {  // the app never writes: this returns when the connection ends
                let r = read(fd, &c, 1)
                if r < 0 && errno == EINTR { continue }
                if r <= 0 { break }
            }
            self?.closed()
        }
    }
    deinit { free(buf); free(tmp) }

    private func closed() {
        lock.lock(); let was = dead; dead = true; lock.unlock()
        if !was { onClosed?() }
    }

    /// the user stopped sharing (iOS's own button)
    func stop() {
        lock.lock(); let was = dead; dead = true; lock.unlock()
        if !was { shutdown(fd, SHUT_RDWR) }
    }

    /// pb: the screen (420v / 420f). Returns at once; the pixels are read before it returns.
    @discardableResult
    func send(_ pb: CVPixelBuffer, rot: Int, now: Double) -> Bool {
        lock.lock()
        if dead || busy || now - last < 0.92 / HKScreenWire.fps { lock.unlock(); return false }
        busy = true; last = now
        lock.unlock()
        guard let h = shrink(pb, rot: rot, t: Int64(now * 1e9)) else { lock.lock(); busy = false; lock.unlock(); return false }
        q.async { [weak self] in
            guard let self = self, let b = self.buf else { return }
            let ok = h.bytes().withUnsafeBytes { HKScreenWire.send(self.fd, $0.baseAddress!, $0.count) } && HKScreenWire.send(self.fd, b, h.size)
            self.lock.lock(); self.busy = false; self.lock.unlock()
            if !ok { self.closed() }
        }
        return true
    }

    private func shrink(_ pb: CVPixelBuffer, rot: Int, t: Int64) -> HKScreenWire.Head? {
        let f = CVPixelBufferGetPixelFormatType(pb)
        guard f == kCVPixelFormatType_420YpCbCr8BiPlanarFullRange || f == kCVPixelFormatType_420YpCbCr8BiPlanarVideoRange,
              CVPixelBufferLockBaseAddress(pb, .readOnly) == kCVReturnSuccess else { return nil }
        defer { CVPixelBufferUnlockBaseAddress(pb, .readOnly) }
        let sw = CVPixelBufferGetWidthOfPlane(pb, 0), sh = CVPixelBufferGetHeightOfPlane(pb, 0)
        guard sw > 1, sh > 1, let sy = CVPixelBufferGetBaseAddressOfPlane(pb, 0), let suv = CVPixelBufferGetBaseAddressOfPlane(pb, 1) else { return nil }
        let k = min(1, Double(HKScreenWire.maxSide) / Double(max(sw, sh)))
        let w = max(2, Int((Double(sw) * k).rounded()) & ~1), h = max(2, Int((Double(sh) * k).rounded()) & ~1)
        let head = HKScreenWire.Head(rot: rot, w: w, h: h, t: t, full: f == kCVPixelFormatType_420YpCbCr8BiPlanarFullRange)
        guard head.ok else { return nil }
        if cap < head.size { free(buf); buf = malloc(head.size); cap = buf == nil ? 0 : head.size }
        guard let b = buf else { return nil }
        var iy = vImage_Buffer(data: sy, height: vImagePixelCount(sh), width: vImagePixelCount(sw), rowBytes: CVPixelBufferGetBytesPerRowOfPlane(pb, 0))
        var oy = vImage_Buffer(data: b, height: vImagePixelCount(h), width: vImagePixelCount(w), rowBytes: w)
        var ic = vImage_Buffer(data: suv, height: vImagePixelCount(CVPixelBufferGetHeightOfPlane(pb, 1)), width: vImagePixelCount(CVPixelBufferGetWidthOfPlane(pb, 1)), rowBytes: CVPixelBufferGetBytesPerRowOfPlane(pb, 1))
        var oc = vImage_Buffer(data: b + w * h, height: vImagePixelCount(h / 2), width: vImagePixelCount(w / 2), rowBytes: w)
        let fl = vImage_Flags(kvImageDoNotTile)
        let need = max(vImageScale_Planar8(&iy, &oy, nil, fl | vImage_Flags(kvImageGetTempBufferSize)), vImageScale_CbCr8(&ic, &oc, nil, fl | vImage_Flags(kvImageGetTempBufferSize)))
        guard need >= 0 else { return nil }
        if tmpCap < need { free(tmp); tmp = malloc(need); tmpCap = tmp == nil ? 0 : need }
        guard vImageScale_Planar8(&iy, &oy, tmp, fl) == kvImageNoError, vImageScale_CbCr8(&ic, &oc, tmp, fl) == kvImageNoError else { return nil }
        return head
    }
}
