import ExpoModulesCore
import MobileVLCKit
import UIKit

/// Bản iOS của cam-kit (giai đoạn 4). Có: ô video RTSP/HLS (libVLC), chụp ảnh.
/// Chưa có trên iOS: quét ONVIF (cần quyền multicast của Apple), ghi hình, Hub, widget — JS tự ẩn các nút này
/// vì các hàm trả giá trị rỗng / false.
public class CamKitModule: Module {
  public func definition() -> ModuleDefinition {
    Name("CamKit")
    Events("onRecordEnd", "onTalkState")

    AsyncFunction("deviceInfo") { () -> [String: Any] in
      let mem = ProcessInfo.processInfo.physicalMemory / (1024 * 1024)
      return [
        "totalMemMb": mem,
        "lowRam": mem < 2500,
        "cores": ProcessInfo.processInfo.activeProcessorCount,
        "maxAvc": 0,
        "maxHevc": 0,
        "sdk": 0,
      ]
    }
    AsyncFunction("discover") { (_: Int) -> [[String: String]] in [] }
    AsyncFunction("localNetwork") { () -> [String: Any?] in ["ip": nil, "prefix": 0] }
    AsyncFunction("scanPorts") { (_: [String], _: [Int], _: Int) -> [[String: Any]] in [] }
    AsyncFunction("recordingIds") { () -> [String] in [] }
    AsyncFunction("recordStart") { (_: String, _: String, _: Bool, _: Int) throws -> [String: Any] in
      throw Exception(name: "ERR_UNSUPPORTED", description: "Ghi hình chưa có trên iOS")
    }
    AsyncFunction("recordStop") { (_: String) -> [String: Any] in [:] }
    AsyncFunction("requestMic") { () -> [String: Any] in ["granted": false, "status": "denied"] }
    AsyncFunction("talkProbe") { (_: String) -> String? in nil }
    AsyncFunction("talkStart") { (_: String) throws -> Bool in
      throw Exception(name: "ERR_UNSUPPORTED", description: "Đàm thoại chưa có trên iOS")
    }
    AsyncFunction("talkStop") { () -> Bool in true }
    AsyncFunction("enterPip") { (_: Int, _: Int) -> Bool in false }
    AsyncFunction("setOrientation") { (_: String) in }
    AsyncFunction("hubStart") { (_: String) -> Bool in false }
    AsyncFunction("hubStop") { () -> Bool in false }
    AsyncFunction("hubRunning") { () -> Bool in false }
    AsyncFunction("updateWidget") { (_: String) -> Int in 0 }

    View(CamView.self) {
      Events("onCamState", "onCamSize")
      Prop("url") { (view: CamView, v: String?) in view.url = v }
      Prop("active") { (view: CamView, v: Bool) in view.active = v }
      Prop("muted") { (view: CamView, v: Bool) in view.muted = v }
      Prop("tcp") { (view: CamView, v: Bool) in view.tcp = v }
      Prop("texture") { (_: CamView, _: Bool) in }
      Prop("fit") { (view: CamView, v: String?) in view.fit = v ?? "contain" }
      Prop("zoom") { (view: CamView, v: Double) in view.zoom = v }
      Prop("panX") { (_: CamView, _: Double) in }
      Prop("panY") { (_: CamView, _: Double) in }
      Prop("retryKey") { (view: CamView, v: Int) in view.retryKey = v }
      OnViewDidUpdateProps { (view: CamView) in view.apply() }
      AsyncFunction("snapshot") { (view: CamView, maxWidth: Int, quality: Int, promise: Promise) in
        view.snapshot(maxWidth: maxWidth, quality: quality, promise: promise)
      }
    }
  }
}

public class CamView: ExpoView, VLCMediaPlayerDelegate {
  let onCamState = EventDispatcher()
  let onCamSize = EventDispatcher()
  var url: String?
  var active = false
  var muted = true
  var tcp = false
  var fit = "contain"
  var zoom = 1.0
  var retryKey = 0

  private let drawable = UIView()
  private var player: VLCMediaPlayer?
  private var playingUrl: String?
  private var playingRetry = 0

  public required init(appContext: AppContext? = nil) {
    super.init(appContext: appContext)
    backgroundColor = .black
    clipsToBounds = true
    drawable.backgroundColor = .black
    addSubview(drawable)
  }

  public override func layoutSubviews() {
    super.layoutSubviews()
    drawable.frame = bounds
    let z = CGFloat(max(1.0, min(8.0, zoom)))
    drawable.transform = CGAffineTransform(scaleX: z, y: z)
  }

  func apply() {
    let want = active && !(url ?? "").isEmpty && window != nil
    if !want {
      stop()
      if !active { emit("idle") }
    } else if player == nil || playingUrl != url || playingRetry != retryKey {
      start()
    }
    player?.audio?.isMuted = muted
    player?.videoAspectRatio = nil
    player?.scaleFactor = 0
    setNeedsLayout()
  }

  public override func didMoveToWindow() {
    super.didMoveToWindow()
    if window == nil { stop() } else { apply() }
  }

  private func start() {
    stop()
    guard let u = url, let mediaUrl = URL(string: u) else { return }
    let p = VLCMediaPlayer()
    p.drawable = drawable
    p.delegate = self
    let media = VLCMedia(url: mediaUrl)
    media.addOptions([
      "network-caching": 300,
      "rtsp-tcp": tcp ? 1 : 0,
      "clock-jitter": 0,
      "clock-synchro": 0,
    ])
    p.media = media
    p.audio?.isMuted = muted
    p.play()
    player = p
    playingUrl = u
    playingRetry = retryKey
    emit("connecting")
  }

  private func stop() {
    guard let p = player else { return }
    player = nil
    playingUrl = nil
    p.delegate = nil
    p.stop()
  }

  public func mediaPlayerStateChanged(_ aNotification: Notification) {
    guard let p = player else { return }
    switch p.state {
    case .buffering: emit("buffering")
    case .playing:
      emit("playing")
      let s = p.videoSize
      if s.width > 0 { onCamSize(["width": Int(s.width), "height": Int(s.height)]) }
    case .error: emit("error", code: "NETWORK", message: "Không phát được luồng")
    case .ended, .stopped: if active { emit("ended") }
    default: break
    }
  }

  func snapshot(maxWidth: Int, quality: Int, promise: Promise) {
    let renderer = UIGraphicsImageRenderer(bounds: drawable.bounds)
    let img = renderer.image { _ in drawable.drawHierarchy(in: drawable.bounds, afterScreenUpdates: false) }
    var out = img
    if maxWidth > 0 && Int(img.size.width) > maxWidth {
      let h = img.size.height * CGFloat(maxWidth) / img.size.width
      out = UIGraphicsImageRenderer(size: CGSize(width: CGFloat(maxWidth), height: h)).image { _ in
        img.draw(in: CGRect(x: 0, y: 0, width: CGFloat(maxWidth), height: h))
      }
    }
    guard let data = out.jpegData(compressionQuality: CGFloat(max(40, min(95, quality))) / 100) else {
      promise.reject("ERR_NO_FRAME", "Chưa có hình để chụp")
      return
    }
    let file = FileManager.default.temporaryDirectory.appendingPathComponent("snap-\(Int(Date().timeIntervalSince1970 * 1000)).jpg")
    do {
      try data.write(to: file)
      promise.resolve(["uri": file.absoluteString, "width": Int(out.size.width), "height": Int(out.size.height)])
    } catch {
      promise.reject("ERR_SAVE", "Không lưu được ảnh")
    }
  }

  private func emit(_ state: String, code: String? = nil, message: String? = nil) {
    onCamState(["state": state, "code": code as Any, "message": message as Any])
  }
}
