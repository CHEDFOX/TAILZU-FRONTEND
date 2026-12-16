import Foundation

/// Every server call the watch makes. All of them already exist for the phone; the watch adds no route.
///
///   GET  /v1/shell/glance?v=2&tz=      what needs you, what the bots are doing (docs/widget-glance-v2.md §2)
///   POST /v1/widgets/act               an answer to one of those questions, with the session (§2 "Answers")
///   POST /v1/ask { message, … }        Ask: the front door, any bot (docs/front-door.md)
///   POST /v1/refine { text }           Write: the words, in the person's own voice
///   GET  /v1/bots                      which bots keep health days (skills.health)
///   GET  /v1/bots/:slug/health/moves   that bot's Moves: counts only, nothing finer than a day (docs/perms.md §4.5)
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

  static func write(_ text: String) async throws -> String {
    let data = try await Session.shared.call("POST", "/v1/refine", body: ["text": text])
    return try JSONDecoder().decode(RefineOut.self, from: data).refinedText
  }

  /// Every bot that keeps health days, with its Moves (nil when it has none yet).
  static func moves() async throws -> [MovesRow] {
    let list = try JSONDecoder().decode(BotList.self, from: try await Session.shared.call("GET", "/v1/bots"))
    var out: [MovesRow] = []
    for bot in list.bots where bot.skills?.health == true {
      let slug = bot.slug.addingPercentEncoding(withAllowedCharacters: .urlPathAllowed) ?? bot.slug
      let data = try await Session.shared.call("GET", "/v1/bots/\(slug)/health/moves")
      out.append(MovesRow(slug: bot.slug, name: bot.name, colour: bot.colour, moves: try JSONDecoder().decode(MovesOut.self, from: data).moves))
    }
    return out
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

struct MovesRow: Identifiable {
  var slug: String
  var name: String
  var colour: String?
  var moves: Moves?
  var id: String { slug }
}

struct Moves: Decodable {
  var workouts: Int
  var lastDay: String?
  var lastMinutes: Int
  var steps: Int
  var stepDays: Int
  var asOf: Double
  /// Minutes. The average need not be whole.
  var sleepLast: Double?
  var sleepAvg: Double?
}

private struct AskOut: Decodable {
  struct Result: Decodable { var text: String?; var notes: [String]?; var job: Job? }
  struct Job: Decodable { var id: String? }
  var result: Result?
}

private struct RefineOut: Decodable { var refinedText: String }

private struct BotList: Decodable {
  /// `colour` is the bot's palette name (moss, clay, ochre, sea, pine, plum, sand, stone).
  struct Bot: Decodable { var slug: String; var name: String; var colour: String?; var skills: Skills? }
  struct Skills: Decodable { var health: Bool? }
  var bots: [Bot]
}

private struct MovesOut: Decodable { var moves: Moves? }
