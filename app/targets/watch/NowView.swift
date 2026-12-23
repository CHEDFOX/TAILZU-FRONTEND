import SwiftUI
import WatchKit

/// The background refresh's name (X0WatchApp's .backgroundTask and scheduleRefresh).
let x0RefreshTask = "x0.glance"

@MainActor
final class NowModel: ObservableObject {
  @Published private(set) var glance: Glance?
  @Published private(set) var problem: String?
  @Published private(set) var loading = false
  /// The question being answered now, so its buttons wait.
  @Published private(set) var sending: String?
  /// Answered here: the question's id and the choice's label, until the next glance no longer has it.
  @Published private(set) var answered: [String: String] = [:]

  func load() async {
    loading = true
    defer { loading = false }
    do {
      let g = try await API.glance()
      glance = g
      problem = nil
      let open = Set(g.needs?.items?.map(\.id) ?? [])
      answered = answered.filter { open.contains($0.key) }
      Face.write(g)
    } catch {
      problem = (error as? WatchError)?.words ?? "Couldn't do that just now"
    }
  }

  func answer(_ item: Glance.NeedItem, _ choice: Glance.Choice) async {
    sending = item.id
    defer { sending = nil }
    do {
      try await API.answer(item: item.id, action: choice.id)
      answered[item.id] = choice.label
      WKInterfaceDevice.current().play(.success)
    } catch {
      WKInterfaceDevice.current().play(.failure)
      problem = (error as? WatchError)?.words ?? "Couldn't do that just now"
    }
    await load()
  }

  static func scheduleRefresh() {
    WKApplication.shared().scheduleBackgroundRefresh(
      withPreferredDate: Date().addingTimeInterval(30 * 60),
      userInfo: x0RefreshTask as NSString
    ) { _ in }
  }

  nonisolated static func refreshInBackground() async {
    if let g = try? await API.glance() { Face.write(g) }
    await scheduleRefresh()
  }
}

/// NOW, with as few words as it can: who needs you (their face, a dot, the question and its answers: the one place words
/// are needed), the job under way (its bot's face and the striped stage bar), what finished (a face with a check), and every
/// bot as its face with its mark (needs you: an ink dot; working: its colour with a halo). VoiceOver reads each face's name
/// and what it is doing.
struct NowView: View {
  @EnvironmentObject private var model: NowModel
  @Environment(\.scenePhase) private var phase

  var body: some View {
    ScrollView {
      VStack(alignment: .leading, spacing: 10) {
        content
      }
      .frame(maxWidth: .infinity, alignment: .leading)
      .padding(.top, 4)
    }
    .task { await model.load() }
    .onChange(of: phase) { _, p in
      if p == .active { Task { await model.load() } }
    }
    .onReceive(NotificationCenter.default.publisher(for: .x0LinkChanged)) { _ in
      Task { await model.load() }
    }
  }

  @ViewBuilder private var content: some View {
    if let g = model.glance {
      ForEach(g.needs?.items ?? []) { item in
        NeedCard(item: item, glance: g)
      }
      if let job = g.job, let s = job.stage, let n = job.of {
        let b = g.bot(job.bot)
        let tint = BotInk.tint(job.bot ?? "", hex: b?.color)
        HStack(spacing: 8) {
          BotFace(face: b?.face ?? job.bot, faceUrl: b?.faceUrl, name: b?.name ?? "", color: tint, size: 26)
          StageBar(stage: s, of: n, color: tint)
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("\(b?.name ?? "A bot"): \(job.task ?? ""), step \(s) of \(n)")
      }
      if let done = g.lastDone, done.result != nil {
        let b = g.bot(done.bot)
        Mark(face: done.face ?? b?.face, faceUrl: b?.faceUrl, name: done.botName ?? b?.name ?? "", color: BotInk.tint(done.bot ?? "", hex: b?.color),
             mark: done.failed == true ? .failed : .done)
          .accessibilityLabel("\(done.botName ?? "A bot") finished: \(done.result ?? "")")
      }
      let bots = (g.bots ?? []).filter { $0.state != "idle" || (g.bots?.count ?? 0) <= 6 }
      if !bots.isEmpty {
        LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 6), count: 4), spacing: 8) {
          ForEach(bots) { bot in
            let tint = BotInk.tint(bot.slug, hex: bot.color)
            Mark(face: bot.face, faceUrl: bot.faceUrl, name: bot.name, color: tint,
                 mark: bot.state == "needs" ? .needs : (bot.working == true || bot.state == "working") ? .working : .none)
              .accessibilityLabel("\(bot.name): \(bot.line ?? "")")
          }
        }
      }
    } else if model.loading {
      ProgressView().tint(X0.ink).frame(maxWidth: .infinity)
    } else if model.problem != nil {
      // Nothing could be read: a quiet mark, not a sentence. Coming back to the page tries again.
      Image(systemName: "wifi.slash").x0Font(16).foregroundStyle(X0.dim).frame(maxWidth: .infinity)
        .accessibilityLabel(model.problem ?? "")
    }
  }
}

/// A bot's face with its mark at the corner.
private struct Mark: View {
  enum Kind { case none, needs, working, done, failed }
  let face: String?
  let faceUrl: String?
  let name: String
  let color: Color
  let mark: Kind

  var body: some View {
    BotFace(face: face, faceUrl: faceUrl, name: name, color: color, size: 30)
      .opacity(mark == .none ? 0.75 : 1)
      .overlay(alignment: .topTrailing) {
        switch mark {
        case .needs: Circle().fill(X0.ink).frame(width: 8, height: 8)
        case .working: WorkingDot(color: color, size: 6).padding(2)
        case .done: CheckCircle(size: 13)
        case .failed:
          Image(systemName: "exclamationmark").font(.system(size: 7, weight: .bold)).foregroundStyle(X0.ground)
            .frame(width: 13, height: 13).background { Circle().fill(X0.meta) }
        case .none: EmptyView()
        }
      }
      .frame(maxWidth: .infinity)
      .accessibilityElement(children: .ignore)
  }
}

/// A question: the bot's face with its dot, the question, its answers as the widget's pills.
private struct NeedCard: View {
  @EnvironmentObject private var model: NowModel
  let item: Glance.NeedItem
  let glance: Glance

  var body: some View {
    let b = glance.bot(item.bot)
    Card {
      HStack(alignment: .top, spacing: 8) {
        BotFace(face: item.face ?? b?.face, faceUrl: b?.faceUrl, name: item.botName ?? b?.name ?? "X0",
                color: BotInk.tint(item.bot ?? "", hex: b?.color), size: 26)
          .overlay(alignment: .topTrailing) { Circle().fill(X0.ink).frame(width: 7, height: 7) }
          .accessibilityLabel("\(item.botName ?? b?.name ?? "A bot") needs you")
        // A private question (a connected app's yes, by default) keeps its words, and its answer, for the iPhone.
        if item.isPrivate == true {
          Image(systemName: "iphone").x0Font(18).foregroundStyle(X0.meta)
            .accessibilityLabel(glance.word("finish", "Open X0 to finish"))
        } else {
          Text(item.question ?? "").x0Font(15, .semibold).tracking(-0.25).foregroundStyle(X0.ink)
        }
      }
      if item.isPrivate != true {
        if let label = model.answered[item.id] {
          HStack(spacing: 6) {
            CheckCircle(size: 16)
            Text(label).x0Font(13, .semibold).foregroundStyle(X0.meta)
          }
        } else if item.answerable == true, let choices = item.choices, !choices.isEmpty {
          let primary = choices.firstIndex { $0.primary == true } ?? 0
          ForEach(Array(choices.enumerated()), id: \.element.id) { i, c in
            Button(c.label) { Task { await model.answer(item, c) } }
              .buttonStyle(X0PillStyle(primary: i == primary))
              .disabled(model.sending != nil)
          }
        } else {
          Image(systemName: "iphone").x0Font(16).foregroundStyle(X0.meta)
            .accessibilityLabel(glance.word("finish", "Open X0 to finish"))
        }
      }
    }
  }
}
