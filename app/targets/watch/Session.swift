import Foundation

/// What the iPhone app hands the watch (PhoneLink.swift): where the server and Supabase are, and the watch's key.
///
/// The key is the server's "desktop key" (POST /v1/auth/desktop/key, made by the phone while it is signed in). It signs
/// nothing in by itself: the watch trades it at POST /v1/auth/desktop/resume for a one-time sign-in, which Supabase's
/// /auth/v1/verify turns into a session of the watch's OWN. So the phone and the watch never share a refresh token, and
/// Supabase ending one of them never signs the other out.
struct PhoneLinkInfo: Codable, Equatable {
  var api: String
  var supabaseUrl: String
  var anonKey: String
  var key: String
  /// The app's language ("hinglish", "en", …), sent to the server as x-app-language. Optional.
  var lang: String?
}

/// The watch's own Supabase session.
struct Tokens: Codable {
  var access: String
  var refresh: String
  /// Seconds since 1970.
  var expiresAt: Double
}

enum WatchError: Error, Equatable {
  /// No link from the phone yet, or the key was removed (signed out on the phone, account gone).
  case notLinked
  /// The server answered with an error; `message` is its own words when it gave some.
  case server(status: Int, code: String?, message: String?)
  case network

  /// Words for the person, short enough for the wrist.
  var words: String {
    switch self {
    case .notLinked: return "Open X0 on your iPhone"
    case .network: return "No connection"
    case let .server(status, code, message):
      if code == "front_door_off" { return "Ask isn't on yet" }
      if status == 429 { return message ?? "Too many at once. Try again soon" }
      return message ?? "Couldn't do that just now"
    }
  }
}

/// Signs in with the phone's key and makes every call to the server as the person.
actor Session {
  static let shared = Session()

  private var link: PhoneLinkInfo? = Store.link
  private var tokens: Tokens? = Store.tokens
  private var renewing: Task<Tokens, Error>?

  var isLinked: Bool { link != nil }

  /// The phone's hand-off arrived (or, with nil, the person signed out on the phone).
  func setLink(_ next: PhoneLinkInfo?) {
    if next?.key != link?.key {
      // Another key is another sign-in: the old session goes with the old key.
      tokens = nil
      Store.tokens = nil
      renewing?.cancel()
      renewing = nil
    }
    link = next
    Store.link = next
  }

  // MARK: Calls

  /// A JSON call to the server, as the person. Renews the session once when the server says it is no longer good.
  func call(_ method: String, _ path: String, query: [URLQueryItem] = [], body: [String: Any]? = nil) async throws -> Data {
    let raw = try body.map { try JSONSerialization.data(withJSONObject: $0) }
    return try await call(method, path, query: query, raw: raw, contentType: raw == nil ? nil : "application/json")
  }

  /// The same, with a body already made (a recording, as multipart).
  func call(_ method: String, _ path: String, query: [URLQueryItem] = [], raw: Data?, contentType: String?) async throws -> Data {
    guard let link else { throw WatchError.notLinked }
    var access = try await token(force: false)
    for attempt in 0..<2 {
      guard var url = URLComponents(string: link.api.trimmingSuffix("/") + path) else { throw WatchError.notLinked }
      if !query.isEmpty { url.queryItems = query }
      var req = URLRequest(url: url.url!)
      req.httpMethod = method
      req.timeoutInterval = 60
      req.setValue("Bearer \(access)", forHTTPHeaderField: "Authorization")
      if let lang = link.lang, !lang.isEmpty { req.setValue(lang, forHTTPHeaderField: "x-app-language") }
      if let raw {
        if let contentType { req.setValue(contentType, forHTTPHeaderField: "Content-Type") }
        req.httpBody = raw
      }
      let (data, status) = try await send(req)
      if status == 401 && attempt == 0 {
        access = try await token(force: true)
        continue
      }
      guard (200..<300).contains(status) else { throw serverError(status, data) }
      return data
    }
    throw WatchError.server(status: 401, code: nil, message: nil)
  }

  // MARK: The session

  private func token(force: Bool) async throws -> String {
    if !force, let t = tokens, t.expiresAt - 60 > Date().timeIntervalSince1970 { return t.access }
    if let renewing { return try await renewing.value.access }
    let job = Task { try await self.renew() }
    renewing = job
    defer { renewing = nil }
    let t = try await job.value
    tokens = t
    Store.tokens = t
    return t.access
  }

  /// The refresh token first; when Supabase refuses it for good, the key is traded for a fresh sign-in.
  private func renew() async throws -> Tokens {
    guard let link else { throw WatchError.notLinked }
    if let refresh = tokens?.refresh {
      var req = URLRequest(url: URL(string: link.supabaseUrl.trimmingSuffix("/") + "/auth/v1/token?grant_type=refresh_token")!)
      req.httpMethod = "POST"
      req.setValue(link.anonKey, forHTTPHeaderField: "apikey")
      req.setValue("application/json", forHTTPHeaderField: "Content-Type")
      req.httpBody = try JSONSerialization.data(withJSONObject: ["refresh_token": refresh])
      let (data, status) = try await send(req)
      if (200..<300).contains(status), let t = Self.tokens(from: data) { return t }
      // 5xx: try again later with the same refresh token. 4xx: that token is spent; the key makes a new session below.
      if status >= 500 { throw serverError(status, data) }
    }
    return try await trade(link)
  }

  private func trade(_ link: PhoneLinkInfo) async throws -> Tokens {
    var req = URLRequest(url: URL(string: link.api.trimmingSuffix("/") + "/v1/auth/desktop/resume")!)
    req.httpMethod = "POST"
    req.setValue("application/json", forHTTPHeaderField: "Content-Type")
    req.httpBody = try JSONSerialization.data(withJSONObject: ["key": link.key])
    let (data, status) = try await send(req)
    if status == 401 {
      // The key is no more: the person signed out on the phone, or the account was suspended or deleted. Forget it, and
      // tell the phone so it makes a new one the next time it is open and signed in.
      let gone = link.key
      self.link = nil
      Store.link = nil
      tokens = nil
      Store.tokens = nil
      PhoneLink.shared.keyGone(gone)
      throw WatchError.notLinked
    }
    guard (200..<300).contains(status),
          let json = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
          let hash = json["tokenHash"] as? String else { throw serverError(status, data) }
    let type = (json["type"] as? String) ?? "magiclink"

    var verify = URLRequest(url: URL(string: link.supabaseUrl.trimmingSuffix("/") + "/auth/v1/verify")!)
    verify.httpMethod = "POST"
    verify.setValue(link.anonKey, forHTTPHeaderField: "apikey")
    verify.setValue("application/json", forHTTPHeaderField: "Content-Type")
    verify.httpBody = try JSONSerialization.data(withJSONObject: ["token_hash": hash, "type": type])
    let (vdata, vstatus) = try await send(verify)
    guard (200..<300).contains(vstatus), let t = Self.tokens(from: vdata) else { throw serverError(vstatus, vdata) }
    return t
  }

  private static func tokens(from data: Data) -> Tokens? {
    guard let json = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
          let access = json["access_token"] as? String,
          let refresh = json["refresh_token"] as? String else { return nil }
    let now = Date().timeIntervalSince1970
    let expiresAt = (json["expires_at"] as? Double) ?? now + ((json["expires_in"] as? Double) ?? 3600)
    return Tokens(access: access, refresh: refresh, expiresAt: expiresAt)
  }

  // MARK: Plumbing

  private func send(_ req: URLRequest) async throws -> (Data, Int) {
    do {
      let (data, res) = try await URLSession.shared.data(for: req)
      return (data, (res as? HTTPURLResponse)?.statusCode ?? 0)
    } catch {
      throw WatchError.network
    }
  }

  private func serverError(_ status: Int, _ data: Data) -> WatchError {
    let json = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any]
    return .server(status: status, code: json?["code"] as? String, message: json?["message"] as? String)
  }
}

extension String {
  func trimmingSuffix(_ s: String) -> String { hasSuffix(s) ? String(dropLast(s.count)) : self }
}
