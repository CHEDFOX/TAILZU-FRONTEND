import Foundation
import WidgetKit

/// What the complication shows, written by the app after each glance (complication/X0Complication.swift reads it). The
/// complication never calls the server: the session is in this app's Keychain, not the extension's.
///
/// Only the glance's `lock` words go on the watch face, because a face is seen by anyone nearby: the server words them to be
/// safe on a locked screen (a private question's words never appear in them).
struct FaceInfo: Codable {
  /// Questions waiting for the person.
  var needs: Int
  /// Bots working now.
  var working: Int
  var title: String
  var line: String
  /// When it was written, seconds since 1970.
  var at: Double
}

enum Face {
  static let group = "group.com.tulmi.app"
  static let key = "x0.watch.face"

  static func write(_ g: Glance) {
    let info = FaceInfo(
      needs: g.needs?.count ?? g.counts?.needs ?? 0,
      working: g.counts?.working ?? 0,
      title: g.lock?.title ?? "X0",
      line: g.lock?.line ?? "",
      at: Date().timeIntervalSince1970
    )
    guard let data = try? JSONEncoder().encode(info) else { return }
    UserDefaults(suiteName: group)?.set(data, forKey: key)
    WidgetCenter.shared.reloadAllTimelines()
  }

  /// Signed out: nothing of the account stays on the face.
  static func clear() {
    UserDefaults(suiteName: group)?.removeObject(forKey: key)
    WidgetCenter.shared.reloadAllTimelines()
  }
}
