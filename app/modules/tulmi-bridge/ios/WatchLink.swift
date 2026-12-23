import Foundation
#if canImport(WatchConnectivity)
import WatchConnectivity
#endif

/// THE APPLE WATCH'S SIGN-IN, HANDED OVER (the watch app is TAILZU-I-WATCH, built in as targets/watch).
///
/// The app's JavaScript (src/watch/watchLink.ts) makes the watch a key of its own on the server and hands it here; this sets it
/// as the application context `{ "x0.watch": "<json>" }`, which watchOS delivers to the watch app even while it is closed
/// (the latest value only). `""` is signed out: the watch forgets its key and its session.
///
/// The watch says one thing back, with transferUserInfo: `{ "x0.watch.keyGone": "<key>" }`, the server no longer knows the
/// key it was given. That key is kept in UserDefaults until JavaScript reads it (state().keyGone) and makes a new one.
final class WatchLink: NSObject {
  static let shared = WatchLink()
  private static let goneKey = "x0.watch.keyGone"

  #if canImport(WatchConnectivity)
  private var pending: String?

  func start() {
    guard WCSession.isSupported() else { return }
    let s = WCSession.default
    if s.delegate == nil { s.delegate = self }
    if s.activationState != .activated { s.activate() }
  }

  /// The JSON for the watch, or "" for signed out. Sent once the session is active.
  func set(_ json: String) {
    guard WCSession.isSupported() else { return }
    pending = json
    start()
    flush()
  }

  /// What JavaScript needs to decide: is there a watch with X0 on it, and did it say its key is gone.
  func state() -> [String: Any] {
    guard WCSession.isSupported() else { return ["supported": false, "paired": false, "installed": false, "keyGone": ""] }
    start()
    let s = WCSession.default
    let active = s.activationState == .activated
    return [
      "supported": true,
      "paired": active && s.isPaired,
      "installed": active && s.isWatchAppInstalled,
      "keyGone": UserDefaults.standard.string(forKey: Self.goneKey) ?? "",
    ]
  }

  func clearKeyGone() {
    UserDefaults.standard.removeObject(forKey: Self.goneKey)
  }

  private func flush() {
    let s = WCSession.default
    guard let json = pending, s.activationState == .activated, s.isPaired, s.isWatchAppInstalled else { return }
    do {
      try s.updateApplicationContext(["x0.watch": json])
      pending = nil
    } catch {
      // Kept for the next activation or the next set.
    }
  }
  #else
  func start() {}
  func set(_ json: String) {}
  func state() -> [String: Any] { ["supported": false, "paired": false, "installed": false, "keyGone": ""] }
  func clearKeyGone() {}
  #endif
}

#if canImport(WatchConnectivity)
extension WatchLink: WCSessionDelegate {
  func session(_ session: WCSession, activationDidCompleteWith state: WCSessionActivationState, error: Error?) {
    if state == .activated { flush() }
  }

  func sessionDidBecomeInactive(_ session: WCSession) {}

  func sessionDidDeactivate(_ session: WCSession) {
    // The person switched watches: start again for the new one.
    session.activate()
  }

  func sessionWatchStateDidChange(_ session: WCSession) {
    flush()
  }

  func session(_ session: WCSession, didReceiveUserInfo userInfo: [String: Any] = [:]) {
    if let key = userInfo[Self.goneKey] as? String, !key.isEmpty {
      UserDefaults.standard.set(key, forKey: Self.goneKey)
    }
  }
}
#endif
