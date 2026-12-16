import SwiftUI
import WatchKit

/// Say it (the watch's own dictation, or Scribble, or the keyboard), then either:
///   Ask    X0 answers, whichever bot it is for
///   Write  the words come back written in your own voice, ready to send from the watch
struct AskView: View {
  @State private var said = ""
  @State private var working: String?
  @State private var answer: String?
  @State private var written: String?
  @State private var problem: String?

  var body: some View {
    NavigationStack {
      ScrollView {
        VStack(alignment: .leading, spacing: 8) {
          TextField("Say something", text: $said, axis: .vertical)
            .lineLimit(1...4)
            .onChange(of: said) { _, _ in answer = nil; written = nil; problem = nil }

          if !said.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty {
            HStack {
              Button("Ask") { run("ask") }.tint(.orange)
              Button("Write") { run("write") }
            }
            .disabled(working != nil)
          }

          if working != nil { ProgressView().frame(maxWidth: .infinity) }
          if let problem { Text(problem).font(.footnote).foregroundStyle(.orange) }

          if let answer {
            Card { Text(answer).font(.footnote) }
          }
          if let written {
            Card { Text(written).font(.footnote) }
            ShareLink(item: written) { Label("Send", systemImage: "paperplane") }
          }
        }
      }
      .navigationTitle("Ask")
    }
  }

  private func run(_ kind: String) {
    let text = said.trimmingCharacters(in: .whitespacesAndNewlines)
    guard !text.isEmpty, working == nil else { return }
    working = kind
    answer = nil
    written = nil
    problem = nil
    Task {
      do {
        if kind == "ask" { answer = try await API.ask(text) } else { written = try await API.write(text) }
        WKInterfaceDevice.current().play(.click)
      } catch {
        problem = (error as? WatchError)?.words ?? "Couldn't do that just now"
      }
      working = nil
    }
  }
}
