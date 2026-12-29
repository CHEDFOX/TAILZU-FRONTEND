import Foundation

/// The plain rules of dictation with no internet (OfflineSpeech): which language
/// to listen for, and how what was heard goes in. Foundation only, so
/// tools/offline-words/test.sh can run it. Android's are OfflineSteps.kt, held to
/// the same answers by the same cases.
enum OfflineWords {
  /// Languages of India: said there, whatever the phone's own country.
  private static let india: Set<String> = [
    "hi", "bn", "te", "mr", "ta", "gu", "kn", "ml", "pa", "or", "as", "ur", "ne", "sa", "sd", "ks",
    "kok", "mai", "mni", "brx", "doi", "sat",
  ]

  /// The one picked for dictation; on "auto", the one whose keys are up when
  /// they are an Indian language's, else the phone's own. With a country, as a
  /// recognizer needs one.
  static func language(picked: String, layout: String, phone: String) -> String {
    func clean(_ s: String) -> String {
      s.trimmingCharacters(in: .whitespacesAndNewlines).replacingOccurrences(of: "_", with: "-")
    }
    func first(_ s: String) -> String { String(s.prefix { $0 != "-" }).lowercased() }
    let mine = clean(phone).isEmpty ? "en-US" : clean(phone)
    let keys = india.contains(first(clean(layout))) ? clean(layout) : ""
    let wanted = clean(picked).lowercased() == "auto" ? "" : clean(picked)
    let tag = !wanted.isEmpty ? wanted : !keys.isEmpty ? keys : mine
    if tag.contains("-") { return tag }
    let country = mine.split(separator: "-").dropFirst()
      .first { $0.count == 2 && $0.allSatisfy { $0.isUppercase } }.map(String.init)
    let lang = tag.lowercased()
    if lang == first(mine), let c = country { return "\(lang)-\(c)" }
    if india.contains(lang) { return "\(lang)-IN" }
    if lang == "en" { return country == "IN" ? "en-IN" : "en-US" }
    return lang
  }

  /// What was said, ready to go in after `before`: a capital where a sentence
  /// begins, and the stop its language ends one with. A recognizer that writes
  /// its own is left as it is. The keyboard puts the space.
  static func sentence(after before: String, _ said: String, language: String) -> String {
    let t = said.trimmingCharacters(in: .whitespacesAndNewlines)
    guard let last = t.last else { return "" }
    let ahead = before.reversed().first { $0 != " " }
    let opens = ahead.map { ".?!।…\n".contains($0) } ?? true
    let text = opens ? t.prefix(1).uppercased() + t.dropFirst() : t
    let stop = ".?!।…,;:".contains(last) ? "" : language.lowercased().hasPrefix("hi") ? "।" : "."
    return text + stop
  }

  /// One recording's words, out of a recognizer that may start over at each
  /// pause: newer systems hand each stretch over on its own, and only the last
  /// one with the end; older ones hand over the whole of it every time.
  struct Reading {
    private var done: [String] = []

    /// A stretch the recognizer has finished with.
    mutating func take(_ text: String) {
      let t = text.trimmingCharacters(in: .whitespacesAndNewlines)
      guard !t.isEmpty, t != done.last else { return }
      if !done.isEmpty, t.hasPrefix(done.joined(separator: " ")) { done = [t] } else { done.append(t) }
    }

    var stretches: [String] { done }
  }

  /// The stretches as sentences, going in after `before`.
  static func written(_ stretches: [String], after before: String, language: String) -> String {
    var out = ""
    for s in stretches {
      let next = sentence(after: out.isEmpty ? before : out, s, language: language)
      if !next.isEmpty { out += (out.isEmpty ? "" : " ") + next }
    }
    return out
  }
}
