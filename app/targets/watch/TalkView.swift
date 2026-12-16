import AVFoundation
import SwiftUI
import WatchKit

/// TALK: say what you need done, to Blip. Tap him, talk, tap again. X0 writes out what was said (its own transcription, Hindi
/// and Hinglish first) and hands it to the front door, which answers or gives it to the bot whose work it is. The answer
/// shows under what was said; the work itself shows on Now. Nothing is typed on the wrist.
///
/// Blip does here what he does in the desktop's Ask (TAILZU-BACKEND shared/bots/blip.json): his peek key while he waits,
/// `listen` while you talk (a tilt and a sway, his glow on the ground under him following your voice), `think` while it
/// goes (a slower sway, the glow pulsing), a thumbs up and a hop when it is done, `oops` when it is not. His poses are the
/// widget's own art (Assets: BlipPeek, BlipListen, BlipThink, BlipDone, BlipOops).
struct TalkView: View {
  @StateObject private var talk = TalkModel()

  var body: some View {
    NavigationStack {
      ScrollView {
        VStack(spacing: 8) {
          Button { talk.tap() } label: { BlipStage(talk: talk) }
            .buttonStyle(.plain)
            .disabled(talk.state == .sending)
            .accessibilityLabel(talk.state == .listening ? "Stop and send" : "Talk to Blip")
          Text(talk.hint)
            .font(.system(size: 13, weight: .medium))
            .foregroundStyle(X0.meta)
            .multilineTextAlignment(.center)
          if let said = talk.said {
            Text(said)
              .font(.system(size: 14, weight: .semibold))
              .foregroundStyle(X0.ink)
              .frame(maxWidth: .infinity, alignment: .leading)
          }
          if let answer = talk.answer {
            Card {
              HStack(spacing: 6) {
                Image("Face-tailzu").resizable().interpolation(.medium).aspectRatio(contentMode: .fit).frame(width: 18, height: 18)
                  .accessibilityHidden(true)
                Text("X0").font(.system(size: 11, weight: .bold)).tracking(0.5).foregroundStyle(X0.meta)
              }
              Text(answer).font(.system(size: 14)).foregroundStyle(X0.ink)
            }
          }
        }
        .frame(maxWidth: .infinity)
      }
      .navigationTitle("Talk")
    }
    .onDisappear { talk.cancel() }
  }
}

/// Blip's warm glow: the colour of his antenna's tip.
private let blipGlow = Color(rgb: 0xE8A23C)

/// Blip, in the pose and the motion of the moment.
private struct BlipStage: View {
  @ObservedObject var talk: TalkModel
  @State private var hop: CGFloat = 0

  var body: some View {
    TimelineView(.animation) { ctx in
      let t = ctx.date.timeIntervalSinceReferenceDate
      let v = talk.level
      ZStack(alignment: .bottom) {
        switch talk.mood {
        case .waiting:
          // His peek key, as on the Ask bar: the round window with Blip looking in.
          Image("BlipPeek").resizable().interpolation(.high).aspectRatio(contentMode: .fit)
            .frame(width: talk.answer == nil ? 84 : 52)
            .offset(y: CGFloat(sin(t * 1.4)) * 1.5)
        case .listening:
          // listen: glow 0.35 + 0.65 × voice, a tilt that sways at 3 rad/s, a lift with the voice.
          ground(0.35 + 0.65 * v)
          pose("BlipListen", height: 96, tilt: -0.10 + 0.05 * sin(t * 3) - 0.04 * max(0, v - 0.5))
            .offset(y: -CGFloat(v) * 5)
        case .thinking:
          // think: a slower sway, the glow pulsing.
          ground(0.3 + 0.25 * sin(t * 3))
          pose("BlipThink", height: 88, tilt: 0.09 + 0.05 * sin(t * 1.6))
        case .done:
          ground(0.5)
          pose("BlipDone", height: 60, tilt: 0).offset(y: -hop)
        case .oops:
          pose("BlipOops", height: 72, tilt: 0.04 * sin(t * 2))
        }
      }
      // Shorter once there is an answer, so the answer is what the wrist shows.
      .frame(height: talk.mood == .done ? 74 : 104, alignment: .bottom)
      .frame(maxWidth: .infinity)
      .contentShape(Rectangle())
    }
    .onChange(of: talk.answer) { _, answer in
      // celebrate: a hop when the answer lands.
      guard answer != nil else { return }
      withAnimation(.easeOut(duration: 0.18)) { hop = 12 }
      DispatchQueue.main.asyncAfter(deadline: .now() + 0.18) {
        withAnimation(.spring(response: 0.35, dampingFraction: 0.45)) { hop = 0 }
      }
    }
  }

  private func pose(_ name: String, height: CGFloat, tilt: Double) -> some View {
    Image(name).resizable().interpolation(.medium).aspectRatio(contentMode: .fit)
      .frame(height: height)
      .rotationEffect(.radians(tilt), anchor: .bottom)
      .accessibilityHidden(true)
  }

  private func ground(_ glow: Double) -> some View {
    Ellipse()
      .fill(RadialGradient(colors: [blipGlow.opacity(0.6 * min(1, max(0, glow))), .clear], center: .center, startRadius: 0, endRadius: 46))
      .frame(width: 96, height: 24)
      .offset(y: 8)
  }
}

@MainActor
final class TalkModel: ObservableObject {
  enum State { case idle, listening, sending }
  /// Which Blip the moment calls for.
  enum Mood { case waiting, listening, thinking, done, oops }

  @Published private(set) var state: State = .idle
  @Published private(set) var seconds = 0
  /// The voice, 0 to 1 (the desktop's `v`): the microphone's level, smoothed.
  @Published private(set) var level: Double = 0
  @Published private(set) var said: String?
  @Published private(set) var answer: String?
  @Published private(set) var problem: String?

  /// A minute is plenty for one thing to get done; the recording stops itself there.
  private let maxSeconds = 60
  private var recorder: AVAudioRecorder?
  private var ticker: Timer?
  private var meter: Timer?
  private let file = FileManager.default.temporaryDirectory.appendingPathComponent("x0-talk.m4a")

  var mood: Mood {
    switch state {
    case .listening: return .listening
    case .sending: return .thinking
    case .idle: return problem != nil ? .oops : answer != nil ? .done : .waiting
    }
  }

  var hint: String {
    if let problem { return problem }
    switch state {
    case .listening: return "Listening · \(seconds)s · tap to send"
    case .sending: return "On it…"
    case .idle: return said == nil ? "Tap Blip and say what you need" : "Tap Blip to talk again"
    }
  }

  func tap() {
    switch state {
    case .idle: Task { await start() }
    case .listening: Task { await stopAndSend() }
    case .sending: break
    }
  }

  func cancel() {
    guard state == .listening else { return }
    finishRecording()
    state = .idle
  }

  private func start() async {
    problem = nil
    guard await AVAudioApplication.requestRecordPermission() else {
      problem = "X0 needs the microphone. Allow it in the Watch app on your iPhone."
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
      said = nil
      answer = nil
      seconds = 0
      level = 0
      state = .listening
      WKInterfaceDevice.current().play(.start)
      ticker = Timer.scheduledTimer(withTimeInterval: 1, repeats: true) { [weak self] _ in
        Task { @MainActor in
          guard let self, self.state == .listening else { return }
          self.seconds += 1
          if self.seconds >= self.maxSeconds { await self.stopAndSend() }
        }
      }
      // The voice's level, ten times a second: -50 dBFS is silence, -12 is loud (the iPhone's Flow uses the same two).
      meter = Timer.scheduledTimer(withTimeInterval: 0.1, repeats: true) { [weak self] _ in
        Task { @MainActor in
          guard let self, let r = self.recorder else { return }
          r.updateMeters()
          let db = Double(r.averagePower(forChannel: 0))
          let now = min(1, max(0, (db + 50) / 38))
          self.level = self.level * 0.6 + now * 0.4
        }
      }
    } catch {
      problem = "The microphone couldn't start."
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
    guard seconds >= 1 else { state = .idle; return }
    state = .sending
    defer { try? FileManager.default.removeItem(at: file) }
    do {
      let text = try await API.transcribe(file)
      guard !text.isEmpty else {
        state = .idle
        problem = "Didn't catch that. Tap Blip and try again."
        return
      }
      said = text
      answer = try await API.ask(text)
      WKInterfaceDevice.current().play(.success)
    } catch {
      problem = (error as? WatchError)?.words ?? "Couldn't do that just now"
      WKInterfaceDevice.current().play(.failure)
    }
    state = .idle
  }
}
