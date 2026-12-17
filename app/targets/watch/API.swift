import Foundation

/// Every server call the watch makes. All of them already exist for the phone; the watch adds no route.
///
///   GET  /v1/shell/glance?v=2&tz=      what needs you, what the bots are doing (docs/widget-glance-v2.md §2)
///   POST /v1/widgets/act               an answer to one of those questions, with the session (§2 "Answers")
///   POST /v1/transcribe-clean          Talk: the recording, written out by X0's own transcription (Hindi and Hinglish first)
///   POST /v1/ask { message, … }        Talk: what was said, to the front door, which answers or hands it to the bot
///                                      whose work it is (docs/front-door.md)
///   POST /v1/speak { text, format }    Talk, hands free: the answer read aloud in the person's own X0 voice (mp3)
enum API {
  static func glance() async throws -> Glance {
    let tz = TimeZone.current.secondsFromGMT() / 60
    let data = try await Session.shared.call("GET", "/v1/shell/glance", query: [
      URLQueryItem(name: "v", value: "2"),
      URLQueryItem(name: "tz", value: String(tz)),
      URLQueryItem(name: "platform", value: "ios"),
    ])
    return try JSONDecoder().decode(Glance.self, from: data)
  }

  /// `action` is the choice's id: a0 / a1 / a2, or yes / no. The key makes a double tap one answer.
  static func answer(item: String, action: String) async throws {
    _ = try await Session.shared.call("POST", "/v1/widgets/act", body: [
      "item": item, "action": action, "key": "watch-\(UUID().uuidString)",
    ])
  }

  /// What was said, as X0 writes it out.
  static func transcribe(_ file: URL) async throws -> String {
    let audio = try Data(contentsOf: file)
    let boundary = "x0-\(UUID().uuidString)"
    var body = Data()
    body.append("--\(boundary)\r\nContent-Disposition: form-data; name=\"audio\"; filename=\"talk.m4a\"\r\nContent-Type: audio/mp4\r\n\r\n".data(using: .utf8)!)
    body.append(audio)
    body.append("\r\n--\(boundary)--\r\n".data(using: .utf8)!)
    let data = try await Session.shared.call("POST", "/v1/transcribe-clean", raw: body, contentType: "multipart/form-data; boundary=\(boundary)")
    return try JSONDecoder().decode(TranscribeOut.self, from: data).cleanedText.trimmingCharacters(in: .whitespacesAndNewlines)
  }

  /// The answer read aloud, in the voice the person chose for X0 (their personality's), at their speed: mp3 bytes.
  static func speak(_ text: String) async throws -> Data {
    try await Session.shared.call("POST", "/v1/speak", body: ["text": String(text.prefix(1200)), "format": "mp3"])
  }

  static func ask(_ message: String) async throws -> String {
    let data = try await Session.shared.call("POST", "/v1/ask", body: [
      "message": message, "device": "phone", "mode": "voice", "visuals": "off",
    ])
    let out = try JSONDecoder().decode(AskOut.self, from: data)
    let text = out.result?.text?.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
    if !text.isEmpty { return text }
    if out.result?.job != nil { return "Started. Follow it on Now." }
    return out.result?.notes?.first ?? "Open X0 on your iPhone to see this one."
  }
}

// MARK: Shapes (every field optional where the server may leave it out, so a new field or a missing one never breaks a read)

struct Glance: Decodable {
  var lead: String?
  var greeting: Greeting?
  var summary: String?
  var bots: [GlanceBot]?
  var needs: Needs?
  var job: Job?
  var lastDone: LastDone?
  var counts: Counts?
  var lock: Lock?
  var refreshAfterSec: Double?
  /// The server's words for the widget (en or Hinglish): needsYou, ask, ready, step, …
  var words: [String: String]?

  enum CodingKeys: String, CodingKey {
    case lead = "case", greeting, summary, bots, needs, job, lastDone, counts, lock, refreshAfterSec, words
  }

  func word(_ key: String, _ fallback: String) -> String {
    if let w = words?[key], !w.isEmpty { return w }
    return fallback
  }

  func bot(_ slug: String?) -> GlanceBot? {
    guard let slug else { return nil }
    return bots?.first { $0.slug == slug }
  }

  struct Greeting: Decodable { var hello: String?; var line: String? }
  struct GlanceBot: Decodable, Identifiable {
    var slug: String
    var name: String
    var color: String?
    /// A head the app ships (code, keybot, plan, travel, tailzu), or nil.
    var face: String?
    var faceUrl: String?
    /// needs | working | done | failed | idle
    var state: String?
    var working: Bool?
    var line: String?
    var id: String { slug }
  }
  struct Needs: Decodable { var count: Int?; var items: [NeedItem]? }
  struct NeedItem: Decodable, Identifiable {
    var id: String
    var kind: String?
    var bot: String?
    var botName: String?
    var face: String?
    var question: String?
    var choices: [Choice]?
    var answerable: Bool?
    var isPrivate: Bool?

    enum CodingKeys: String, CodingKey {
      case id, kind, bot, botName, face, question, choices, answerable, isPrivate = "private"
    }
  }
  struct Choice: Decodable, Identifiable { var id: String; var label: String; var primary: Bool? }
  struct Job: Decodable { var bot: String?; var task: String?; var stage: Int?; var of: Int?; var stageName: String? }
  struct LastDone: Decodable { var bot: String?; var botName: String?; var face: String?; var result: String?; var failed: Bool? }
  struct Counts: Decodable { var working: Int?; var needs: Int? }
  struct Lock: Decodable { var inline: String?; var title: String?; var line: String? }
}

private struct AskOut: Decodable {
  struct Result: Decodable { var text: String?; var notes: [String]?; var job: Job? }
  struct Job: Decodable { var id: String? }
  var result: Result?
}

private struct TranscribeOut: Decodable { var cleanedText: String }

