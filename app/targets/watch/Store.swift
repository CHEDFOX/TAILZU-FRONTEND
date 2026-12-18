import Foundation
import Security

/// What the watch keeps between launches. The link (the phone's hand-off, holding the key) and the session are secrets, so
/// they live in the watch's own Keychain, readable only by this app and never in a backup to another device.
enum Store {
  private static let service = "com.tulmi.app.watchkitapp"

  static var link: PhoneLinkInfo? {
    get { read("x0.watch.link") }
    set { write("x0.watch.link", newValue) }
  }

  static var tokens: Tokens? {
    get { read("x0.watch.session") }
    set { write("x0.watch.session", newValue) }
  }

  private static func read<T: Decodable>(_ account: String) -> T? {
    let q: [String: Any] = [
      kSecClass as String: kSecClassGenericPassword,
      kSecAttrService as String: service,
      kSecAttrAccount as String: account,
      kSecReturnData as String: true,
      kSecMatchLimit as String: kSecMatchLimitOne,
    ]
    var out: AnyObject?
    guard SecItemCopyMatching(q as CFDictionary, &out) == errSecSuccess, let data = out as? Data else { return nil }
    return try? JSONDecoder().decode(T.self, from: data)
  }

  private static func write<T: Encodable>(_ account: String, _ value: T?) {
    let base: [String: Any] = [
      kSecClass as String: kSecClassGenericPassword,
      kSecAttrService as String: service,
      kSecAttrAccount as String: account,
    ]
    SecItemDelete(base as CFDictionary)
    guard let value, let data = try? JSONEncoder().encode(value) else { return }
    var add = base
    add[kSecValueData as String] = data
    // Readable while the watch has been unlocked once since it started, so a complication refresh on the wrist can sign in.
    add[kSecAttrAccessible as String] = kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly
    SecItemAdd(add as CFDictionary, nil)
  }
}
