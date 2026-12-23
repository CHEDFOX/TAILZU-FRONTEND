import AppIntents

// SIRI: the watch's own wake word. A watch app may not keep a microphone open in the background (and it would drain the
// battery), so the always-on "Hey X0" of the desktop is "Hey Siri" here, with two shortcuts that need no setting up:
//
//   "Hey Siri, talk to X0"   X0 opens with Blip already listening (TalkModel.beginFromSiri), and the conversation goes on
//                            hands free from there.
//   "Hey Siri, ask X0"       Siri asks "What do you need?", takes the answer, sends it to X0's front door and reads X0's
//                            reply aloud, all inside Siri; the app does not even open.
//
// Both can also go on the Apple Watch Ultra's Action button, as a shortcut (Settings › Action Button › Shortcut).

struct TalkToX0Intent: AppIntent {
  static var title: LocalizedStringResource = "Talk to X0"
  static var description = IntentDescription("Opens X0 with Blip already listening. Say what you need done.")
  static var openAppWhenRun: Bool = true

  @MainActor
  func perform() async throws -> some IntentResult {
    TalkModel.shared.beginFromSiri()
    return .result()
  }
}

struct AskX0Intent: AppIntent {
  static var title: LocalizedStringResource = "Ask X0"
  static var description = IntentDescription("Tell X0 what you need. It answers, or hands it to the bot whose work it is.")

  @Parameter(title: "Request", requestValueDialog: "What do you need?")
  var request: String

  func perform() async throws -> some IntentResult & ProvidesDialog {
    do {
      let answer = try await API.ask(request)
      return .result(dialog: "\(answer)")
    } catch {
      let words = (error as? WatchError)?.words ?? "X0 couldn't do that just now."
      return .result(dialog: "\(words)")
    }
  }
}

struct X0Shortcuts: AppShortcutsProvider {
  static var appShortcuts: [AppShortcut] {
    AppShortcut(
      intent: TalkToX0Intent(),
      phrases: ["Talk to \(.applicationName)", "Open \(.applicationName) and listen"],
      shortTitle: "Talk to X0",
      systemImageName: "waveform"
    )
    AppShortcut(
      intent: AskX0Intent(),
      phrases: ["Ask \(.applicationName)", "Tell \(.applicationName)"],
      shortTitle: "Ask X0",
      systemImageName: "bubble.left"
    )
  }
}
