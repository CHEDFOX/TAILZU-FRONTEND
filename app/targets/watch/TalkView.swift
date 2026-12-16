import AVFoundation
import SwiftUI
import WatchKit

/// TALK: say what you need done. One button: tap, talk, tap again. X0 writes out what was said (its own transcription, Hindi
/// and Hinglish first) and hands it to the front door, which answers or gives it to the bot whose work it is. The answer
/// shows under what was said; the work itself shows on Now. Nothing is typed on the wrist.
struct TalkView: View {
  @StateObject private var talk = TalkModel()

  var body: some View {
    NavigationStack {
      ScrollView {
        VStack(spacing: 10) {
          TalkButton(talk: talk)
            .padding(.top, 4)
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

/// The one control: ink circle with the mic; while listening, a stop square in a ring that breathes with the seconds.
/// Once there is an answer it steps down, so the answer is what the wrist shows.
private struct TalkButton: View {
  @ObservedObject var talk: TalkModel

  var body: some View {
    let small = talk.state == .idle && talk.answer != nil
    let outer: CGFloat = small ? 60 : 96
    let inner: CGFloat = small ? 50 : 80
    Button {
      talk.tap()
    } label: {
      ZStack {
        if talk.state == .listening {
          Circle().strokeBorder(X0.ink.opacity(0.35), lineWidth: 3).frame(width: outer, height: outer)
          Circle().fill(X0.ink).frame(width: inner, height: inner)
          RoundedRectangle(cornerRadius: 5).fill(X0.ground).frame(width: 26, height: 26)
        } else if talk.state == .sending {
          Circle().fill(X0.surface).frame(width: inner, height: inner)
          ProgressView().tint(X0.ink)
        } else {
          Circle().fill(X0.ink).frame(width: inner, height: inner)
          Image(systemName: "mic.fill").font(.system(size: small ? 20 : 30, weight: .semibold)).foregroundStyle(X0.ground)
        }
      }
      .frame(width: outer, height: outer)
      .animation(.easeOut(duration: 0.2), value: small)
    }
    .buttonStyle(.plain)
    .disabled(talk.state == .sending)
    .accessibilityLabel(talk.state == .listening ? "Stop and send" : "Talk")
  }
}

@MainActor
final class TalkModel: ObservableObject {
  enum State { case idle, listening, sending }

  @Published private(set) var state: State = .idle
  @Published private(set) var seconds = 0
  @Published private(set) var said: String?
  @Published private(set) var answer: String?
  @Published private(set) var problem: String?

  /// A minute is plenty for one thing to get done; the recording stops itself there.
  private let maxSeconds = 60
  private var recorder: AVAudioRecorder?
  private var ticker: Timer?
  private let file = FileManager.default.temporaryDirectory.appendingPathComponent("x0-talk.m4a")

  var hint: String {
    if let problem { return problem }
    switch state {
    case .listening: return "Listening · \(seconds)s · tap to send"
    case .sending: return "Sending…"
    case .idle: return said == nil ? "Tap and say what you need" : "Tap to talk again"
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
      guard r.record() else { throw WatchError.network }
      recorder = r
      said = nil
      answer = nil
      seconds = 0
      state = .listening
      WKInterfaceDevice.current().play(.start)
      ticker = Timer.scheduledTimer(withTimeInterval: 1, repeats: true) { [weak self] _ in
        Task { @MainActor in
          guard let self, self.state == .listening else { return }
          self.seconds += 1
          if self.seconds >= self.maxSeconds { await self.stopAndSend() }
        }
      }
    } catch {
      problem = "The microphone couldn't start."
    }
  }

  private func finishRecording() {
    ticker?.invalidate()
    ticker = nil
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
        problem = "Didn't catch that. Tap and try again."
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
