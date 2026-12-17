import AVFoundation
import SwiftUI
import WatchKit

/// TALK: say what you need done, to Blip. Tap him, talk, tap again. X0 writes out what was said (its own transcription, Hindi
/// and Hinglish first) and hands it to the front door, which answers or gives it to the bot whose work it is. The answer
/// shows under what was said; the work itself shows on Now. Nothing is typed on the wrist.
///
/// Blip is the button, drawn and moving as the desktop's Ask draws him (BlipView.swift): peeking while he waits (craning his
/// long neck now and then for a look round), listening with his antenna, eye and mouth while you talk, swaying and
/// stretching his neck while it thinks, a hop and a full turn of his head when the answer lands, then talking it out.
struct TalkView: View {
  @StateObject private var talk = TalkModel()

  var body: some View {
    NavigationStack {
      ScrollView {
        VStack(spacing: 8) {
          Button { talk.tap() } label: {
            BlipView(act: talk.act, since: talk.actSince, level: talk.level, talkSeconds: talk.talkSeconds)
              .frame(height: talk.act == .answering ? 92 : 112)
              .frame(maxWidth: .infinity)
              .contentShape(Rectangle())
              .animation(.easeOut(duration: 0.3), value: talk.act)
          }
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
      // No title: Blip is the page.
    }
    .onDisappear { talk.cancel() }
  }
}

@MainActor
final class TalkModel: ObservableObject {
  enum State { case idle, listening, sending }

  @Published private(set) var state: State = .idle
  @Published private(set) var seconds = 0
  /// The voice, 0 to 1 (the desktop's `v`): the microphone's level, smoothed.
  @Published private(set) var level: Double = 0
  @Published private(set) var said: String?
  @Published private(set) var answer: String?
  @Published private(set) var problem: String?
  /// What Blip is doing, and since when (his moves inside it are timed from then).
  @Published private(set) var act: BlipAct = .waiting
  private(set) var actSince = Date()

  /// A minute is plenty for one thing to get done; the recording stops itself there.
  private let maxSeconds = 60
  private var recorder: AVAudioRecorder?
  private var ticker: Timer?
  private var meter: Timer?
  private let file = FileManager.default.temporaryDirectory.appendingPathComponent("x0-talk.m4a")

  /// How long he talks the answer out: about as long as it would take to say.
  var talkSeconds: Double { min(6, 1.5 + Double(answer?.count ?? 0) * 0.035) }

  private func become(_ a: BlipAct) {
    actSince = Date()
    act = a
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
    become(.waiting)
  }

  private func start() async {
    problem = nil
    guard await AVAudioApplication.requestRecordPermission() else {
      problem = "X0 needs the microphone. Allow it in the Watch app on your iPhone."
      become(.oops)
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
      become(.listening)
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
      become(.oops)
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
    guard seconds >= 1 else { state = .idle; become(.waiting); return }
    state = .sending
    become(.thinking)
    defer { try? FileManager.default.removeItem(at: file) }
    do {
      let text = try await API.transcribe(file)
      guard !text.isEmpty else {
        state = .idle
        problem = "Didn't catch that. Tap Blip and try again."
        become(.oops)
        return
      }
      said = text
      answer = try await API.ask(text)
      become(.answering)
      WKInterfaceDevice.current().play(.success)
    } catch {
      problem = (error as? WatchError)?.words ?? "Couldn't do that just now"
      become(.oops)
      WKInterfaceDevice.current().play(.failure)
    }
    state = .idle
  }
}
