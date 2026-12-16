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
      Text(problem).font(.footnote).foregroundStyle(.orange)
    }
    if let g = model.glance {
      if let hello = g.greeting?.hello {
        VStack(alignment: .leading, spacing: 2) {
          Text(hello).font(.headline)
          if let line = g.summary ?? g.greeting?.line {
            Text(line).font(.footnote).foregroundStyle(.secondary)
          }
        }
      }
      ForEach(g.needs?.items ?? []) { item in
        NeedCard(item: item)
      }
      if let job = g.job, let task = job.task {
        Card {
          Text(task).font(.footnote.bold())
          if let s = job.stage, let n = job.of {
            Text("Step \(s) of \(n)" + (job.stageName.map { " · \($0)" } ?? ""))
              .font(.caption2).foregroundStyle(.secondary)
          }
        }
      }
      if let done = g.lastDone, let result = done.result {
        Label(result, systemImage: done.failed == true ? "exclamationmark.triangle" : "checkmark.circle")
          .font(.footnote)
      }
      ForEach(g.bots ?? []) { bot in
        HStack(alignment: .top, spacing: 8) {
          Circle().fill(Color(hex: bot.color) ?? .orange).frame(width: 8, height: 8).padding(.top, 5)
          VStack(alignment: .leading, spacing: 1) {
            Text(bot.name).font(.footnote.bold())
            if let line = bot.line { Text(line).font(.caption2).foregroundStyle(.secondary).lineLimit(2) }
          }
        }
      }
    } else if model.loading {
      ProgressView().frame(maxWidth: .infinity)
    }
  }
}

private struct NeedCard: View {
  @EnvironmentObject private var model: NowModel
  let item: Glance.NeedItem

  var body: some View {
    Card {
      if let bot = item.botName {
        Text(bot).font(.caption2.bold()).foregroundStyle(.orange)
      }
      // A private question (a connected app's yes, by default) keeps its words, and its answer, for the iPhone.
      if item.isPrivate == true {
        Text("Needs you. Answer on your iPhone.").font(.footnote)
      } else {
        Text(item.question ?? "Needs you").font(.footnote)
        if let label = model.answered[item.id] {
          Label(label, systemImage: "checkmark").font(.caption2).foregroundStyle(.secondary)
        } else if item.answerable == true, let choices = item.choices, !choices.isEmpty {
          ForEach(choices) { c in
            Button(c.label) { Task { await model.answer(item, c) } }
              .tint(c.primary == true ? Color.orange : nil)
              .disabled(model.sending != nil)
          }
        } else {
          Text("Answer on your iPhone.").font(.caption2).foregroundStyle(.secondary)
        }
      }
    }
  }
}

struct Card<Content: View>: View {
  @ViewBuilder var content: Content
  var body: some View {
    VStack(alignment: .leading, spacing: 4) { content }
      .frame(maxWidth: .infinity, alignment: .leading)
      .padding(8)
      .background(RoundedRectangle(cornerRadius: 12).fill(Color.white.opacity(0.08)))
  }
}

extension Color {
  /// "#3F7D3A" or "3F7D3A"; nil for anything else.
  init?(hex: String?) {
    guard var s = hex?.trimmingCharacters(in: .whitespaces) else { return nil }
    if s.hasPrefix("#") { s.removeFirst() }
    guard s.count == 6, let v = UInt32(s, radix: 16) else { return nil }
    self.init(red: Double((v >> 16) & 0xFF) / 255, green: Double((v >> 8) & 0xFF) / 255, blue: Double(v & 0xFF) / 255)
  }
}
