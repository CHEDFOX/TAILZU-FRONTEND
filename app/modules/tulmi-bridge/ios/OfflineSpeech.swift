import AVFoundation
import Foundation
import Speech

/// DICTATION WITH NO INTERNET, read by the iPhone's own speech recognition.
///
/// X0's server writes far better, so it is used whenever it answers. When it
/// does not, FlowSessionManager still has the sound, and it is read here instead
/// of being thrown away. Always on the phone itself (requiresOnDeviceRecognition):
/// nothing said goes to Apple. The words are plain: no tone, no repair.
///
/// It needs the person's yes (the "Write without internet" row asks), and a
/// language this iPhone can read by itself.
enum OfflineSpeech {
  /// "granted" | "denied" | "undetermined". Reading never prompts.
  static func status() -> String {
    switch SFSpeechRecognizer.authorizationStatus() {
    case .authorized: return "granted"
    case .notDetermined: return "undetermined"
    default: return "denied"
    }
  }

  static func ask(_ done: @escaping (String) -> Void) {
    SFSpeechRecognizer.requestAuthorization { _ in done(status()) }
  }

  private static func recognizer(_ language: String) -> SFSpeechRecognizer? {
    guard SFSpeechRecognizer.authorizationStatus() == .authorized,
          let r = SFSpeechRecognizer(locale: Locale(identifier: language)), r.supportsOnDeviceRecognition
    else { return nil }
    return r
  }

  static func ready(_ language: String) -> Bool { recognizer(language) != nil }

  /// Read 16 kHz mono int16 sound. `done` is called once, on main: each stretch
  /// that was said, or nothing when it could not be read.
  static func read(_ pcm: Data, language: String, timeout: TimeInterval, done: @escaping ([String]) -> Void) {
    guard let r = recognizer(language), let sound = buffer(pcm) else { done([]); return }
    let request = SFSpeechAudioBufferRecognitionRequest()
    request.requiresOnDeviceRecognition = true
    // A stretch is handed over as it ends, and on newer systems only then.
    request.shouldReportPartialResults = true
    request.taskHint = .dictation
    if #available(iOS 16.0, *) { request.addsPunctuation = true }

    var reading = OfflineWords.Reading()
    var newest = ""
    var over = false
    var task: SFSpeechRecognitionTask?
    // Main thread only, all of it: the recognizer answers on its main queue.
    func finish() {
      guard !over else { return }
      over = true
      _ = r   // it has to outlive its task
      reading.take(newest)
      task?.cancel()
      done(reading.stretches)
    }
    task = r.recognitionTask(with: request) { result, error in
      guard !over else { return }
      if let result = result {
        newest = result.bestTranscription.formattedString
        // A stretch it has finished with says so with its numbers.
        if result.speechRecognitionMetadata != nil || result.isFinal {
          reading.take(newest)
          newest = ""
        }
        if result.isFinal { finish(); return }
      }
      if error != nil { finish() }
    }
    request.append(sound)
    request.endAudio()
    DispatchQueue.main.asyncAfter(deadline: .now() + timeout + Double(pcm.count) / 32000.0) { finish() }
  }

  private static func buffer(_ pcm: Data) -> AVAudioPCMBuffer? {
    let frames = pcm.count / 2
    guard frames > 0,
          let format = AVAudioFormat(commonFormat: .pcmFormatInt16, sampleRate: 16000, channels: 1, interleaved: true),
          let out = AVAudioPCMBuffer(pcmFormat: format, frameCapacity: AVAudioFrameCount(frames)),
          let to = out.int16ChannelData
    else { return nil }
    out.frameLength = AVAudioFrameCount(frames)
    pcm.withUnsafeBytes { raw in
      guard let from = raw.baseAddress else { return }
      memcpy(to[0], from, frames * 2)
    }
    return out
  }
}
