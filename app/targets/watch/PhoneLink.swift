import Foundation
import WatchConnectivity

/// The iPhone app's side of the link is TAILZU-FRONTEND app/src/watch/watchLink.ts and the bridge's WatchLink.swift.
///
/// The phone sets its application context to `{ "x0.watch": "<json of PhoneLinkInfo>" }` while signed in, and to
/// `{ "x0.watch": "" }` once it signs out. The context is the latest value only, and it is delivered even when the watch app
/// was not running, so the watch simply reads it on every start and whenever it changes.
///
/// The watch says one thing back: `{ "x0.watch.keyGone": "<key>" }` (transferUserInfo, queued until the phone is reachable)
/// when the server no longer knows its key, so the phone makes a new one.
final class PhoneLink: NSObject, WCSessionDelegate, ObservableObject {
  static let shared = PhoneLink()

  /// The phone has handed over a key (or one is kept from before).
  @Published private(set) var linked: Bool = Store.link != nil

  func start() {
    guard WCSession.isSupported() else { return }
    let s = WCSession.default
    s.delegate = self
    s.activate()
  }

  func keyGone(_ key: String) {
    DispatchQueue.main.async { self.linked = false }
    guard WCSession.isSupported(), WCSession.default.activationState == .activated else { return }
    WCSession.default.transferUserInfo(["x0.watch.keyGone": key])
  }

  // MARK: WCSessionDelegate

  func session(_ session: WCSession, activationDidCompleteWith state: WCSessionActivationState, error: Error?) {
    if state == .activated { apply(session.receivedApplicationContext) }
  }

  func session(_ session: WCSession, didReceiveApplicationContext context: [String: Any]) {
    apply(context)
  }

  private func apply(_ context: [String: Any]) {
    guard let raw = context["x0.watch"] as? String else { return }
    let info = raw.isEmpty ? nil : raw.data(using: .utf8).flatMap { try? JSONDecoder().decode(PhoneLinkInfo.self, from: $0) }
    // A context we can't read changes nothing: an older phone app must not sign the watch out.
    if !raw.isEmpty && info == nil { return }
    Task {
      await Session.shared.setLink(info)
      await MainActor.run {
        self.linked = info != nil
        if info == nil { Face.clear() }
        NotificationCenter.default.post(name: .x0LinkChanged, object: nil)
      }
    }
  }
}

extension Notification.Name {
  static let x0LinkChanged = Notification.Name("x0.watch.linkChanged")
}
