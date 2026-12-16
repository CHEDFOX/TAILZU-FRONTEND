import SwiftUI
import WatchKit

/// Say it (the watch's own dictation, or Scribble, or the keyboard) in X0's Ask bar, then either:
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
          // The widget's Ask bar: the words in a capsule, Blip peeking in at its end.
          HStack(spacing: 6) {
            TextField("Ask any bot…", text: $said, axis: .vertical)
              .font(.system(size: 15))
              .foregroundStyle(X0.ink)
              .lineLimit(1...4)
              .textFieldStyle(.plain)
              .onChange(of: said) { _, _ in answer = nil; written = nil; problem = nil }
            Image("BlipPeek").resizable().interpolation(.high).aspectRatio(contentMode: .fit)
              .frame(width: 30, height: 30)
              .accessibilityHidden(true)
          }
          .padding(.leading, 14)
          .padding(.trailing, 5)
          .padding(.vertical, 5)
          .frame(minHeight: 40)
          .background { RoundedRectangle(cornerRadius: 20).fill(X0.surface) }
          .overlay { RoundedRectangle(cornerRadius: 20).strokeBorder(X0.line, lineWidth: 1) }

          if !said.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty {
            HStack(spacing: 6) {
              Button("Ask") { run("ask") }.buttonStyle(X0PillStyle(primary: true))
              Button("Write") { run("write") }.buttonStyle(X0PillStyle())
            }
            .disabled(working != nil)
            .opacity(working != nil ? 0.4 : 1)
          }

          if working != nil { ProgressView().tint(X0.ink).frame(maxWidth: .infinity) }
          if let problem { Text(problem).font(.system(size: 13, weight: .medium)).foregroundStyle(X0.meta) }

          if let answer {
            Card {
              HStack(spacing: 6) {
                Image("Face-tailzu").resizable().interpolation(.medium).aspectRatio(contentMode: .fit).frame(width: 18, height: 18)
                  .accessibilityHidden(true)
                Text("X0").font(.system(size: 11, weight: .bold)).tracking(0.5).foregroundStyle(X0.meta)
              }
              Text(answer).font(.system(size: 14)).foregroundStyle(X0.ink)
            }
          }
          if let written {
            Card {
              Text(written).font(.system(size: 14)).foregroundStyle(X0.ink)
            }
            ShareLink(item: written) {
              Label("Send", systemImage: "paperplane.fill")
            }
            .buttonStyle(X0PillStyle(primary: true))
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
