import AVFoundation
import SwiftUI
import WatchKit

/// TALK: say what you need done, to Blip, hands free. Start it once (tap Blip, pinch twice with Double Tap, or "Hey Siri,
/// talk to X0"), then just talk: X0 sends what you said when you stop (about a second and a half of quiet), writes it out
/// (its own transcription, Hindi and Hinglish first) and hands it to the front door, which answers or gives it to the bot
/// whose work it is. The answer is read aloud in your X0 voice, and Blip listens again: a conversation with no tap
/// between turns, as the phone's Talk voice does it turn by turn. It ends when you say nothing for a while, tap Blip while
/// he speaks, or lower your wrist. Nothing is typed on the wrist.
///
/// Blip is the button, drawn and moving as the desktop's Ask draws him (BlipView.swift).
struct TalkView: View {
  @ObservedObject private var talk = TalkModel.shared
  @Environment(\.scenePhase) private var phase

  var body: some View {
    NavigationStack {
      ScrollView {
        VStack(spacing: 8) {
          Button { talk.tap() } label: {
            BlipView(act: talk.act, since: talk.actSince, level: talk.level, talkSeconds: talk.talkSeconds,
                     speaking: talk.state == .speaking)
              .frame(height: talk.act == .answering && talk.state != .speaking ? 92 : 112)
              .frame(maxWidth: .infinity)
              .contentShape(Rectangle())
              .animation(.easeOut(duration: 0.3), value: talk.act)
          }
          .buttonStyle(.plain)
          .disabled(talk.state == .sending)
          .x0DoubleTap()
          .accessibilityLabel(talk.buttonLabel)
          Text(talk.hint)
            .x0Font(13, .medium)
            .foregroundStyle(X0.meta)
            .multilineTextAlignment(.center)
          if let said = talk.said {
            Text(said)
              .x0Font(14, .semibold)
              .foregroundStyle(X0.ink)
              .frame(maxWidth: .infinity, alignment: .leading)
          }
          if let answer = talk.answer {
            Card {
              HStack(spacing: 6) {
                Image("Face-tailzu").resizable().interpolation(.medium).aspectRatio(contentMode: .fit).frame(width: 18, height: 18)
                  .accessibilityHidden(true)
                Text("X0").x0Font(11, .bold).tracking(0.5).foregroundStyle(X0.meta)
              }
              Text(answer).x0Font(14).foregroundStyle(X0.ink)
            }
          }
        }
        .frame(maxWidth: .infinity)
      }
      // No title: Blip is the page.
    }
    .onDisappear { talk.end() }
    // Lowering the wrist ends the conversation: the microphone never stays open on a dark screen.
    .onChange(of: phase) { _, p in if p != .active { talk.end() } }
  }
}

extension View {
  /// Double Tap (index finger and thumb, twice: Series 9, Ultra 2 and later, watchOS 11) presses Blip: start talking, send now,
  /// or stop him speaking. Nothing on older watches.
  @ViewBuilder func x0DoubleTap() -> some View {
    if #available(watchOS 11.0, *) {
      self.handGestureShortcut(.primaryAction)
    } else {
      self
    }
  }
}

extension Notification.Name {
  /// Siri's "Talk to X0" asked for Talk: the app shows the Talk page.
  static let x0Talk = Notification.Name("x0.watch.talk")
}

@MainActor
final class TalkModel: NSObject, ObservableObject, AVAudioPlayerDelegate {
  static let shared = TalkModel()

  enum State { case idle, listening, sending, speaking }

  @Published private(set) var state: State = .idle
  @Published private(set) var seconds = 0
  /// The voice, 0 to 1 (the desktop's `v`): the microphone's level while listening, X0's own while speaking; smoothed.
  @Published private(set) var level: Double = 0
  @Published private(set) var said: String?
  @Published private(set) var answer: String?
  @Published private(set) var problem: String?
  /// What Blip is doing, and since when (his moves inside it are timed from then).
  @Published private(set) var act: BlipAct = .waiting
  private(set) var actSince = Date()
  /// A conversation is on: after each answer is read out, he listens again by himself.
  private(set) var conversing = false

  /// A minute is plenty for one thing; the recording stops itself there.
  private let maxSeconds = 60
  /// Quiet after speech, then it sends.
  private let sendAfterQuiet = 1.4
  /// Nothing said this long after he started listening: the conversation ends.
  private let giveUpAfter = 8.0
  private var recorder: AVAudioRecorder?
  private var player: AVAudioPlayer?
  private var ticker: Timer?
  private var meter: Timer?
  private var heard = false
  private var quietSince: Date?
  private var listenStart = Date()
  private let file = FileManager.default.temporaryDirectory.appendingPathComponent("x0-talk.m4a")

  /// How long he talks the answer out when X0's voice could not be played: about as long as it would take to say.
  var talkSeconds: Double { min(6, 1.5 + Double(answer?.count ?? 0) * 0.035) }

  var hint: String {
    if let problem { return problem }
    switch state {
    case .listening: return heard ? "Listening · sends when you stop" : "Listening · say what you need"
    case .sending: return "On it…"
    case .speaking: return "Tap Blip to stop"
    case .idle: return said == nil ? "Tap Blip and say what you need" : "Tap Blip to talk again"
    }
  }

  var buttonLabel: String {
    switch state {
    case .listening: return "Send now"
    case .speaking: return "Stop"
    default: return "Talk to Blip"
    }
  }

  private func become(_ a: BlipAct) {
    actSince = Date()
    act = a
  }

  /// Blip pressed (a tap, or Double Tap): start, send now, or stop him speaking.
  func tap() {
    switch state {
    case .idle: conversing = true; Task { await listen() }
    case .listening: Task { await stopAndSend() }
    case .speaking: stopSpeaking(); conversing = false; state = .idle; become(.waiting)
    case .sending: break
    }
  }

  /// Siri's "Talk to X0": the app is coming to the front; start listening once it is there.
  func beginFromSiri() {
    NotificationCenter.default.post(name: .x0Talk, object: nil)
    guard state == .idle else { return }
    conversing = true
    Task {
      try? await Task.sleep(nanoseconds: 400_000_000)
      await listen()
    }
  }

  /// The page went away or the wrist came down: nothing keeps listening or talking.
  func end() {
    conversing = false
    if state == .listening { finishRecording(); state = .idle; become(.waiting) }
    if state == .speaking { stopSpeaking(); state = .idle; become(.waiting) }
  }

  // MARK: Listening

  private func listen() async {
    problem = nil
    guard await AVAudioApplication.requestRecordPermission() else {
      fail("X0 needs the microphone. Allow it in the Watch app on your iPhone.")
      return
    }
    do {
      let session = AVAudioSession.sharedInstance()
      try session.setCategory(.record, mode: .default)
      try session.setActive(true)
      // 16 kHz mono AAC: what speech needs, small enough to send over the watch's own connection.
      let settings: [String: Any] = [
        AVFormatIDKey: Int(kAudioFormatMPEG4AAC), AVSampleRateKey: 16_000, AVNumberOfChannelsKey: 1,
        AVEncoderAudioQualityKey: AVAudioQuality.medium.rawValue,
      ]
      try? FileManager.default.removeItem(at: file)
      let r = try AVAudioRecorder(url: file, settings: settings)
      r.isMeteringEnabled = true
      guard r.record() else { throw WatchError.network }
      recorder = r
      seconds = 0
      level = 0
      heard = false
      quietSince = nil
      listenStart = Date()
      state = .listening
      become(.listening)
      WKInterfaceDevice.current().play(.start)
      ticker = Timer.scheduledTimer(withTimeInterval: 1, repeats: true) { [weak self] _ in
        Task { @MainActor in
          guard let self, self.state == .listening else { return }
          self.seconds += 1
          if self.seconds >= self.maxSeconds { await self.stopAndSend() }
        }
      }
      // The voice's level, ten times a second: -50 dBFS is silence, -12 is loud (the iPhone's Flow uses the same two). It
      // also decides when they have finished: speech, then a second and a half of quiet.
      meter = Timer.scheduledTimer(withTimeInterval: 0.1, repeats: true) { [weak self] _ in
        Task { @MainActor in self?.listenTick() }
      }
    } catch {
      fail("The microphone couldn't start.")
    }
  }

  private func listenTick() {
    guard state == .listening, let r = recorder else { return }
    r.updateMeters()
    let now = min(1, max(0, (Double(r.averagePower(forChannel: 0)) + 50) / 38))
    level = level * 0.6 + now * 0.4
    if level > 0.3 {
      heard = true
      quietSince = nil
    } else if heard && level < 0.12 {
      let since = quietSince ?? Date()
      quietSince = since
      if Date().timeIntervalSince(since) >= sendAfterQuiet { Task { await stopAndSend() } }
    }
    if !heard && Date().timeIntervalSince(listenStart) >= giveUpAfter {
      // They have stopped talking to him: the conversation ends quietly.
      finishRecording()
      conversing = false
      state = .idle
      become(.waiting)
    }
  }

  private func finishRecording() {
    ticker?.invalidate()
    ticker = nil
    meter?.invalidate()
    meter = nil
    level = 0
    recorder?.stop()
    recorder = nil
    try? AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation)
  }

  private func stopAndSend() async {
    guard state == .listening else { return }
    finishRecording()
    WKInterfaceDevice.current().play(.stop)
    // A mis-tap is not a message.
    guard heard || seconds >= 1 else { state = .idle; conversing = false; become(.waiting); return }
    state = .sending
    become(.thinking)
    defer { try? FileManager.default.removeItem(at: file) }
    do {
      let text = try await API.transcribe(file)
      guard !text.isEmpty else {
        fail("Didn't catch that. Tap Blip and try again.")
        return
      }
      said = text
      answer = try await API.ask(text)
      become(.answering)
      WKInterfaceDevice.current().play(.success)
      await speakAnswer()
    } catch {
      fail((error as? WatchError)?.words ?? "Couldn't do that just now")
    }
  }

  private func fail(_ words: String) {
    problem = words
    conversing = false
    state = .idle
    become(.oops)
    WKInterfaceDevice.current().play(.failure)
  }

  // MARK: Speaking

  /// The answer read aloud in their X0 voice (after his hop and turn), his mouth following it; then, in a conversation,
  /// he listens again. Without the voice (the network, the quota), the answer stays on screen and the conversation ends.
  private func speakAnswer() async {
    guard let text = answer, !text.isEmpty else { state = .idle; return }
    do {
      let audio = try await API.speak(text)
      try? await Task.sleep(nanoseconds: 900_000_000)
      guard conversing else { state = .idle; return }
      try AVAudioSession.sharedInstance().setCategory(.playback, mode: .spokenAudio)
      try AVAudioSession.sharedInstance().setActive(true)
      let p = try AVAudioPlayer(data: audio)
      p.delegate = self
      p.isMeteringEnabled = true
      guard p.play() else { throw WatchError.network }
      player = p
      state = .speaking
      meter = Timer.scheduledTimer(withTimeInterval: 0.05, repeats: true) { [weak self] _ in
        Task { @MainActor in
          guard let self, self.state == .speaking, let p = self.player else { return }
          p.updateMeters()
          let now = min(1, max(0, (Double(p.averagePower(forChannel: 0)) + 40) / 34))
          self.level = self.level * 0.5 + now * 0.5
        }
      }
    } catch {
      conversing = false
      state = .idle
    }
  }

  private func stopSpeaking() {
    meter?.invalidate()
    meter = nil
    player?.stop()
    player = nil
    level = 0
    try? AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation)
  }

  nonisolated func audioPlayerDidFinishPlaying(_ player: AVAudioPlayer, successfully flag: Bool) {
    Task { @MainActor in
      guard self.state == .speaking else { return }
      self.stopSpeaking()
      self.state = .idle
      if self.conversing { await self.listen() } else { self.become(.waiting) }
    }
  }
}
