import ExpoModulesCore
import AVFoundation

/// Live (streaming) dictation for the main app.
///
/// JS calls `start({ url, token, targetApp, language })`; the native side opens a
/// WebSocket to the backend, captures the mic as 16 kHz mono PCM, streams it, and
/// emits `onReady` / `onPartial` / `onFinal` / `onError` / `onClosed` events back
/// to JS. See STREAMING.md for the wire protocol.
public class TulmiStreamModule: Module {
  private var streamer: Streamer?
  private var callRoute: CallRoute?

  public func definition() -> ModuleDefinition {
    Name("TulmiStream")

    Events("onReady", "onPartial", "onFinal", "onError", "onClosed", "onInterrupted")

    // THE PHONE'S AUDIO FOR PLAN EASE'S LIVE CALL (src/sdui/voice/callRealtime.ts).
    // The live client runs its own voice-processing session; all this adds is the
    // loudspeaker, so the item card stays in view as it does on today's call, and
    // the one notice the call needs: something took the audio away.
    //
    //   prepare  nothing to do on iOS: voice processing is the session's own, and
    //            `aec` is Android's hook. Kept so both platforms take the same calls.
    //   begin    playAndRecord in voiceChat, speaker unless a headset is the route,
    //            re-applied when the route changes; interruptions reported.
    //   keep     back on the loudspeaker, if the call has slipped to the earpiece.
    //   end      the override dropped, the session handed back politely.
    Function("callAudio") { (op: String, options: [String: Any]) in
      switch op {
      case "prepare":
        break
      case "begin":
        self.callRoute?.end()
        let r = CallRoute { [weak self] in self?.sendEvent("onInterrupted", [:]) }
        self.callRoute = r
        r.begin()
      case "keep":
        self.callRoute?.keep()
      case "end":
        self.callRoute?.end()
        self.callRoute = nil
      default:
        break
      }
    }

    Function("start") { (options: [String: Any]) in
      let url = options["url"] as? String ?? ""
      let token = options["token"] as? String ?? "dev"
      let targetApp = options["targetApp"] as? String ?? "Generic"
      let language = options["language"] as? String ?? "auto"
      // The caller says whether this session also has to PLAY. Dictation does
      // not and keeps the narrower .record category; the spoken conversation
      // does, and a .record session cannot answer.
      let duplex = options["duplex"] as? Bool ?? false
      self.streamer?.cancel()
      let s = Streamer(duplex: duplex) { [weak self] name, payload in
        self?.sendEvent(name, payload)
      }
      self.streamer = s
      s.start(urlString: url, token: token, targetApp: targetApp, language: language)
    }

    Function("stop") {
      self.streamer?.finish()
    }

    Function("cancel") {
      self.streamer?.cancel()
      // A duplex streamer holds the audio session between turns, so leaving the
      // screen has to hand it back explicitly — otherwise the app keeps the
      // route to itself and whatever the user was playing stays silenced.
      self.streamer?.releaseSession()
      self.streamer = nil
    }

    OnDestroy {
      self.streamer?.cancel()
      self.streamer = nil
    }
  }
}

/// The actual capture + WebSocket plumbing. Mirrors the keyboard's TulmiStream,
/// but reports through an event closure instead of an enum callback.
private final class Streamer: NSObject {
  private let emit: (String, [String: Any]) -> Void
  /// True when this session also plays — see activateSession().
  private let duplex: Bool
  private let session = URLSession(configuration: .default)
  private var task: URLSessionWebSocketTask?

  private let engine = AVAudioEngine()
  private var converter: AVAudioConverter?
  private let targetFormat = AVAudioFormat(
    commonFormat: .pcmFormatInt16, sampleRate: 16000, channels: 1, interleaved: true
  )!
  private var tapInstalled = false

  /// Guards the object refs the realtime audio tap reads (task/converter) while
  /// the main thread frees them — reading an object reference mid-write is
  /// undefined in Swift and can over-release → use-after-free. Same pattern as
  /// FlowSessionManager; the tap holds it only for a two-pointer snapshot.
  private let avLock = NSLock()
  private func captureAV() -> (AVAudioConverter?, URLSessionWebSocketTask?) {
    avLock.lock(); defer { avLock.unlock() }; return (converter, task)
  }
  private func setTask(_ t: URLSessionWebSocketTask?) { avLock.lock(); task = t; avLock.unlock() }
  private func setConverter(_ c: AVAudioConverter?) { avLock.lock(); converter = c; avLock.unlock() }

  init(duplex: Bool, emit: @escaping (String, [String: Any]) -> Void) {
    self.duplex = duplex
    self.emit = emit
    super.init()
  }

  func start(urlString: String, token: String, targetApp: String, language: String) {
    guard let url = URL(string: urlString) else {
      emit("onError", ["code": "url", "message": "Bad server URL"])
      return
    }
    var req = URLRequest(url: url)
    req.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")
    let task = session.webSocketTask(with: req)
    setTask(task)
    task.resume()
    receiveLoop()

    let start: [String: Any] = [
      "type": "start",
      "token": token,
      "targetApp": targetApp,
      "language": language,
      "sampleRate": 16000,
      "encoding": "pcm_s16le",
      "channels": 1,
    ]
    if let data = try? JSONSerialization.data(withJSONObject: start),
       let str = String(data: data, encoding: .utf8) {
      task.send(.string(str)) { _ in }
    }

    startCapture()
  }

  func finish() {
    // Keep the socket open after "stop" so the engine's flushed tail + "done"
    // still arrive (cancelling here truncated the ending). Watchdog force-closes
    // if "done" never comes.
    stopCapture()
    guard let task = task else { emit("onClosed", [:]); return }
    task.send(.string("{\"type\":\"stop\"}")) { _ in }
    DispatchQueue.main.asyncAfter(deadline: .now() + 2.5) { [weak self] in
      guard let self = self, self.task != nil else { return }
      self.task?.cancel(with: .normalClosure, reason: nil)
      self.setTask(nil)
      self.emit("onClosed", [:])
    }
  }

  func cancel() {
    stopCapture()
    task?.cancel(with: .goingAway, reason: nil)
    setTask(nil)
    // A URLSession lives until invalidated, and each start makes a Streamer
    // (and a session). Nothing opens a task on a streamer after cancel.
    session.invalidateAndCancel()
  }

  private func startCapture() {
    if !activateSession() { return }
    let input = engine.inputNode
    let inputFormat = input.outputFormat(forBus: 0)
    // 0 Hz / 0 channels means no input route; installTap would raise an
    // Objective-C exception on it and take the app down.
    guard inputFormat.sampleRate > 0, inputFormat.channelCount > 0 else {
      stopCapture()
      emit("onError", ["code": "mic", "message": "Mic unavailable"])
      return
    }
    setConverter(AVAudioConverter(from: inputFormat, to: targetFormat))
    input.installTap(onBus: 0, bufferSize: 2048, format: inputFormat) { [weak self] buffer, _ in
      self?.sendBuffer(buffer, inputFormat: inputFormat)
    }
    tapInstalled = true
    engine.prepare()
    do {
      try engine.start()
    } catch {
      // Don't leak the tap + active audio session when the engine won't start.
      stopCapture()
      emit("onError", ["code": "mic", "message": "Mic start: \(error.localizedDescription)"])
    }
  }

  /// Take the audio session, and say what for.
  ///
  /// `.record` IS THE WRONG CATEGORY WHEN THE APP ALSO TALKS. A recording
  /// session cannot play, so on the spoken-conversation screen — which listens,
  /// then answers through the synthesiser, then listens again — the two fight
  /// over the same session every turn. The synthesiser holds it to speak, the
  /// next `setActive(true)` arrives while it is still letting go, and iOS
  /// answers "session activation failed". Which is what the screen showed.
  ///
  /// `.playAndRecord` is one session that serves both, so there is nothing to
  /// hand back and forth. `.defaultToSpeaker` because that category otherwise
  /// routes playback to the earpiece, and an assistant that can only be heard
  /// by holding the phone to your head is not one anybody would use.
  ///
  /// Dictation keeps `.record`: it is the narrower permission, it never plays
  /// anything, and changing the category under it would change the input path
  /// for the feature that matters most.
  private func activateSession() -> Bool {
    let audio = AVAudioSession.sharedInstance()
    let category: AVAudioSession.Category = duplex ? .playAndRecord : .record
    let options: AVAudioSession.CategoryOptions =
      duplex ? [.defaultToSpeaker, .allowBluetooth, .allowBluetoothA2DP] : []
    do {
      try audio.setCategory(category, mode: .default, options: options)
      try audio.setActive(true)
      return true
    } catch {
      // ONE RETRY, because the usual cause is a race rather than a refusal:
      // whatever held the session a moment ago is still releasing it, and by
      // the time a person could read an error it would have worked. Failing
      // twice is a real failure and is reported as one.
      Thread.sleep(forTimeInterval: 0.12)
      do {
        try audio.setCategory(category, mode: .default, options: options)
        try audio.setActive(true)
        return true
      } catch {
        emit("onError", ["code": "mic", "message": "Audio session: \(error.localizedDescription)"])
        return false
      }
    }
  }

  private func stopCapture() {
    if tapInstalled {
      engine.inputNode.removeTap(onBus: 0)
      tapInstalled = false
    }
    if engine.isRunning { engine.stop() }
    // HOLD THE SESSION IN DUPLEX. The conversation stops the mic between every
    // turn so it does not transcribe its own reply, and dropping the session
    // there means the synthesiser has to take it and give it back on each one —
    // which is the handover that fails. Keeping it means the turn is just a tap
    // being removed.
    //
    // Dictation still releases it, and does so politely: without
    // notifyOthersOnDeactivation whatever was playing before is left paused.
    if !duplex {
      try? AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation)
    }
  }

  /// Release the session for good. Only the conversation needs this, because
  /// only the conversation holds on between turns.
  func releaseSession() {
    try? AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation)
  }

  private func sendBuffer(_ buffer: AVAudioPCMBuffer, inputFormat: AVAudioFormat) {
    // Snapshot the object refs under the lock so main can't free them mid-use.
    let (snapConv, snapTask) = captureAV()
    guard let converter = snapConv, let task = snapTask else { return }
    let ratio = targetFormat.sampleRate / inputFormat.sampleRate
    let capacity = AVAudioFrameCount(Double(buffer.frameLength) * ratio + 1024)
    guard let out = AVAudioPCMBuffer(pcmFormat: targetFormat, frameCapacity: capacity) else { return }
    var fed = false
    var err: NSError?
    let status = converter.convert(to: out, error: &err) { _, outStatus in
      if fed {
        outStatus.pointee = .noDataNow
        return nil
      }
      fed = true
      outStatus.pointee = .haveData
      return buffer
    }
    guard status != .error, out.frameLength > 0, let ch = out.int16ChannelData else { return }
    let data = Data(bytes: ch[0], count: Int(out.frameLength) * MemoryLayout<Int16>.size)
    task.send(.data(data)) { _ in }
  }

  private func receiveLoop() {
    task?.receive { [weak self] result in
      guard let self = self else { return }
      switch result {
      case .failure:
        self.emit("onClosed", [:])
      case .success(let message):
        switch message {
        case .string(let text): self.handleMessage(text)
        case .data(let data): self.handleMessage(String(data: data, encoding: .utf8) ?? "")
        @unknown default: break
        }
        self.receiveLoop()
      }
    }
  }

  private func handleMessage(_ text: String) {
    guard
      let data = text.data(using: .utf8),
      let json = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
      let type = json["type"] as? String
    else { return }
    switch type {
    case "ready": emit("onReady", [:])
    case "partial": emit("onPartial", ["text": json["text"] as? String ?? ""])
    case "final": emit("onFinal", ["text": json["text"] as? String ?? ""])
    // "done" is the terminal marker, not a transcript — no text to insert.
    case "done": emit("onClosed", [:])
    // The server's `code` goes with its message, so JS can tell the server's
    // sentence from this module's own notes above (the "code" of each one says
    // it came from the device). See classify() in index.ts.
    case "error":
      var payload: [String: Any] = ["message": json["message"] as? String ?? "stream error"]
      if let code = json["code"] as? String, !code.isEmpty { payload["code"] = code }
      emit("onError", payload)
    default: break
    }
  }
}

/// THE AUDIO ROUTE FOR A LIVE CALL, and the one notice the call needs.
///
/// The live client (react-native-webrtc) takes the session itself and runs iOS's
/// own voice processing in it, which is where the echo cancellation comes from —
/// so this does not fight it for the category. What it adds is the two things
/// the client does not do:
///
///   * the LOUDSPEAKER. `.playAndRecord` otherwise routes playback to the
///     earpiece, and a call you can only hear with the phone against your head
///     is not the call Nudj makes: the item card has to stay in view. A
///     wired or Bluetooth headset keeps the route it has — someone wearing one
///     chose it. The override is re-applied when the route changes under us
///     (the client setting its own category counts as a change).
///
///   * INTERRUPTIONS. A cellular call, Siri, an alarm: the call stops its live
///     part and waits for a tap, the same as the app going to the background
///     (src/sdui/voice/callRealtime.ts). Without this the microphone would come
///     back to a session nobody is listening to.
private final class CallRoute: NSObject {
  private let interrupted: () -> Void
  private var observing = false

  init(interrupted: @escaping () -> Void) {
    self.interrupted = interrupted
    super.init()
  }

  func begin() {
    let audio = AVAudioSession.sharedInstance()
    do {
      try audio.setCategory(
        .playAndRecord, mode: .voiceChat,
        options: [.defaultToSpeaker, .allowBluetooth, .allowBluetoothA2DP]
      )
      try audio.setActive(true)
    } catch {
      // The client takes the session for itself a moment later anyway; the route
      // below is the part that matters, and it is tried regardless.
      NSLog("TulmiStream callAudio begin: %@", error.localizedDescription)
    }
    toSpeaker()
    if !observing {
      observing = true
      let c = NotificationCenter.default
      c.addObserver(
        self, selector: #selector(routeChanged(_:)),
        name: AVAudioSession.routeChangeNotification, object: nil
      )
      c.addObserver(
        self, selector: #selector(wasInterrupted(_:)),
        name: AVAudioSession.interruptionNotification, object: nil
      )
    }
  }

  func end() {
    if observing {
      observing = false
      NotificationCenter.default.removeObserver(self)
    }
    let audio = AVAudioSession.sharedInstance()
    try? audio.overrideOutputAudioPort(AVAudioSession.PortOverride.none)
    // Politely: without notifyOthersOnDeactivation whatever was playing before
    // the call is left paused.
    try? audio.setActive(false, options: .notifyOthersOnDeactivation)
  }

  /// A headset is the person's own choice of route; the speaker is for everyone else.
  private func onHeadset() -> Bool {
    let wired: Set<AVAudioSession.Port> = [
      .headphones, .headsetMic, .bluetoothHFP, .bluetoothA2DP, .bluetoothLE, .usbAudio, .carAudio,
    ]
    return AVAudioSession.sharedInstance().currentRoute.outputs.contains { wired.contains($0.portType) }
  }

  private func toSpeaker() {
    guard !onHeadset() else { return }
    try? AVAudioSession.sharedInstance().overrideOutputAudioPort(.speaker)
  }

  /// The override lasts only until the phone next changes the route, so a call
  /// can land in the earpiece at any moment. One that is not there is left alone.
  func keep() {
    let outs = AVAudioSession.sharedInstance().currentRoute.outputs
    if outs.contains(where: { $0.portType == .builtInReceiver }) { toSpeaker() }
  }

  @objc private func routeChanged(_ note: Notification) {
    let raw = note.userInfo?[AVAudioSessionRouteChangeReasonKey] as? UInt ?? 0
    guard let reason = AVAudioSession.RouteChangeReason(rawValue: raw) else { return }
    // A category change is the live client setting up its own session: the
    // override goes with it, so it is put back. A headset plugged in or out is
    // handled by onHeadset() on the next pass.
    switch reason {
    case .categoryChange, .override, .oldDeviceUnavailable, .newDeviceAvailable:
      toSpeaker()
    default:
      // Any other change (the route set up anew, a wake from sleep) drops the
      // override as well.
      keep()
    }
  }

  @objc private func wasInterrupted(_ note: Notification) {
    let raw = note.userInfo?[AVAudioSessionInterruptionTypeKey] as? UInt ?? 0
    guard AVAudioSession.InterruptionType(rawValue: raw) == .began else { return }
    interrupted()
  }
}
