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

struct NowView: View {
  @EnvironmentObject private var model: NowModel
  @Environment(\.scenePhase) private var phase

  var body: some View {
    NavigationStack {
      ScrollView {
        VStack(alignment: .leading, spacing: 10) {
          content
        }
        .frame(maxWidth: .infinity, alignment: .leading)
      }
      .navigationTitle("Now")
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
    if let problem = model.problem {
      Text(problem).font(.system(size: 13, weight: .medium)).foregroundStyle(X0.meta)
    }
    if let g = model.glance {
      // The greeting and the day's line, as the widget's quiet state sets them.
      VStack(alignment: .leading, spacing: 2) {
        if let hello = g.greeting?.hello {
          Text(hello).font(.system(size: 13)).foregroundStyle(X0.meta).lineLimit(1)
        }
        if let line = g.summary ?? g.greeting?.line {
          Text(line).font(.system(size: 16, weight: .bold)).tracking(-0.35).foregroundStyle(X0.ink)
        }
      }
      ForEach(g.needs?.items ?? []) { item in
        NeedCard(item: item, glance: g)
      }
      if let job = g.job, let task = job.task {
        let b = g.bot(job.bot)
        let tint = BotInk.tint(job.bot ?? "", hex: b?.color)
        Card {
          HStack(spacing: 8) {
            BotFace(face: b?.face ?? job.bot, faceUrl: b?.faceUrl, name: b?.name ?? task, color: tint, size: 26)
            Text(task).font(.system(size: 15, weight: .semibold)).tracking(-0.25).foregroundStyle(X0.ink).lineLimit(2)
          }
          if let s = job.stage, let n = job.of {
            StageBar(stage: s, of: n, color: tint)
            Text(g.word("step", "Step {stage} of {of}").replacingOccurrences(of: "{stage}", with: String(s)).replacingOccurrences(of: "{of}", with: String(n))
                 + (job.stageName.map { " · \($0)" } ?? ""))
              .font(.system(size: 12, weight: .medium)).foregroundStyle(X0.meta)
          }
        }
      }
      if let done = g.lastDone, let result = done.result {
        HStack(alignment: .top, spacing: 8) {
          if done.failed == true {
            Image(systemName: "exclamationmark").font(.system(size: 10, weight: .bold)).foregroundStyle(X0.ground)
              .frame(width: 20, height: 20).background { Circle().fill(X0.meta) }
          } else {
            CheckCircle()
          }
          Text(result).font(.system(size: 14, weight: .semibold)).foregroundStyle(X0.ink)
        }
      }
      ForEach(g.bots ?? []) { bot in
        BotRow(bot: bot)
      }
    } else if model.loading {
      ProgressView().tint(X0.ink).frame(maxWidth: .infinity)
    }
  }
}

/// A bot as the widget lists its crew: the face, the name, and what it is at (in its colour, with the working dot, while it works).
private struct BotRow: View {
  let bot: Glance.GlanceBot
  var body: some View {
    let tint = BotInk.tint(bot.slug, hex: bot.color)
    let working = bot.working == true || bot.state == "working"
    HStack(alignment: .center, spacing: 8) {
      BotFace(face: bot.face, faceUrl: bot.faceUrl, name: bot.name, color: tint, size: 26)
      VStack(alignment: .leading, spacing: 1) {
        HStack(spacing: 5) {
          Text(bot.name).font(.system(size: 14, weight: .semibold)).foregroundStyle(X0.ink).lineLimit(1)
          if bot.state == "needs" { Circle().fill(X0.ink).frame(width: 6, height: 6) }
        }
        if let line = bot.line, !line.isEmpty {
          HStack(spacing: 4) {
            if working { WorkingDot(color: tint, size: 5) }
            Text(line).font(.system(size: 12, weight: .medium)).foregroundStyle(working ? tint : X0.meta).lineLimit(2)
          }
        }
      }
    }
  }
}

/// A question, as the widget's medium Needs you: the face, NEEDS YOU · CODE BOT, the question, its answers as pills.
private struct NeedCard: View {
  @EnvironmentObject private var model: NowModel
  let item: Glance.NeedItem
  let glance: Glance

  var body: some View {
    let b = glance.bot(item.bot)
    Card {
      // The widget's NEEDS YOU · CODE BOT, in two lines on the narrow wrist, so a long bot name is never cut.
      HStack(spacing: 8) {
        BotFace(face: item.face ?? b?.face, faceUrl: b?.faceUrl, name: item.botName ?? b?.name ?? "X0",
                color: BotInk.tint(item.bot ?? "", hex: b?.color), size: 30)
        VStack(alignment: .leading, spacing: 1) {
          NeedsLabel(needsYou: glance.word("needsYou", "Needs you"), botName: "")
          Text(item.botName ?? b?.name ?? "").font(.system(size: 13, weight: .semibold)).foregroundStyle(X0.meta).lineLimit(1)
        }
      }
      // A private question (a connected app's yes, by default) keeps its words, and its answer, for the iPhone.
      if item.isPrivate == true {
        Text(glance.word("finish", "Open X0 to finish")).font(.system(size: 14, weight: .semibold)).foregroundStyle(X0.ink)
      } else {
        Text(item.question ?? "").font(.system(size: 15, weight: .semibold)).tracking(-0.25).foregroundStyle(X0.ink)
        if let label = model.answered[item.id] {
          HStack(spacing: 6) {
            CheckCircle(size: 16)
            Text(label).font(.system(size: 13, weight: .semibold)).foregroundStyle(X0.meta)
          }
        } else if item.answerable == true, let choices = item.choices, !choices.isEmpty {
          let primary = choices.firstIndex { $0.primary == true } ?? 0
          ForEach(Array(choices.enumerated()), id: \.element.id) { i, c in
            Button(c.label) { Task { await model.answer(item, c) } }
              .buttonStyle(X0PillStyle(primary: i == primary))
              .disabled(model.sending != nil)
          }
        } else {
          Text(glance.word("finish", "Open X0 to finish")).font(.system(size: 12, weight: .medium)).foregroundStyle(X0.meta)
        }
      }
    }
  }
}
