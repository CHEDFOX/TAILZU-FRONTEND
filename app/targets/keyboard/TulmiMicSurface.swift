import UIKit
import WebKit

/// The mic surface: records from the microphone WITHOUT leaving the host app,
/// by loading a page the SERVER serves into one tiny WKWebView that lives in
/// the keyboard's own view. The page does the recording (getUserMedia +
/// MediaRecorder); this class only owns the web view and speaks a small
/// message protocol with it. No page, HTML or script is compiled in here.
///
/// UNOFFICIAL. This is the "hidden WKWebView" technique (open-source
/// reference: stephancill/ios-keyboard-dictation). Apple has not blessed it
/// and may close it in any iOS release, so the keyboard treats it as a bonus:
/// the server picks it with `kb.mic.route = "page"` and `kb.mic.pageUrl`, and
/// ANY failure makes the keyboard go back, for the rest of the session, to the
/// route that opens the app (`KeyboardViewController.micSurfaceFallBack`).
///
/// What is confirmed (reference README and write-up) and what is ours:
///   - 1x1 pt, alpha 0.01, kept INSIDE the keyboard's view hierarchy, because
///     WebKit throttles a web view that is hidden or detached. (confirmed)
///   - getUserMedia needs a secure context. The reference loads inline HTML
///     with a fake https base URL; here the page is a real https page from our
///     own host, which is a secure context by itself. (our variation)
///   - The keyboard cannot show a permission prompt, so the WKUIDelegate
///     grants microphone capture itself; the app's own microphone permission,
///     given once in the app, still applies. (confirmed)
///   - Audio leaves the page through a script message handler as base64.
///     The reference streams 16 kHz PCM; this takes a MediaRecorder file
///     instead, because the existing upload takes a file. (our design)
///
/// Messages from the page, through `window.webkit.messageHandlers.mic`:
///   {t:"ready"}  {t:"error", name}  {t:"chunk", b64}  {t:"done", mime}
/// Calls into the page: `window.x0mic.start()` and `window.x0mic.stop()`.
///
/// Everything here runs on the main thread.
final class TulmiMicSurface: NSObject {

  enum SurfaceError: Error {
    case unavailable            // iOS too old for the capture delegate
    case refusedURL             // not https on the one allowed host
    case timeout                // no `ready` in time, or no recording came back
    case page(String)           // the page reported an error (NotAllowedError…)
    case noAudio                // the recording was empty
  }

  // MARK: compiled-in limits

  /// The ONE host a page may come from. A server flag can name the path, never
  /// another host: a refused URL is a failure, and a failure is the app route.
  static let allowedHost = "api.x0bot.com"
  // The three limits are the server's to set (knobs). The value is taken as sent,
  // with no range; only a value no timer can run on (zero, negative, not a number)
  // falls back to the default.
  private static func sent(_ v: Double, _ fallback: Double) -> TimeInterval {
    return (v.isFinite && v > 0) ? v : fallback
  }
  /// No `ready` from the page within this long means the start failed. It covers
  /// the first load of the page over the network as well as the microphone opening.
  private static var startTimeout: TimeInterval { sent(knobDouble("kb.mic.page.startSec", 4), 4) }
  /// One recording never runs longer than this.
  private static var maxRecordingSec: TimeInterval { sent(knobDouble("kb.mic.page.maxSec", 120), 120) }
  /// After stop, the page has this long to hand the file over.
  private static var stopTimeout: TimeInterval { sent(knobDouble("kb.mic.page.stopSec", 10), 10) }

  /// https on the allowed host, no credentials, and nothing else.
  static func isAllowed(_ url: URL?) -> Bool {
    guard let url = url,
          url.scheme?.lowercased() == "https",
          url.host?.lowercased() == allowedHost,
          url.user == nil, url.password == nil
    else { return false }
    return true
  }

  // MARK: state

  private enum Phase { case idle, loading, starting, recording, stopping }

  private weak var host: UIView?
  private var webView: WKWebView?
  private var loadedURL: URL?
  private var pageLoaded = false
  private var phase: Phase = .idle

  private var onReady: (() -> Void)?
  private var onFail: ((Error) -> Void)?
  private var stopCompletion: ((Result<URL, Error>) -> Void)?

  private var startTimer: DispatchWorkItem?
  private var limitTimer: DispatchWorkItem?
  private var stopTimer: DispatchWorkItem?

  private var audio = Data()
  private var gotChunks = false

  /// Called when the 120 s cap is reached while recording; the owner should
  /// call `stop`. Set by the keyboard.
  var onLimit: (() -> Void)?

  init(host: UIView) {
    self.host = host
    super.init()
  }

  deinit {
    startTimer?.cancel(); limitTimer?.cancel(); stopTimer?.cancel()
  }

  // MARK: API

  /// Load `pageURL` (if not already) and tell the page to record. `onReady`
  /// fires once recording runs; `onFail` fires once, instead, on any failure.
  /// Exactly one of them fires.
  func start(pageURL: URL?, onReady: @escaping () -> Void, onFail: @escaping (Error) -> Void) {
    guard phase == .idle else {
      onFail(SurfaceError.page("busy"))
      return
    }
    guard Self.isAllowed(pageURL), let url = pageURL else {
      onFail(SurfaceError.refusedURL)
      return
    }
    guard #available(iOS 15.0, *) else {
      onFail(SurfaceError.unavailable)
      return
    }
    guard let host = host else {
      onFail(SurfaceError.unavailable)
      return
    }
    self.onReady = onReady
    self.onFail = onFail
    audio = Data()
    gotChunks = false

    // Created on first use, and put back if something removed it from the view.
    if webView == nil { webView = makeWebView() }
    guard let wv = webView else {
      fail(SurfaceError.unavailable)
      return
    }
    if wv.superview !== host { host.addSubview(wv) }

    armStartTimer()
    if pageLoaded, loadedURL == url {
      phase = .starting
      runPage("window.x0mic.start()")
    } else {
      pageLoaded = false
      loadedURL = url
      phase = .loading
      wv.load(URLRequest(url: url, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: Self.startTimeout))
    }
  }

  /// Stop recording and hand back the audio as a temp file.
  func stop(completion: @escaping (Result<URL, Error>) -> Void) {
    guard phase == .recording else {
      completion(.failure(SurfaceError.page("not recording")))
      return
    }
    phase = .stopping
    limitTimer?.cancel()
    stopCompletion = completion
    let item = DispatchWorkItem { [weak self] in self?.fail(SurfaceError.timeout) }
    stopTimer = item
    DispatchQueue.main.asyncAfter(deadline: .now() + Self.stopTimeout, execute: item)
    runPage("window.x0mic.stop()")
  }

  /// Drop the recording and say nothing. No callback fires.
  func cancel() {
    let wasBusy = phase != .idle
    clearTimersAndCallbacks()
    if wasBusy { runPage("window.x0mic.stop()") }
    phase = .idle
    audio = Data()
    gotChunks = false
  }

  /// Release the web view completely (the keyboard disappeared). No callback fires.
  func teardown() {
    clearTimersAndCallbacks()
    phase = .idle
    audio = Data()
    gotChunks = false
    if let wv = webView {
      wv.stopLoading()
      wv.navigationDelegate = nil
      wv.uiDelegate = nil
      wv.configuration.userContentController.removeScriptMessageHandler(forName: "mic")
      wv.removeFromSuperview()
    }
    webView = nil
    pageLoaded = false
    loadedURL = nil
  }

  // MARK: web view

  private func makeWebView() -> WKWebView {
    let config = WKWebViewConfiguration()
    config.allowsInlineMediaPlayback = true
    config.mediaTypesRequiringUserActionForPlayback = []
    // The weak proxy keeps the user content controller (which retains its
    // handlers) from retaining this object.
    config.userContentController.add(TulmiMicSurfaceProxy(self), name: "mic")
    let wv = WKWebView(frame: CGRect(x: 0, y: 0, width: 1, height: 1), configuration: config)
    wv.alpha = 0.01
    wv.isOpaque = false
    wv.isUserInteractionEnabled = false
    wv.uiDelegate = self
    wv.navigationDelegate = self
    return wv
  }

  private func runPage(_ js: String) {
    webView?.evaluateJavaScript(js, completionHandler: nil)
  }

  private func armStartTimer() {
    startTimer?.cancel()
    let item = DispatchWorkItem { [weak self] in self?.fail(SurfaceError.timeout) }
    startTimer = item
    DispatchQueue.main.asyncAfter(deadline: .now() + Self.startTimeout, execute: item)
  }

  private func clearTimersAndCallbacks() {
    startTimer?.cancel(); startTimer = nil
    limitTimer?.cancel(); limitTimer = nil
    stopTimer?.cancel(); stopTimer = nil
    onReady = nil
    onFail = nil
    stopCompletion = nil
  }

  /// One failure path: stop the page, forget the audio, tell whoever is waiting.
  private func fail(_ error: Error) {
    let waitingStop = stopCompletion
    let waitingStart = onFail
    let wasBusy = phase != .idle
    clearTimersAndCallbacks()
    if wasBusy { runPage("window.x0mic.stop()") }
    phase = .idle
    audio = Data()
    gotChunks = false
    if let w = waitingStop { w(.failure(error)) } else { waitingStart?(error) }
  }

  // MARK: messages from the page

  /// `message.body` is a JSON object the page posted: {t: "...", ...}.
  fileprivate func handle(_ body: [String: Any]) {
    guard let t = body["t"] as? String else { return }
    switch t {
    case "ready":
      guard phase == .starting else { return }
      startTimer?.cancel(); startTimer = nil
      phase = .recording
      let item = DispatchWorkItem { [weak self] in self?.onLimit?() }
      limitTimer = item
      DispatchQueue.main.asyncAfter(deadline: .now() + Self.maxRecordingSec, execute: item)
      let cb = onReady
      onReady = nil
      cb?()
    case "error":
      fail(SurfaceError.page((body["name"] as? String) ?? "unknown"))
    case "chunk":
      guard phase == .stopping else { return }
      if let b64 = body["b64"] as? String, let d = Data(base64Encoded: b64) {
        audio.append(d)
        gotChunks = true
      }
    case "done":
      guard phase == .stopping else { return }
      let mime = (body["mime"] as? String) ?? ""
      NSLog("[Tailzu][micsurface] recorded %d bytes as '%@'", audio.count, mime)
      guard gotChunks, !audio.isEmpty else {
        fail(SurfaceError.noAudio)
        return
      }
      let url = FileManager.default.temporaryDirectory
        .appendingPathComponent("tulmi_micsurface.\(Self.fileExtension(forMime: mime))")
      do {
        try audio.write(to: url, options: .atomic)
      } catch {
        fail(error)
        return
      }
      let cb = stopCompletion
      clearTimersAndCallbacks()
      phase = .idle
      audio = Data()
      gotChunks = false
      cb?(.success(url))
    default:
      break
    }
  }

  private static func fileExtension(forMime mime: String) -> String {
    let m = mime.lowercased()
    if m.contains("mp4") || m.contains("aac") || m.contains("m4a") { return "m4a" }
    if m.contains("webm") { return "webm" }
    if m.contains("ogg") { return "ogg" }
    if m.contains("wav") { return "wav" }
    return "m4a"
  }
}

// MARK: - delegates

extension TulmiMicSurface: WKUIDelegate {
  /// The keyboard cannot show the permission prompt, so grant the microphone
  /// here, and only to our own allowed origin (everything else, camera
  /// included, is refused). The app's own microphone permission still applies.
  @available(iOS 15.0, *)
  func webView(_ webView: WKWebView,
               requestMediaCapturePermissionFor origin: WKSecurityOrigin,
               initiatedByFrame frame: WKFrameInfo,
               type: WKMediaCaptureType,
               decisionHandler: @escaping (WKPermissionDecision) -> Void) {
    let ours = origin.protocol.lowercased() == "https"
      && origin.host.lowercased() == Self.allowedHost
    decisionHandler(type == .microphone && ours ? .grant : .deny)
  }
}

extension TulmiMicSurface: WKNavigationDelegate {
  /// The page may not send the web view anywhere but our own host.
  func webView(_ webView: WKWebView, decidePolicyFor navigationAction: WKNavigationAction,
               decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
    decisionHandler(Self.isAllowed(navigationAction.request.url) ? .allow : .cancel)
  }

  func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
    pageLoaded = true
    guard phase == .loading else { return }
    phase = .starting
    runPage("window.x0mic.start()")
  }

  func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
    fail(error)
  }

  func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!,
               withError error: Error) {
    fail(error)
  }

  func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
    pageLoaded = false
    fail(SurfaceError.page("processTerminated"))
  }
}

/// Holds the real handler weakly: WKUserContentController retains what it is
/// given, and the web view is owned by the handler, which would be a cycle.
/// Also the one place that checks a message really came from our own origin.
private final class TulmiMicSurfaceProxy: NSObject, WKScriptMessageHandler {
  private weak var target: TulmiMicSurface?
  init(_ target: TulmiMicSurface) { self.target = target }
  func userContentController(_ userContentController: WKUserContentController,
                             didReceive message: WKScriptMessage) {
    let origin = message.frameInfo.securityOrigin
    guard origin.protocol.lowercased() == "https",
          origin.host.lowercased() == TulmiMicSurface.allowedHost,
          let body = message.body as? [String: Any]
    else { return }
    target?.handle(body)
  }
}
