import UIKit
import AVFoundation
import CryptoKit

/// Tulmi keyboard (iOS custom keyboard extension).
///
/// A native-feel QWERTY mirroring Apple's keyboard, with a Wispr-style top bar:
///   🎙️ mic (Tailzu mark) → record → POST /v1/transcribe-clean → insert text
///   ✨ refine (auto, after dictation) → POST /v1/refine
///
/// Native-feel engine (ships in the binary; not server-tunable):
///   • press-down highlight + selection haptic
///   • key-pop callout balloon on letter keys
///   • delete auto-repeat (0.5s initial / 0.1s interval)
///   • shift one-shot / caps-lock (double-tap) + auto-capitalization
///   • 123 / #+= number & symbol pages, double-space → ". "
///
/// Both special keys (network + microphone) require "Allow Full Access".
class KeyboardViewController: UIInputViewController, AVAudioRecorderDelegate {

  // Layout / state
  private enum KeyPage { case letters, numbers, symbols }
  private enum ShiftState { case off, oneShot, locked }
  private var page: KeyPage = .letters
  private var shiftState: ShiftState = .oneShot   // auto-cap at field start

  private var letterButtons: [UIButton] = []      // case-toggled keys (letters page only)
  private var allKeys: [UIButton] = []            // themable keys currently on screen
  private var bottomKeys: [UIButton] = []         // persistent bottom-row themable keys
  private var keyRowStacks: [UIStackView] = []    // the 3 rebuilt rows (per page)
  private var mainStack: UIStackView!  // nil-safe after SDUI takeover (see loadAndApplyConfig)

  private let statusLabel = UILabel()
  private var micButton: UIButton!
  private var tonePill: UIButton!
  private var returnButton: UIButton?
  private var shiftButton: UIButton?
  private var pageToggleButton: UIButton?         // bottom-left 123 / ABC
  private var undoButton: UIButton!               // top-bar undo — reverts the last insert
  // The hand-built (non-SDUI) fallback's tone pill. Read when it is built —
  // the knobs hold the last config fetched.
  private lazy var currentTone: String = knobString("kb.legacy.defaultTone", "Formal")
  private var tones: [String] {
    knobStrings("kb.legacy.tones", ["Formal", "Casual", "Very Casual", "Excited"])
  }

  // Last insert tracking for the top-bar UNDO. Whenever we insert cleaned voice
  // text, refined text, or a paste, we record what we inserted here so a single
  // undo tap can delete exactly that string. `lastRawTranscript` (if set) is
  // re-inserted in its place — used by refine to revert to the pre-refine text.
  private var lastInserted: String?
  private var lastRawTranscript: String?

  // Native-feel key press haptic (KeyboardKit standard = selectionChanged on tap).
  // Requires "Allow Full Access"; UISelectionFeedbackGenerator is silent without it.
  private let selectionHaptic = UISelectionFeedbackGenerator()

  // Press-down highlight: remember each key's base color so we can restore it.
  private var pressRestore: [UIButton: UIColor] = [:]
  // Key-pop callout balloon (lazily created, reused).
  private var calloutLabel: UILabel?
  // Delete auto-repeat timer.
  private var deleteTimer: Timer?
  // Double-tap timing for shift / double-space.
  private var lastShiftTapTime: TimeInterval = 0
  private var lastSpaceTime: TimeInterval = 0

  // Server-driven config (theme/labels/flags); nil until fetched/cached.
  private var kbConfig: TulmiBackend.KbConfig?

  // SDUI (server-driven UI) renderer. Non-nil when `features.sdui == true` and
  // the fetched config carries a `root` KeyboardNode tree — in that case the
  // hand-built UI below is torn down and the renderer owns the keyboard view.
  // When nil, the hand-built path stays as the fallback.
  private var sduiRenderer: SDUIRenderer?

  // Microphone / dictation state (file-based, one-shot).
  private var audioRecorder: AVAudioRecorder?
  private var recordingURL: URL?
  private var isRecording = false

  // Personality quick-swap row above the keys — tap = switch, long-press =
  // tone popover. Content flows from the keyboard config's
  // kb.personality.pinned flag. See TulmiPersonalityRow.swift.
  private let personalityRow = TulmiPersonalityRow()

  // Mic handoff: kept as a fallback for hosts that refuse in-extension
  // recording. Default path is now local (see micTapped) — my earlier
  // "iOS blocks recording" refactor was wrong; Wispr Flow, Grammarly, etc.
  // all record in-extension with Full Access on.
  private lazy var handoff: TulmiHandoff = {
    let h = TulmiHandoff()
    h.onResult = { [weak self] text, cancelled in
      guard let self = self else { return }
      self.isHandoffActive = false
      self.micButton.setImage(self.brandMarkImage(), for: .normal)
      // Never let a conversational refusal ("I didn't catch that") reach the
      // field — drop it to nothing, same guard the streaming path uses.
      if cancelled || text.isEmpty || self.looksLikeFiller(text) {
        self.setStatus("")
        return
      }
      self.textDocumentProxy.insertText(text)
      self.lastInserted = text
      self.lastRawTranscript = nil
      self.setStatus("")
    }
    return h
  }()
  private var isHandoffActive = false

  // Flow Session (background-audio mic — kb.mic.mode="flow"). The app holds the
  // mic alive in the background; this coordinator drives each dictation and
  // receives live transcripts over Darwin + the App Group. See TulmiFlow.
  private lazy var flow: TulmiFlow = {
    let f = TulmiFlow()
    f.onTranscript = { [weak self] text, isFinal in
      guard let self = self else { return }
      // The final ALWAYS commits (that's the after-stop text). Interim partials
      // only paint the field live when kb.mic.liveText is on — backend flips it
      // without a rebuild. Off → the field stays put until you stop, then the
      // final lands in one shot.
      if isFinal { self.commitFinal(text) }
      else if self.micLiveText { self.replacePartial(with: text) }
    }
    f.onDrained = { [weak self] in self?.dictationDrained() }
    f.onLevel = { [weak self] level in
      // The ring moves with the voice. Only while this keyboard is the one
      // dictating — a level that lands after stop must not wake a still mark.
      guard let self = self, self.flowRecording else { return }
      self.sduiRenderer?.reflectMicLevel(CGFloat(level))
    }
    f.onEnded = { [weak self] in
      guard let self = self else { return }
      // Session expired / turned off — reset the mic UI. The button flips back
      // to "Start Flow"; the next tap re-opens the app to arm a fresh session.
      self.flowRecording = false
      self.sduiRenderer?.reflectMicLevel(0)
      self.pendingPartial = ""
      self.sduiRenderer?.reflectDictating(false)
      self.refreshFlowButton()
    }
    return f
  }()
  private var flowRecording = false

  // Mic surface (TulmiMicSurface.swift): record in the keyboard through a hidden web
  // view instead of opening the app. Only used when the server sets
  // `kb.mic.route` = "page"; any failure sets `micSurfaceFailed` and the keyboard goes
  // back to opening the app until it is reloaded.
  private var micSurface: TulmiMicSurface?
  private var micSurfaceFailed = false
  private var micSurfaceStarting = false
  private var micSurfaceRecording = false
  private var micSurfaceUploading = false
  private var micSurfaceBusy: Bool { micSurfaceStarting || micSurfaceRecording || micSurfaceUploading }
  // Bumped on each dictation start / abandon so a stale dead-app watchdog can
  // tell whether it still refers to the current dictation.
  private var flowDictationToken = 0

  // Live (streaming) dictation state.
  private var stream: TulmiStream?
  private var isStreaming = false
  // Set synchronously the instant a stream start begins, BEFORE the async mic
  // permission round-trip — so a double-tap can't spawn two TulmiStreams (the
  // second would orphan the first's engine + tap + socket). Cleared once the
  // stream actually starts, or on any bail.
  private var isStartingStream = false
  // Same synchronous guard for the file-based record path: set the instant a
  // record start begins, BEFORE the async mic-permission round-trip, so a
  // double-tap can't spawn two AVAudioRecorders (the second would orphan the
  // first's mic/engine). Cleared once recording begins, or on any bail.
  private var isStartingRecording = false
  private var pendingPartial = "" // partial text currently shown in the field
  private var dictatedSomething = false // a final landed this session → auto-refine on close
  /// Everything committed during THIS dictation, so the refine pass can rewrite
  /// exactly what was spoken and nothing else. Refining the whole field would
  /// edit words the user typed by hand and never asked us to touch.
  private var flowDictatedText = ""
  /// Invalidates an in-flight tail wait when a new dictation starts.
  private var flowTailToken = 0
  /// Stopped, and waiting for the last words (awaitDictationTail).
  private var flowTailWaits = false
  /// The longest the app gets to read words on the phone when there is no internet (awaitDictationTail).
  private var flowReadingUntil = Date.distantPast

  // QWERTY letter rows.
  private let rows: [[String]] = [
    ["q", "w", "e", "r", "t", "y", "u", "i", "o", "p"],
    ["a", "s", "d", "f", "g", "h", "j", "k", "l"],
    ["z", "x", "c", "v", "b", "n", "m"],
  ]

  // Number / symbol pages (Apple layout). Row 3 here is punctuation only — the
  // leading toggle key and trailing delete are added by rebuildKeyArea().
  private let numberRows: [[String]] = [
    ["1", "2", "3", "4", "5", "6", "7", "8", "9", "0"],
    ["-", "/", ":", ";", "(", ")", "$", "&", "@", "\""],
    [".", ",", "?", "!", "'"],
  ]
  private let symbolRows: [[String]] = [
    ["[", "]", "{", "}", "#", "%", "^", "*", "+", "="],
    ["_", "\\", "|", "~", "<", ">", "€", "£", "¥", "•"],
    [".", ",", "?", "!", "'"],
  ]

  override func didReceiveMemoryWarning() {
    super.didReceiveMemoryWarning()
    // A keyboard extension lives under a ~48-60MB jetsam ceiling; a rising
    // count here is the early warning before users start seeing the keyboard
    // vanish mid-sentence.
    KeyboardTelemetry.bump(.memoryWarnings)
    // Counting it was all this did. The largest thing the extension holds is
    // decoded image data, and it was held for the life of the process — so the
    // one moment iOS asks for memory back was the one moment nothing gave any.
    // The disk cache survives, so every purged image redraws from disk.
    TulmiImageLoader.purgeMemory()
    // The memoized UIFonts go too — they are cheap to work out again, and
    // this is what KBFonts.forget is for.
    KBFonts.forget()
    // And anything that only exists while open: a sheet, a tray, the balloon.
    sduiRenderer?.releaseTransientViews()
  }

  /// default-config.json in the extension bundle: the backend's keyboard
  /// config for a signed-out phone, re-exported before each store build.
  static func bundledConfig() -> Data? {
    guard let url = Bundle(for: KeyboardViewController.self).url(forResource: "default-config", withExtension: "json")
    else { return nil }
    return try? Data(contentsOf: url)
  }

  override func viewDidLoad() {
    super.viewDidLoad()
    KeyboardTelemetry.bump(.coldStarts)
    // See preferredScreenEdgesDeferringSystemGestures; asked again on appear.
    setNeedsUpdateOfScreenEdgesDeferringSystemGestures()
    // Do NOT paint an opaque background on the extension view. Native iOS
    // keyboards leave the inputView transparent and let the theme's
    // backgroundEffect (a UIVisualEffectView blur) do all the frosting — that's
    // why native keys look like they're floating on frosted glass instead of
    // sitting on a solid slab. Any opaque paint here defeats the blur.
    view.backgroundColor = .clear
    recoverFromCrashedConfig()
    writeKeyboardStatus()
    loadDictionary()
    loadSupplementaryLexicon()
    // Cold-start fast path: with a cached SDUI config, mount SDUI directly and
    // never build the legacy keyboard at all. The old order (buildKeyboard →
    // loadAndApplyConfig → SDUI teardown) constructed ~40 buttons + a full
    // Auto Layout pass on the main thread at every extension launch, purely to
    // throw them away — the single biggest avoidable cost on the keyboard's
    // appear latency. The legacy build remains the no-cache / no-SDUI fallback.
    // The last config fetched, else the server's own config as shipped inside
    // the extension (default-config.json, exported by the backend), so even
    // the very first open draws the server's keyboard, not the hand-built one.
    // THE KEYBOARD ALWAYS OPENS AS ITSELF. A cached config that cannot draw it
    // — a truncated body, a portal's HTML page answered with a 200, a value of
    // the wrong type — is dropped and the config shipped inside the extension
    // draws instead. Before, the cache was taken as it was, and one bad fetch
    // put the old hand-built keyboard on screen until the next good one.
    var startup: Data?
    if let cached = UserDefaults.standard.data(forKey: "tulmi_kb_config") {
      if Self.drawsKeyboard(cached) { startup = cached }
      else { UserDefaults.standard.removeObject(forKey: "tulmi_kb_config") }
    }
    let fromCache = startup != nil
    if startup == nil, let bundled = Self.bundledConfig(), Self.drawsKeyboard(bundled) { startup = bundled }
    if let data = startup {
      // A cached config has to prove itself on every open: if the keyboard
      // dies with it on screen, the next open forgets it (see the guard below).
      if fromCache { markConfigApplying("cache") }
      // The dictation/flow paths mutate these implicitly-unwrapped hand-built
      // controls unconditionally (they've always existed before). Give them
      // detached placeholders — never added to a superview — so every such
      // mutation is a harmless no-op instead of a nil crash. The SDUI tree
      // renders its own mic/tone keys.
      micButton = UIButton(type: .system)
      tonePill = UIButton(type: .system)
      undoButton = UIButton(type: .system)
      if let cfg = TulmiBackend.parseConfig(data) { applyConfig(cfg) }  // flags (mic mode, height…)
      applySDUIIfAvailable(data)
      fetchRemoteConfig()
    } else {
      buildKeyboard()
      loadAndApplyConfig()
    }
  }

  /// iOS-provided lexicon (contact names, Settings → Text Replacement). Merged
  /// as a SECOND lookup behind the user's own Tailzu dictionary — never
  /// overriding it — and consumed by hostExpansion(for:) at word boundaries.
  private var lexiconExpansions: [String: String] = [:]
  private func loadSupplementaryLexicon() {
    requestSupplementaryLexicon { [weak self] lexicon in
      var map: [String: String] = [:]
      for entry in lexicon.entries {
        let trigger = entry.userInput.lowercased()
        guard !trigger.isEmpty, trigger != entry.documentText.lowercased() else { continue }
        map[trigger] = entry.documentText
      }
      DispatchQueue.main.async { self?.lexiconExpansions = map }
    }
  }

  /// THE SYSTEM'S EDGE GESTURES MUST NOT HOLD OUR TOUCHES BACK.
  ///
  /// The window a keyboard lives in carries the system's own gesture gates —
  /// the screen-edge swipes and the home indicator. They delay `touchesBegan`
  /// for any touch near the left, right or bottom edge until they have ruled
  /// themselves out, and often cancel a quick tap outright: q, a, z, p, l,
  /// shift, delete and the whole bottom row felt late or dropped, which is
  /// what the plane's "rescue" heuristics were patching after the fact.
  /// Every serious third-party keyboard turns the delay off here.
  override func viewDidAppear(_ animated: Bool) {
    super.viewDidAppear(animated)
    releaseSystemGestureDelays()
    // How much memory this open costs, in bands (KeyboardTelemetry). After the
    // tree is built and on screen, which is the most it holds at rest.
    KeyboardTelemetry.sampleMemory()
  }

  /// AND THE SYSTEM IS ASKED NOT TO CLAIM THE EDGES FIRST.
  ///
  /// Releasing the delay above lets our touches through at once; this tells
  /// the system to give the edges to us before its own swipes, so a tap on q,
  /// p or the bottom row is not held while it decides. Asked again whenever
  /// the keyboard appears, because the answer is only read when asked.
  override var preferredScreenEdgesDeferringSystemGestures: UIRectEdge {
    knobBool("kb.touch.deferSystemEdges", true) ? .all : []
  }

  /// Recognizers whose delays were already released, so a layout pass does
  /// not walk the hierarchy for nothing.
  private var releasedGestureGates = Set<ObjectIdentifier>()

  /// Every recognizer ABOVE our view, up to and including the window: the
  /// system's gesture gates sit on the window, but a host can put its own on
  /// any view in between, and each one held our touches the same way. Both
  /// ends of the touch are released (space and return type on the lift), and
  /// an edge-pan in that chain is switched off. Our own recognizers, below
  /// `view`, are never touched.
  private func releaseSystemGestureDelays() {
    guard knobBool("kb.touch.releaseSystemGestures", true) else { return }
    let ends = knobBool("kb.touch.releaseSystemGestures.ended", true)
    let edgePans = knobBool("kb.touch.disableEdgePans", true)
    var v = view.superview
    while let cur = v {
      for g in cur.gestureRecognizers ?? [] where !releasedGestureGates.contains(ObjectIdentifier(g)) {
        releasedGestureGates.insert(ObjectIdentifier(g))
        g.delaysTouchesBegan = false
        if ends { g.delaysTouchesEnded = false }
        if edgePans, g is UIScreenEdgePanGestureRecognizer { g.isEnabled = false }
      }
      v = cur.superview
    }
  }

  override func viewDidLayoutSubviews() {
    super.viewDidLayoutSubviews()
    // The window (and whatever the host adds) can arrive after viewDidAppear
    // on a slow open; the set above makes this a no-op once they are done.
    releaseSystemGestureDelays()
  }

  override func viewWillAppear(_ animated: Bool) {
    super.viewWillAppear(animated)
    setNeedsUpdateOfScreenEdgesDeferringSystemGestures()
    releaseSystemGestureDelays()
    writeKeyboardStatus()
    loadDictionary() // pick up edits made in the app
    // Re-assert the explicit height: the constraint installed at viewDidLoad
    // predates the window, and if the system's own sizing won that first
    // pass the 999-priority constant never re-engaged.
    applyKeyboardHeight()
    // Re-pull the server config on every appearance (throttled) so a backend
    // deploy lands the next time the keyboard shows — without recreating the
    // extension process or shipping a new build.
    fetchRemoteConfig()
    // Reflect the Flow Session state each time the keyboard reappears — so after
    // the user arms in the app and swipes back, the button flips from "Start
    // Flow" to the live mic without needing another config fetch. No-op unless
    // kb.mic.mode="flow".
    refreshFlowButton()
  }

  /// System appearance flipped (Settings → dark mode toggle, or the user's
  /// automatic-appearance schedule). Route to the SDUI renderer so it picks
  /// the right theme palette + re-renders. No-op when the hand-built path
  /// is active.
  override func traitCollectionDidChange(_ previousTraitCollection: UITraitCollection?) {
    super.traitCollectionDidChange(previousTraitCollection)
    if traitCollection.userInterfaceStyle != previousTraitCollection?.userInterfaceStyle {
      sduiRenderer?.appearanceDidChange()
    }
  }

  /// Publish the keyboard's live state to the shared App Group so the main app
  /// can detect that the keyboard is enabled and whether Full Access is granted
  /// (used to gate the onboarding "you're all set" step). Written every time the
  /// keyboard runs; the presence of a recent timestamp means it's enabled.
  private func writeKeyboardStatus() {
    let d = UserDefaults(suiteName: "group.com.tulmi.app")
    d?.set(hasFullAccess, forKey: "tulmi.kb.fullAccess")
    d?.set(Date().timeIntervalSince1970 * 1000, forKey: "tulmi.kb.lastActive")
    // Reflect to the SDUI renderer so visibleIf conditions gated on
    // state.hasFullAccess update on Full Access flips.
    sduiRenderer?.reflectHasFullAccess(hasFullAccess)
  }

  // MARK: - Text-expansion dictionary (trigger → replacement, from the app)

  /// trigger (lowercased) → replacement. Loaded from the shared App Group, which
  /// the app writes when the user edits their Dictionary on Home.
  private var expansions: [String: String] = [:]

  private func loadDictionary() {
    // Read + parse off the main thread so a large dictionary can't hitch
    // viewDidLoad / viewWillAppear (this ran synchronously on the hot path
    // before). `expansions` is only ever assigned on the main thread, so
    // expandLastWord() — which reads it on main — never races the parse.
    DispatchQueue.global(qos: .userInitiated).async { [weak self] in
      guard let json = UserDefaults(suiteName: "group.com.tulmi.app")?.string(forKey: "tulmi.dictionary"),
            let data = json.data(using: .utf8),
            let arr = try? JSONSerialization.jsonObject(with: data) as? [[String: Any]] else { return }
      var map: [String: String] = [:]
      for e in arr {
        if let w = e["word"] as? String, let r = e["replacement"] as? String, !w.isEmpty {
          map[w.lowercased()] = r
        }
      }
      DispatchQueue.main.async { self?.expansions = map }
    }
  }

  /// If the word right before the cursor is a trigger, replace it. Returns true
  /// when an expansion happened.
  private func expandLastWord() -> Bool {
    guard !expansions.isEmpty else { return false }
    let before = textDocumentProxy.documentContextBeforeInput ?? ""
    var word = ""
    for ch in before.reversed() {
      if ch == " " || ch == "\n" || ch == "\t" { break }
      word.insert(ch, at: word.startIndex)
    }
    guard !word.isEmpty, let repl = expansions[word.lowercased()] else { return false }
    for _ in 0..<word.count { textDocumentProxy.deleteBackward() }
    textDocumentProxy.insertText(repl)
    if hasFullAccess { selectionHaptic.selectionChanged() }
    return true
  }

  // MARK: - Server-driven config (theme/labels/flags), cached for offline

  // CRASH GUARD. The keyboard applies its cached config before it fetches a new
  // one, so a config that crashes it — a console value the renderer cannot
  // take — would crash every open and never let the fixed config arrive.
  // While a config has not yet survived a session, a marker says which one is
  // on trial; a clean close (or 20 s up) clears it. Found at launch, it means
  // the last open died with that config: a cached one is dropped (the shipped
  // config draws and a fresh one is fetched), a fetched one is discarded, and
  // one that fails twice is skipped until the server sends different bytes.
  private static let applyingKey = "tulmi_kb_config_applying"
  private static let pendingConfigKey = "tulmi_kb_config_pending"
  private static let suspectKey = "tulmi_kb_config_suspect"
  private static let badKey = "tulmi_kb_config_bad"
  /// A SKINNED config that died once: the next death on the same bytes puts
  /// that sha into plain mode rather than condemning the config.
  private static let skinSuspectKey = "tulmi_kb_skin_suspect"
  /// The config sha that draws WITHOUT faces, presses, fontFamily or art.
  private static let plainKey = "tulmi_kb_skin_plain"

  private static func digest(_ data: Data) -> String {
    SHA256.hash(data: data).map { String(format: "%02x", $0) }.joined()
  }

  /// Does this config draw the keyboard: it decodes, and it is a tree.
  static func drawsKeyboard(_ data: Data) -> Bool {
    guard let kb = SDUIRenderer.decodeConfig(data) else { return false }
    return kb.features?.sdui == true && kb.root != nil
  }

  private static func isBadConfig(_ data: Data) -> Bool {
    UserDefaults.standard.string(forKey: badKey) == digest(data)
  }

  private func recoverFromCrashedConfig() {
    let d = UserDefaults.standard
    guard let what = d.string(forKey: Self.applyingKey) else { return }
    d.removeObject(forKey: Self.applyingKey)
    let culprit = what == "fetched" ? d.data(forKey: Self.pendingConfigKey) : d.data(forKey: "tulmi_kb_config")
    d.removeObject(forKey: Self.pendingConfigKey)
    if what != "fetched" { d.removeObject(forKey: "tulmi_kb_config") }
    guard let bytes = culprit else { return }
    // One strike could be the system killing the extension for its own
    // reasons; two in a row with the same bytes is the config.
    let hash = Self.digest(bytes)
    // A SKINNED CONFIG GETS THE SKIN TAKEN AWAY FIRST. Faces, press effects,
    // hooked fonts and art are the new things in this build and the likely
    // cause of a death — most of all a memory death once art and animated
    // keys have built up, which is why the trial is cleared on a clean
    // finish and not on a timer. So the first two strikes switch this sha to
    // plain mode (the tree and the colours stay: those are today's features,
    // and they have never taken the keyboard down) and tell the server, with
    // X-Tulmi-Keyboard-Bad, to send the unskinned tree. Only if it keeps
    // dying after that does the config itself take the two strikes below and
    // the keyboard fall back to the bundled snapshot.
    if let skin = KBSkin.parse(bytes), d.string(forKey: Self.plainKey) != hash {
      if d.string(forKey: Self.skinSuspectKey) == hash {
        d.set(hash, forKey: Self.plainKey)
        KBSkin.markBadSkin(skin.id)
        d.removeObject(forKey: Self.skinSuspectKey)
        NSLog("[Tailzu][kb] skin %@ is in plain mode after two strikes", skin.id)
      } else {
        d.set(hash, forKey: Self.skinSuspectKey)
      }
      // The bytes are kept: a plain-mode config still draws the keyboard.
      if what != "fetched" { d.set(bytes, forKey: "tulmi_kb_config") }
      return
    }
    if d.string(forKey: Self.suspectKey) == hash {
      d.set(hash, forKey: Self.badKey)
      d.removeObject(forKey: Self.suspectKey)
    } else {
      d.set(hash, forKey: Self.suspectKey)
    }
    NSLog("[Tailzu][kb] recovered from a crash with the %@ config", what)
  }

  private func markConfigApplying(_ what: String) {
    let d = UserDefaults.standard
    // A fetched config on trial outranks the cached one it replaces.
    if d.string(forKey: Self.applyingKey) == "fetched", what == "cache" { return }
    d.set(what, forKey: Self.applyingKey)
    // NO TIMER. The trial used to end 20 seconds after a config was applied,
    // which meant the guard only ever caught a death in the first 20 seconds
    // — a parse or a first layout. The deaths that matter now come LATER:
    // memory deaths, once art and animated keys have built up over a long
    // message. The trial now ends only on a clean finish
    // (viewDidDisappear), so a session that ends by being killed is counted.
  }

  /// The config on trial ran a session without taking the keyboard down.
  private func configSurvived() {
    let d = UserDefaults.standard
    guard let what = d.string(forKey: Self.applyingKey) else { return }
    d.removeObject(forKey: Self.applyingKey)
    d.removeObject(forKey: Self.suspectKey)
    // The SKIN strike goes with it. Both guards mean "twice IN A ROW": a
    // skinned config that died once and then ran a whole clean session is
    // not on its second strike any more. Leaving this set made the strike
    // immortal — one kill today and an unrelated one weeks later put the
    // skin into plain mode for good and sent the Bad header for ever.
    d.removeObject(forKey: Self.skinSuspectKey)
    // A skin that ran a clean session is not the bad skin, whatever an
    // older sha of the same id once did. (The server answers the Bad header
    // with the unskinned tree, so this only fires when it has stopped doing
    // so; the age check in KBSkin.badSkinId is what normally lets go.)
    if let live = KBSkin.current, live.id == KBSkin.badSkinId, !KBSkin.plainMode {
      KBSkin.clearBadSkin()
    }
    if what == "fetched", let pending = d.data(forKey: Self.pendingConfigKey) {
      d.set(pending, forKey: "tulmi_kb_config")
    }
    d.removeObject(forKey: Self.pendingConfigKey)
  }

  /// THE SKIN BLOCK, AND THE ONE BATCH OF FETCHES.
  ///
  /// Called with every config the keyboard applies, cached or fresh. It reads
  /// the skin's id, sha, budget and manifest; decides whether this sha draws
  /// in plain mode (the guard above); registers the fonts bundled in this
  /// extension; and kicks off the single batch that fetches every art file
  /// and hooked font the manifest lists.
  ///
  /// That batch is the ONLY time this keyboard fetches a picture. Nothing is
  /// fetched on a key press or a layout switch, so no request can ever be
  /// tied to a keystroke, even when the art differs per key. A file that is
  /// not there yet means the flat colour for this session.
  private func adoptSkin(_ data: Data) {
    KBFonts.registerBundled()
    // NO FULL ACCESS, NO SKIN. The cached config lives in the extension's
    // own defaults, which need no Full Access — so without it a skin
    // received earlier went on drawing faces, press effects and hooked
    // fonts. The spec (§1.6/§8) says: no Full Access, looks and types
    // exactly like today. Plain mode is exactly that — the tree and the
    // colours stay, face/press/fontFamily/art are ignored — and it skips
    // the prefetch, which could not reach the network anyway.
    let plain = !hasFullAccess
      || UserDefaults.standard.string(forKey: Self.plainKey) == Self.digest(data)
    KBSkin.adopt(configJSON: data, plain: plain)
  }

  private func loadAndApplyConfig() {
    if let data = UserDefaults.standard.data(forKey: "tulmi_kb_config") {
      markConfigApplying("cache")
      if let cfg = TulmiBackend.parseConfig(data) { applyConfig(cfg) }
      applySDUIIfAvailable(data)
    }
    fetchRemoteConfig()
  }

  // Timestamp of the last remote config fetch — throttles the per-appearance
  // refetch so a launch (viewDidLoad + viewWillAppear both firing) doesn't
  // double-fetch, while still picking up a backend deploy on a later appearance.
  private var lastConfigFetchAt: TimeInterval = 0

  /// Fetch the latest keyboard config and apply it LIVE. Called on load AND on
  /// every keyboard appearance (throttled 3s), so a backend deploy + cache bump
  /// lands the next time the keyboard shows — no extension-process recreation and
  /// no app rebuild. Only overwrites the cache on a genuine success (TulmiBackend
  /// now rejects non-2xx), so an expired-token 401 can't clobber a good config.
  private func fetchRemoteConfig() {
    let now = Date().timeIntervalSince1970
    // Clamped to an hour: a typo here must not stop the keyboard ever fetching.
    let minGap = min(3_600_000, max(0, knobDouble("kb.config.minRefetchMs", 3000))) / 1000.0
    guard now - lastConfigFetchAt > minGap else { return }
    lastConfigFetchAt = now
    // [weak self]: this completion captures the controller across a network
    // round-trip. A strong capture pins the whole keyboard view tree alive for
    // the duration inside the extension's tight (~48–60 MB) memory budget.
    TulmiBackend.keyboardConfigData { [weak self] result in
      guard case .success(let data) = result else { return }
      DispatchQueue.main.async {
        guard let self = self else { return }
        // THE SAME BYTES ARE NOTHING TO DO. This used to be checked only after
        // four full parses of the ~42 KB config on the main thread — right as
        // the keyboard came up and the first key went down — for a refetch
        // that, almost every time, changed nothing.
        if self.sduiRenderer != nil, data == self.lastAppliedConfigData { return }
        // Only a config that draws the keyboard is applied or kept. Anything
        // else — an error page, a half-sent body — is ignored, and the one on
        // screen stays; it used to be cached and bring up the old keyboard.
        guard Self.drawsKeyboard(data) else { return }
        // A config that took the keyboard down twice is not applied again;
        // the server's next, different config is.
        if Self.isBadConfig(data) { return }
        // New bytes are cached only once they have run without a crash
        // (configSurvived); an identical refetch changes nothing.
        if data != UserDefaults.standard.data(forKey: "tulmi_kb_config") {
          UserDefaults.standard.set(data, forKey: Self.pendingConfigKey)
          self.markConfigApplying("fetched")
        }
        if let cfg = TulmiBackend.parseConfig(data) { self.applyConfig(cfg) }
        self.applySDUIIfAvailable(data)
      }
      // Piggyback the counter upload on the config refresh the keyboard
      // already performs — no extra wake-up, and KeyboardTelemetry's own
      // interval keeps it to roughly twice an hour even for a heavy user.
      if let pending = KeyboardTelemetry.pendingUpload() {
        TulmiBackend.postTelemetry(
          counters: pending.counters,
          windowMs: pending.windowMs,
          build: SDUIRenderer.buildStamp,
          // The skin these counters were collected under — an id, nothing
          // more, and only when the WHOLE window ran under that one skin.
          // It comes with the counters rather than being read off
          // `KBSkin.current` here: this closure is not the main thread, and
          // a window can span half an hour and more than one skin. The
          // speed counters (keyMs, keysOverFrame, remountMs) already exist;
          // tagging them is how a skin that costs frames is found and
          // stopped. A wrong tag would stop the wrong skin.
          skin: pending.skin,
        ) { ok in
          // Clear ONLY on success, so a dropped request doesn't lose the data.
          if ok { KeyboardTelemetry.commitUpload(pending.counters) }
        }
      }
    }
  }

  /// Try to decode the config as a full SDUI response and, if `features.sdui`
  /// is on AND `root` is present, hand off the whole keyboard view to the
  /// SDUIRenderer. Otherwise this is a no-op and the hand-built path remains
  /// on screen — that's the fallback contract.
  /// Raw bytes of the last config payload handed to the renderer. cacheVersion
  /// only changes on deploys, so per-USER changes (active tone, pinned presets,
  /// media uploads) ship under the SAME version — byte-comparing the payload is
  /// what lets those through (updateConfig force:) while identical refetches
  /// stay a true no-op.
  private var lastAppliedConfigData: Data?

  private func applySDUIIfAvailable(_ data: Data) {
    // Every non-renderer file reads its server values through KBKnobs.
    KBKnobs.shared.update(configJSON: data)
    adoptSkin(data)
    guard let kb = SDUIRenderer.decodeConfig(data),
          kb.features?.sdui == true,
          kb.root != nil
    else { return }
    // Already mounted → push the fresh config into the LIVE renderer so a backend
    // deploy applies on the current session (right after the refetch), instead of
    // waiting for iOS to recreate the whole extension process — the core reason
    // OTA config edits seemed never to land on the keyboard.
    if let renderer = sduiRenderer {
      if data == lastAppliedConfigData { return }
      lastAppliedConfigData = data
      renderer.updateConfig(kb, force: true)
      return
    }
    lastAppliedConfigData = data
    // Tear down the hand-built subtree (rows, top bar, callouts). The renderer
    // will mount its own subtree spanning the whole keyboard view. IMPORTANT:
    // detach statusLabel from mainStack BEFORE removing subviews so we can
    // re-attach it as an overlay on top of the SDUI root — otherwise every
    // subsequent setStatus() writes to a detached label and every mic /
    // permission / recording error is invisible.
    statusLabel.removeFromSuperview()
    for sub in view.subviews { sub.removeFromSuperview() }
    mainStack = nil
    keyRowStacks.removeAll()
    letterButtons.removeAll()
    allKeys.removeAll()
    bottomKeys.removeAll()
    calloutLabel = nil
    let renderer = SDUIRenderer(controller: self, config: kb)
    sduiRenderer = renderer
    // The real armed state BEFORE the first build. It defaulted to armed and
    // was corrected just after mounting, which rebuilt the whole keyboard a
    // second time on every open, for a mark that does not even change.
    renderer.seedFlowArmed(flow.isSessionActive || flowRecording)
    renderer.mount(into: view)
    // Re-attach statusLabel as a floating overlay pinned to the top of the
    // keyboard view. Sits above whatever SDUI has mounted so error/status
    // strings show up regardless of the tree shape.
    // kb.status.overlay.* — its look, from the server (#000000BF is the old
    // black at 75%, to the nearest byte).
    statusLabel.translatesAutoresizingMaskIntoConstraints = false
    statusLabel.backgroundColor = UIColor(tulmiHex: knobString("kb.status.overlay.bg", "#000000BF"))
    statusLabel.textColor = UIColor(tulmiHex: knobString("kb.status.overlay.fg", "#FFFFFF"))
    statusLabel.textAlignment = .center
    statusLabel.font = .systemFont(ofSize: CGFloat(knobDouble("kb.status.overlay.fontSize", 12)), weight: .medium)
    statusLabel.numberOfLines = knobInt("kb.status.overlay.maxLines", 2)
    statusLabel.layer.cornerRadius = CGFloat(knobDouble("kb.status.overlay.radius", 8))
    statusLabel.layer.masksToBounds = true
    view.addSubview(statusLabel)
    let side = CGFloat(knobDouble("kb.status.overlay.insetX", 12))
    NSLayoutConstraint.activate([
      statusLabel.leadingAnchor.constraint(equalTo: view.leadingAnchor, constant: side),
      statusLabel.trailingAnchor.constraint(equalTo: view.trailingAnchor, constant: -side),
      statusLabel.topAnchor.constraint(equalTo: view.topAnchor,
                                       constant: CGFloat(knobDouble("kb.status.overlay.insetTop", 4))),
      statusLabel.heightAnchor.constraint(greaterThanOrEqualToConstant:
                                            CGFloat(knobDouble("kb.status.overlay.minHeight", 24))),
    ])
    // Kept invisible by default; setStatus() reveals it when text non-empty.
    statusLabel.isHidden = true
    // Now that the renderer exists, the SDUI-only height constraint can apply
    // (on the cold-start fast path applyConfig ran BEFORE the mount, when the
    // sduiRenderer guard still failed).
    applyKeyboardHeight()
    // Same ordering problem for the flow-armed glyph: every earlier
    // refreshFlowButton() ran against sduiRenderer == nil, and the state
    // defaults to "armed" — so a cold-started keyboard showed the ready mic
    // even with no session. Seed the real value now.
    renderer.reflectFlowArmed(flow.isSessionActive || flowRecording)
  }

  /// Explicit keyboard height (kb.height.pt). Absent/0 → the system default,
  /// exactly as before. Priority 999 so the system's own placement constraints
  /// never conflict-crash (the standard custom-keyboard height technique).
  private var keyboardHeightConstraint: NSLayoutConstraint?
  private func applyKeyboardHeight() {
    // SDUI-only: the value is derived from the SDUI tree's row arithmetic
    // (272 = 5×44 + 4×10 + 12). The hand-built stack sums to 258, so pinning
    // it to 272 over-constrains that layout — legacy keeps system sizing.
    guard sduiRenderer != nil else {
      keyboardHeightConstraint?.isActive = false
      keyboardHeightConstraint = nil
      return
    }
    // Native scales the keyboard with the phone — an SE and a Pro Max do not
    // get the same key size. A single constant made us proportionally huge on
    // small devices and cramped on large ones, which is exactly the "doesn't
    // feel like the system keyboard" discomfort.
    //
    // kb.height.byWidth is a breakpoint table the backend owns:
    //   [{ "maxWidth": 375, "height": 252 }, { "maxWidth": 413, "height": 264 },
    //    { "maxWidth": 9999, "height": 278 }]
    // First entry whose maxWidth >= the screen width wins. kb.height.pt stays
    // the fallback for older configs and for anything the table doesn't cover.
    let raw = kbConfig?.flags["kb.height.pt"]
    var h = (raw as? Double) ?? (raw as? Int).map(Double.init) ?? 0
    if let table = kbConfig?.flags["kb.height.byWidth"] as? [[String: Any]] {
      let width = UIScreen.main.bounds.width
      // Sorted so an out-of-order table from the backend still resolves to the
      // narrowest matching bucket rather than whichever happened to be first.
      let rows: [(w: Double, h: Double)] = table.compactMap { r in
        guard let mw = (r["maxWidth"] as? Double) ?? (r["maxWidth"] as? Int).map(Double.init),
              let rh = (r["height"] as? Double) ?? (r["height"] as? Int).map(Double.init)
        else { return nil }
        return (mw, rh)
      }.sorted { $0.w < $1.w }
      if let match = rows.first(where: { Double(width) <= $0.w }) ?? rows.last {
        h = match.h
      }
    }
    guard h > 0 else {
      keyboardHeightConstraint?.isActive = false
      keyboardHeightConstraint = nil
      return
    }
    if let c = keyboardHeightConstraint {
      c.constant = CGFloat(h)
    } else {
      let c = view.heightAnchor.constraint(equalToConstant: CGFloat(h))
      c.priority = UILayoutPriority(999)
      c.isActive = true
      keyboardHeightConstraint = c
    }
  }

  /// Keybot's Look (kb.look.force, sent only for someone who picked one):
  /// "light" or "dark" holds the keyboard in that appearance whatever the phone
  /// is in; absent, it follows the phone exactly as before. The override changes
  /// this controller's trait collection, so traitCollectionDidChange re-picks
  /// the palette and backdrop the same way a system flip does.
  private func applyForcedLook() {
    let style: UIUserInterfaceStyle
    switch kbConfig?.flags["kb.look.force"] as? String {
    case "light": style = .light
    case "dark": style = .dark
    default: style = .unspecified
    }
    if overrideUserInterfaceStyle != style { overrideUserInterfaceStyle = style }
  }

  private func applyConfig(_ cfg: TulmiBackend.KbConfig) {
    kbConfig = cfg
    applyKeyboardHeight()
    applyForcedLook()
    // Legacy path: also keep the extension view transparent so the OS-provided
    // keyboard region + backdrop show through. cfg.background is still applied
    // as the fallback color the blur/effect sits over (see SDUIRenderer),
    // but the ROOT view itself must stay clear or the blur has nothing to frost.
    view.backgroundColor = .clear
    for b in allKeys {
      b.backgroundColor = UIColor(tulmiHex: cfg.key)
      b.setTitleColor(UIColor(tulmiHex: cfg.keyText), for: .normal)
    }
    let accentColor = UIColor(tulmiHex: cfg.accent)                 // config-driven accent
    returnButton?.backgroundColor = accentColor
    // Contrast the "return" label against the accent (black on a white/light
    // accent, white on a dark one) so it's always legible.
    returnButton?.setTitleColor(accentColor.tulmiIsLight ? .black : .white, for: .normal)
    statusLabel.textColor = UIColor(tulmiHex: cfg.keyText)
    micButton?.isEnabled = cfg.voice
    micButton?.alpha = cfg.voice ? 1 : 0.4
    // Now that the mode + flow glyph/label flags are known, reflect the Flow
    // Session state on the mic button (Start Flow / mic / checkmark).
    refreshFlowButton()

    // Personality chip row — populated from the pinned presets on the
    // config. Backend passes them in the `flags` bag as
    // kb.personality.pinned (array of { id, name, tone }).
    populatePersonalityRow(from: cfg, accent: accentColor)
  }

  /// Read the pinned personalities from config flags and (re)render the row.
  /// Hides the row entirely when the user hasn't pinned anything so the
  /// keyboard's total height doesn't shift for casual users.
  private func populatePersonalityRow(from cfg: TulmiBackend.KbConfig, accent: UIColor) {
    let raw = cfg.flags["kb.personality.pinned"] as? [[String: Any]] ?? []
    if raw.isEmpty {
      personalityRow.isHidden = true
      return
    }
    let chips: [TulmiPersonalityRow.ChipData] = raw.compactMap { m in
      guard let id = m["id"] as? String, !id.isEmpty else { return nil }
      return TulmiPersonalityRow.ChipData(
        id: id,
        name: (m["name"] as? String) ?? id.capitalized,
        tone: (m["tone"] as? String) ?? "casual",
      )
    }
    if chips.isEmpty {
      personalityRow.isHidden = true
      return
    }
    let activeId = (cfg.flags["kb.personality.activeId"] as? String) ?? chips[0].id
    let chipBg = UIColor(tulmiHex: cfg.key).withAlphaComponent(0.7)
    let chipFg = UIColor(tulmiHex: cfg.keyText).withAlphaComponent(0.9)
    // Backend-driven fast-tone list for the long-press sheet. Accepts either the
    // rich shape (array of { id, label }) or a plain array of label strings
    // (legacy); nil → the row keeps its built-in fallback tones.
    let tones: [(id: String, label: String)]? = {
      if let rich = cfg.flags["kb.personality.tones"] as? [[String: Any]] {
        let mapped = rich.compactMap { m -> (id: String, label: String)? in
          guard let id = m["id"] as? String, !id.isEmpty else { return nil }
          return (id: id, label: (m["label"] as? String) ?? id.capitalized)
        }
        return mapped.isEmpty ? nil : mapped
      }
      return nil
    }()
    personalityRow.update(chips: chips, activeId: activeId,
                          accentColor: accent, chipBgColor: chipBg, chipFgColor: chipFg,
                          tones: tones)
    personalityRow.isHidden = false
  }

  /// Chip tapped (or a tone chosen in the long-press popover). Fires a
  /// backend save so the next refine call uses the new voice/tone; also
  /// updates our in-memory cfg so the row stays in sync without a full
  /// config refetch.
  private func applyPersonalityChange(presetId: String, tone: String?) {
    // Persist server-side (best-effort — never block the keyboard on a
    // network hop). Backend's PUT /v1/personality does a partial merge, so
    // sending just these two fields doesn't disturb the user's vocabulary.
    let body: [String: Any] = tone == nil
      ? ["activePresetId": presetId]
      : ["activePresetId": presetId, "activeTone": tone!]
    TulmiBackend.putPersonalityQuick(body: body) { _ in /* fire-and-forget */ }

    // Optimistically flip the row's active state so the UI feels instant.
    var flags = kbConfig?.flags ?? [:]
    flags["kb.personality.activeId"] = presetId
    if let tone = tone { flags["kb.personality.activeTone"] = tone }
    if let cfg = kbConfig {
      let next = TulmiBackend.KbConfig(
        background: cfg.background, key: cfg.key, keyText: cfg.keyText, accent: cfg.accent,
        voice: cfg.voice, refine: cfg.refine, liveVoice: cfg.liveVoice, labels: cfg.labels,
        flags: flags,
      )
      kbConfig = next
    }
  }

  private func label(_ key: String, _ fallback: String) -> String {
    kbConfig?.labels[key] ?? fallback
  }

  // MARK: - Layout

  private func buildKeyboard() {
    let stack = UIStackView()
    stack.axis = .vertical
    stack.alignment = .fill
    stack.distribution = .fill
    stack.spacing = 7
    stack.translatesAutoresizingMaskIntoConstraints = false
    view.addSubview(stack)
    mainStack = stack

    NSLayoutConstraint.activate([
      stack.leadingAnchor.constraint(equalTo: view.leadingAnchor, constant: 5),
      stack.trailingAnchor.constraint(equalTo: view.trailingAnchor, constant: -5),
      stack.topAnchor.constraint(equalTo: view.topAnchor, constant: 6),
      stack.bottomAnchor.constraint(equalTo: view.bottomAnchor, constant: -8),
    ])

    // ── Top bar: menu · undo · (flex) · tone pill · mic ── (Wispr-style)
    let topBar = UIStackView()
    topBar.axis = .horizontal
    topBar.alignment = .center
    topBar.spacing = 10
    let menuBtn = makeGlyphButton(symbol: "line.3.horizontal")
    menuBtn.addTarget(self, action: #selector(menuTapped), for: .touchUpInside)
    undoButton = makeGlyphButton(symbol: "arrow.uturn.backward")
    undoButton.addTarget(self, action: #selector(undoTapped), for: .touchUpInside)
    let flex = UIView()
    flex.setContentHuggingPriority(.defaultLow, for: .horizontal)
    flex.setContentCompressionResistancePriority(.defaultLow, for: .horizontal)
    tonePill = makeTonePill(title: currentTone)
    micButton = makeCircleButton(symbol: "mic.fill")
    micButton.addTarget(self, action: #selector(micTapped), for: .touchUpInside)
    [menuBtn, undoButton!, flex, tonePill, micButton!].forEach { topBar.addArrangedSubview($0) }
    topBar.heightAnchor.constraint(equalToConstant: 40).isActive = true
    stack.addArrangedSubview(topBar)

    // Personality quick-swap row — 6 chips of the user's pinned voices.
    // Hidden by default; the config-fetch reveals it when
    // kb.personality.pinned is populated. See TulmiPersonalityRow.swift.
    personalityRow.isHidden = true
    personalityRow.onSelect = { [weak self] presetId, tone in
      self?.applyPersonalityChange(presetId: presetId, tone: tone)
    }
    stack.addArrangedSubview(personalityRow)

    // Status label is kept in the layout stack — the mic button's own press
    // state + the flash-across-keys animation cover the "something is
    // happening" cases, but the label is the ONLY channel for permission
    // errors ("Enable Full Access", "Microphone denied") the user needs to
    // see to unblock themselves. Hidden by default; setStatus() shows it
    // only when text is non-empty.
    statusLabel.textColor = UIColor(white: 0.7, alpha: 1)
    statusLabel.font = .systemFont(ofSize: 12)
    statusLabel.textAlignment = .center
    statusLabel.numberOfLines = 2
    statusLabel.isHidden = true
    stack.addArrangedSubview(statusLabel)

    // Bottom row first (persistent), then insert the per-page key rows above it.
    buildBottomRow()
    rebuildKeyArea()
  }

  /// Build (or rebuild) the three key rows for the current page and insert them
  /// above the persistent bottom row. Called on launch and on every page switch.
  private func rebuildKeyArea() {
    for r in keyRowStacks { mainStack.removeArrangedSubview(r); r.removeFromSuperview() }
    keyRowStacks.removeAll()
    letterButtons.removeAll()
    var areaKeys: [UIButton] = []

    let content: [[String]]
    switch page {
    case .letters: content = rows
    case .numbers: content = numberRows
    case .symbols: content = symbolRows
    }

    // Rows 1 & 2.
    for i in 0..<2 {
      let rowStack = makeRowStack()
      for key in content[i] {
        let b = makeKeyButton(title: key)
        b.addTarget(self, action: #selector(letterTapped(_:)), for: .touchUpInside)
        if page == .letters { letterButtons.append(b) }
        areaKeys.append(b)
        rowStack.addArrangedSubview(b)
      }
      rowStack.heightAnchor.constraint(equalToConstant: 44).isActive = true
      keyRowStacks.append(rowStack)
    }

    // Row 3: [leading toggle / shift] · keys · [delete].
    let row3 = makeRowStack()
    let leading = makeRow3LeadingKey()
    row3.addArrangedSubview(leading)
    areaKeys.append(leading)
    for key in content[2] {
      let b = makeKeyButton(title: key)
      b.addTarget(self, action: #selector(letterTapped(_:)), for: .touchUpInside)
      if page == .letters { letterButtons.append(b) }
      areaKeys.append(b)
      row3.addArrangedSubview(b)
    }
    let del = makeKeyButton(title: "⌫")
    del.addTarget(self, action: #selector(deleteTouchDown), for: .touchDown)
    del.addTarget(self, action: #selector(deleteTouchUp), for: [.touchUpInside, .touchUpOutside, .touchCancel])
    row3.addArrangedSubview(del)
    areaKeys.append(del)
    leading.widthAnchor.constraint(equalTo: del.widthAnchor).isActive = true
    row3.heightAnchor.constraint(equalToConstant: 44).isActive = true
    keyRowStacks.append(row3)

    // Insert above the bottom row (which sits at index 2 after topBar + personalityRow).
    for (i, r) in keyRowStacks.enumerated() {
      mainStack.insertArrangedSubview(r, at: 2 + i)
    }

    allKeys = bottomKeys + areaKeys
    if let cfg = kbConfig { applyConfig(cfg) }
    updateShiftUI()
  }

  private func makeRow3LeadingKey() -> UIButton {
    switch page {
    case .letters:
      let b = makeKeyButton(title: shiftState == .locked ? "⇪" : "⇧")
      b.titleLabel?.font = .systemFont(ofSize: 20)
      b.addTarget(self, action: #selector(shiftTapped), for: .touchUpInside)
      shiftButton = b
      return b
    case .numbers:
      let b = makeKeyButton(title: label("legacy_symbols", "#+="))
      b.titleLabel?.font = .systemFont(ofSize: 15)
      b.addTarget(self, action: #selector(symbolToggleTapped), for: .touchUpInside)
      return b
    case .symbols:
      let b = makeKeyButton(title: label("legacy_numbers", "123"))
      b.titleLabel?.font = .systemFont(ofSize: 15)
      b.addTarget(self, action: #selector(symbolToggleTapped), for: .touchUpInside)
      return b
    }
  }

  private func buildBottomRow() {
    let bottom = makeRowStack()
    let numBtn = makeKeyButton(title: label("legacy_numbers", "123"))
    numBtn.titleLabel?.font = .systemFont(ofSize: 15)
    numBtn.addTarget(self, action: #selector(pageToggleTapped), for: .touchUpInside)
    pageToggleButton = numBtn
    let globeBtn = makeGlyphButton(symbol: "globe")
    globeBtn.tintColor = UIColor(white: 0.85, alpha: 1)
    globeBtn.addTarget(self, action: #selector(handleInputModeList(from:with:)), for: .allTouchEvents)
    let space = makeKeyButton(title: label("legacy_space", "X0 Bot"))
    space.titleLabel?.font = .systemFont(ofSize: 14)
    space.setTitleColor(UIColor(white: 0.55, alpha: 1), for: .normal)
    space.addTarget(self, action: #selector(spaceTapped), for: .touchUpInside)
    // Native-style trackpad cursor: hold the space bar (~0.25s), then slide to
    // move the text cursor. A quick tap still inserts a space; once the
    // long-press recognizes, cancelsTouchesInView stops the held space from also
    // inserting one. allowableMovement is unbounded so a jittery hold still
    // enters trackpad mode. Horizontal travel maps to character-offset moves.
    let spaceCursor = UILongPressGestureRecognizer(target: self, action: #selector(spaceCursorPan(_:)))
    spaceCursor.minimumPressDuration = 0.25
    spaceCursor.allowableMovement = .greatestFiniteMagnitude
    space.addGestureRecognizer(spaceCursor)
    let ret = makeKeyButton(title: label("return", "return"))
    ret.backgroundColor = .white            // white "button" (overridden by cfg.accent)
    ret.setTitleColor(.black, for: .normal) // dark text for contrast on white/light accents
    ret.addTarget(self, action: #selector(returnTapped), for: .touchUpInside)
    returnButton = ret
    [numBtn, globeBtn, space, ret].forEach { bottom.addArrangedSubview($0) }
    space.widthAnchor.constraint(equalTo: numBtn.widthAnchor, multiplier: 3.4).isActive = true
    ret.widthAnchor.constraint(equalTo: numBtn.widthAnchor, multiplier: 1.5).isActive = true
    bottom.heightAnchor.constraint(equalToConstant: 44).isActive = true
    mainStack.addArrangedSubview(bottom)
    bottomKeys = [numBtn, space, ret]   // globe is a glyph button, not themed as a key
  }

  private func makeRowStack() -> UIStackView {
    let s = UIStackView()
    s.axis = .horizontal
    s.alignment = .fill
    s.distribution = .fillProportionally
    s.spacing = 5
    return s
  }

  // ── Wispr-style control makers ──
  private func makeGlyphButton(symbol: String) -> UIButton {
    let b = UIButton(type: .system)
    b.setImage(UIImage(systemName: symbol), for: .normal)
    b.tintColor = UIColor(white: 0.92, alpha: 1)
    b.translatesAutoresizingMaskIntoConstraints = false
    b.widthAnchor.constraint(equalToConstant: 38).isActive = true
    return b
  }

  /// The mic-button image. OWNER DECISION: always the static bundled
  /// TailzuMark (SF `mic.fill` as last resort) — kb.mic.idleIcon.url is
  /// deliberately ignored so backend-pushed media (animated GIF/APNG) can
  /// never replace the brand mark on the idle mic again.
  private func brandMarkImage() -> UIImage {
    if let mark = SDUIRenderer.tailzuMark() {
      return mark.withRenderingMode(.alwaysOriginal)
    }
    NSLog("[Tailzu][kb] TailzuMark missing from the bundle — showing the system mic.")
    return UIImage(systemName: "mic.fill") ?? UIImage()
  }

  private func makeCircleButton(symbol: String) -> UIButton {
    let b = UIButton(type: .system)
    // Idle state shows the Tailzu soundwave mark on the white rounded toggle.
    // The active (recording/streaming) state swaps to `stop.fill`.
    b.setImage(brandMarkImage(), for: .normal)
    b.tintColor = .black
    b.backgroundColor = .white
    b.layer.cornerRadius = 19
    b.clipsToBounds = true
    b.imageView?.contentMode = .scaleAspectFit
    b.contentEdgeInsets = UIEdgeInsets(top: 8, left: 5, bottom: 8, right: 5)
    b.translatesAutoresizingMaskIntoConstraints = false
    b.widthAnchor.constraint(equalToConstant: 38).isActive = true
    b.heightAnchor.constraint(equalToConstant: 38).isActive = true
    return b
  }

  private func makeTonePill(title: String) -> UIButton {
    let b = UIButton(type: .system)
    b.setTitle(title, for: .normal)
    b.setTitleColor(.black, for: .normal)
    b.titleLabel?.font = .boldSystemFont(ofSize: 15)
    b.backgroundColor = .white
    b.layer.cornerRadius = 18
    b.contentEdgeInsets = UIEdgeInsets(top: 0, left: 16, bottom: 0, right: 16)
    b.translatesAutoresizingMaskIntoConstraints = false
    b.heightAnchor.constraint(equalToConstant: 36).isActive = true
    b.menu = toneMenu()
    b.showsMenuAsPrimaryAction = true
    return b
  }

  private func toneMenu() -> UIMenu {
    UIMenu(title: "", children: tones.map { t in
      UIAction(title: t, state: t == currentTone ? .on : .off) { [weak self] _ in self?.selectTone(t) }
    })
  }

  private func selectTone(_ tone: String) {
    currentTone = tone
    tonePill.setTitle(tone, for: .normal)
    tonePill.menu = toneMenu()
  }

  @objc private func menuTapped() { /* options menu — wired later */ }

  @objc private func undoTapped() {
    // Priority 1: if we tracked the last insert (voice-clean, streaming final,
    // or refine), delete exactly that many chars and optionally re-insert the
    // pre-refine raw so undo reads as "revert refine".
    if let last = lastInserted, !last.isEmpty {
      let proxy = textDocumentProxy
      for _ in 0..<last.count { proxy.deleteBackward() }
      if let raw = lastRawTranscript, !raw.isEmpty { proxy.insertText(raw) }
      lastInserted = nil
      lastRawTranscript = nil
      if hasFullAccess { selectionHaptic.selectionChanged() }
      flashUndoCheckmark()
      return
    }
    // Fallback: last-word delete (original behavior — useful for keys typed by
    // hand, which aren't tracked as a single insert).
    let before = textDocumentProxy.documentContextBeforeInput ?? ""
    if before.isEmpty { return }
    var count = 0
    var started = false
    for ch in before.reversed() {
      if ch == " " || ch == "\n" { if started { break } } else { started = true }
      count += 1
    }
    for _ in 0..<max(count, 1) { textDocumentProxy.deleteBackward() }
    if hasFullAccess { selectionHaptic.selectionChanged() }
    flashUndoCheckmark()
  }

  /// Briefly swap the undo glyph for a checkmark so the user sees the action
  /// landed. Matches the native "confirmed" affordance without any new colors.
  private func flashUndoCheckmark() {
    guard let btn = undoButton else { return }
    let original = UIImage(systemName: "arrow.uturn.backward")
    btn.setImage(UIImage(systemName: "checkmark"), for: .normal)
    DispatchQueue.main.asyncAfter(deadline: .now() + 0.5) { [weak btn] in
      btn?.setImage(original, for: .normal)
    }
  }

  private func makeKeyButton(title: String) -> UIButton {
    let b = UIButton(type: .system)
    b.setTitle(title, for: .normal)
    b.setTitleColor(.white, for: .normal)
    b.titleLabel?.font = .systemFont(ofSize: 18)
    b.backgroundColor = UIColor(red: 0.11, green: 0.11, blue: 0.15, alpha: 1) // #1c1c25
    b.layer.cornerRadius = 5 // native iPhone key radius (confirmed)
    b.translatesAutoresizingMaskIntoConstraints = false
    // Native-feel press feedback: highlight + haptic on down, restore on up.
    b.addTarget(self, action: #selector(keyTouchDown(_:)), for: .touchDown)
    b.addTarget(self, action: #selector(keyTouchUp(_:)), for: [.touchUpInside, .touchUpOutside, .touchCancel, .touchDragExit])
    b.addTarget(self, action: #selector(keyTouchEnter(_:)), for: .touchDragEnter)
    return b
  }

  // MARK: - Press feedback (highlight + haptic + key-pop callout)

  @objc private func keyTouchDown(_ sender: UIButton) {
    if hasFullAccess {
      selectionHaptic.selectionChanged()
      selectionHaptic.prepare() // keep the Taptic engine warm for the next tap
    }
    pressDown(sender)
    if letterButtons.contains(sender) { showCallout(for: sender) }
  }

  @objc private func keyTouchUp(_ sender: UIButton) {
    pressUp(sender)
    hideCallout()
  }

  @objc private func keyTouchEnter(_ sender: UIButton) {
    pressDown(sender)
    if letterButtons.contains(sender) { showCallout(for: sender) }
  }

  private func pressDown(_ b: UIButton) {
    if pressRestore[b] == nil { pressRestore[b] = b.backgroundColor }
    b.backgroundColor = pressedColor(b.backgroundColor ?? .gray)
  }

  private func pressUp(_ b: UIButton) {
    if let c = pressRestore[b] { b.backgroundColor = c; pressRestore[b] = nil }
  }

  /// Lighten dark keys (and slightly darken light keys) on press — the native
  /// "key reversal" feel without animating a scale transform.
  private func pressedColor(_ base: UIColor) -> UIColor {
    var r: CGFloat = 0, g: CGFloat = 0, bl: CGFloat = 0, a: CGFloat = 0
    base.getRed(&r, green: &g, blue: &bl, alpha: &a)
    let lum = 0.299 * r + 0.587 * g + 0.114 * bl
    let f: CGFloat = lum < 0.5 ? 0.18 : -0.12
    func adj(_ c: CGFloat) -> CGFloat { min(1, max(0, c + f)) }
    return UIColor(red: adj(r), green: adj(g), blue: adj(bl), alpha: a)
  }

  private func makeCallout() -> UILabel {
    let l = UILabel()
    l.textAlignment = .center
    l.font = .systemFont(ofSize: 30, weight: .light)
    l.textColor = .white
    l.backgroundColor = UIColor(red: 0.22, green: 0.22, blue: 0.28, alpha: 1)
    l.layer.cornerRadius = 10
    l.layer.masksToBounds = true
    l.isUserInteractionEnabled = false
    calloutLabel = l
    return l
  }

  /// Show the key-pop balloon above a pressed letter key (phone, letters page).
  private func showCallout(for key: UIButton) {
    guard page == .letters, let title = key.title(for: .normal), title.count == 1 else { return }
    let l = calloutLabel ?? makeCallout()
    l.text = title
    let f = key.convert(key.bounds, to: view)
    let w = max(f.width + 18, 42)
    let h: CGFloat = 50
    var x = f.midX - w / 2
    x = max(2, min(x, view.bounds.width - w - 2))
    let y = max(0, f.minY - h - 4)
    l.frame = CGRect(x: x, y: y, width: w, height: h)
    if l.superview == nil { view.addSubview(l) }
    view.bringSubviewToFront(l)
    l.isHidden = false
  }

  private func hideCallout() { calloutLabel?.isHidden = true }

  // MARK: - Key actions

  @objc private func letterTapped(_ sender: UIButton) {
    guard let t = sender.title(for: .normal) else { return }
    let out = (page == .letters && shiftState != .off) ? t.uppercased() : t
    textDocumentProxy.insertText(out)
    if page == .letters && shiftState == .oneShot {
      shiftState = .off
      updateShiftUI()
    }
  }

  @objc private func shiftTapped() {
    let now = Date().timeIntervalSince1970
    if (now - lastShiftTapTime) < 0.3 {
      shiftState = .locked            // double-tap → caps lock
    } else {
      shiftState = (shiftState == .off) ? .oneShot : .off
    }
    lastShiftTapTime = now
    updateShiftUI()
  }

  private func updateShiftUI() {
    let upper = shiftState != .off
    for b in letterButtons {
      let t = b.title(for: .normal) ?? ""
      b.setTitle(upper ? t.uppercased() : t.lowercased(), for: .normal)
    }
    shiftButton?.setTitle(shiftState == .locked ? "⇪" : "⇧", for: .normal)
  }

  @objc private func pageToggleTapped() {
    page = (page == .letters) ? .numbers : .letters
    rebuildKeyArea()
    pageToggleButton?.setTitle(page == .letters ? label("legacy_numbers", "123") : label("legacy_letters", "ABC"),
                               for: .normal)
  }

  @objc private func symbolToggleTapped() {
    page = (page == .numbers) ? .symbols : .numbers
    rebuildKeyArea()
  }

  // MARK: - Space-bar trackpad cursor (native "hold space → slide" behavior)

  private var spaceCursorLastX: CGFloat = 0
  private var spaceCursorAccumX: CGFloat = 0

  @objc private func spaceCursorPan(_ gr: UILongPressGestureRecognizer) {
    switch gr.state {
    case .began:
      spaceCursorLastX = gr.location(in: view).x
      spaceCursorAccumX = 0
      UISelectionFeedbackGenerator().selectionChanged()
    case .changed:
      let x = gr.location(in: view).x
      spaceCursorAccumX += x - spaceCursorLastX
      spaceCursorLastX = x
      // ~9 points of finger travel per one-character cursor move (tuned to feel
      // like the system keyboard). adjustTextPosition wraps across lines.
      let step: CGFloat = 9
      while spaceCursorAccumX >= step {
        textDocumentProxy.adjustTextPosition(byCharacterOffset: 1)
        spaceCursorAccumX -= step
      }
      while spaceCursorAccumX <= -step {
        textDocumentProxy.adjustTextPosition(byCharacterOffset: -1)
        spaceCursorAccumX += step
      }
    default:
      break
    }
  }

  @objc private func spaceTapped() {
    let now = Date().timeIntervalSince1970
    // Text-expansion: if the just-typed word is a dictionary trigger, swap it
    // for its replacement before inserting the space.
    if expandLastWord() {
      textDocumentProxy.insertText(" ")
      lastSpaceTime = now
      return
    }
    let before = textDocumentProxy.documentContextBeforeInput ?? ""
    // Double-space → ". " (when the char before the trailing space is a letter/number).
    if (now - lastSpaceTime) < 0.6, before.hasSuffix(" "), before.count >= 2 {
      let idx = before.index(before.endIndex, offsetBy: -2)
      let prev = before[idx]
      if prev.isLetter || prev.isNumber {
        textDocumentProxy.deleteBackward()
        textDocumentProxy.insertText(". ")
        lastSpaceTime = 0
        return
      }
    }
    textDocumentProxy.insertText(" ")
    lastSpaceTime = now
  }

  @objc private func deleteTouchDown() {
    textDocumentProxy.deleteBackward()
    deleteTimer?.invalidate()
    // Native: 0.5s initial delay, then repeat every 0.1s.
    // .common runloop mode so the timer keeps firing while the finger is
    // held (tracking mode); scheduledTimer defaults to .default which
    // pauses during tracking and gives the "delete only fires after
    // release" bug.
    let t = Timer(timeInterval: 0.5, repeats: false) { [weak self] _ in
      self?.startDeleteRepeat()
    }
    RunLoop.main.add(t, forMode: .common)
    deleteTimer = t
  }

  private func startDeleteRepeat() {
    let t = Timer(timeInterval: 0.1, repeats: true) { [weak self] _ in
      self?.textDocumentProxy.deleteBackward()
    }
    RunLoop.main.add(t, forMode: .common)
    deleteTimer = t
  }

  @objc private func deleteTouchUp() {
    deleteTimer?.invalidate()
    deleteTimer = nil
  }

  @objc private func returnTapped() { textDocumentProxy.insertText("\n") }

  // MARK: - Auto-capitalization

  /// Re-evaluate shift after the document text changes (sentence start → cap).
  override func textDidChange(_ textInput: UITextInput?) {
    // Refresh the SDUI renderer's field-context cache first — this fires when
    // the user switches focus between fields too, so it's the right hook for
    // "return key label changed from Go → Send". Cheap (no-op if unchanged).
    sduiRenderer?.reflectFieldContext()
    // UNDER SDUI, EVERYTHING BELOW IS PAID FOR AND THROWN AWAY.
    //
    // The renderer runs its own updateAutoCap on every insert, and the state
    // this function maintains — shiftState, updateShiftUI — drives only the
    // hand-built keyboard's `letterButtons` and `shiftButton`, which do not
    // exist when the plane is mounted. So the work landed nowhere.
    //
    // It was not free work. iOS calls textDidChange after EVERY document
    // change, including the ones this keyboard just caused, so each letter
    // paid a documentContextBeforeInput — a synchronous round trip into the
    // host app, whose cost rises with the length of the text already there —
    // and then reversed that whole string twice looking for a sentence end.
    // One keystroke, two cross-process calls instead of one.
    if sduiRenderer != nil { return }
    if isStreaming || isRecording { return }
    if shiftState == .locked { return } // caps-lock overrides auto-cap
    let before = textDocumentProxy.documentContextBeforeInput ?? ""
    let shouldCap = shouldAutoCapitalize(before)
    let newState: ShiftState = shouldCap ? .oneShot : .off
    if newState != shiftState {
      shiftState = newState
      updateShiftUI()
    }
  }

  private func shouldAutoCapitalize(_ before: String) -> Bool {
    if before.isEmpty { return true }
    if before.hasSuffix("\n") { return true }
    // Trailing space(s) preceded by sentence-ending punctuation → new sentence.
    let stripped = String(before.reversed().drop(while: { $0 == " " }).reversed())
    if stripped.count < before.count, let last = stripped.last, ".!?".contains(last) {
      return true
    }
    return false
  }

  // MARK: - Mic / dictation

  /// Whether the free words are gone — `kb.quota.exhausted` from the config.
  ///
  /// The 429 on the transcribe route is the authority and stays the backstop;
  /// a config is cached and can be minutes stale. This exists because being
  /// refused AFTER saying a sentence is a worse way to learn it than being
  /// told when you reach for the button. Absent flag → false, so an anonymous
  /// or old config behaves exactly as it always did.
  private var wordsExhausted: Bool {
    (kbConfig?.flags["kb.quota.exhausted"] as? Bool) ?? false
  }

  /// Send them to the screen that explains it, instead of opening the mic.
  ///
  /// The destination is named by the config (`kb.quota.screenId`), so it can
  /// move without a keyboard build — same tombstone-plus-responder-chain path
  /// the Flow arm uses, because it is the only way a keyboard opens its app.
  private func openAppForWords() {
    let screen = (kbConfig?.flags["kb.quota.screenId"] as? String) ?? "words_out"
    let d = UserDefaults(suiteName: "group.com.tulmi.app")
    d?.set("screen/\(screen)", forKey: "tulmi.kb.pendingDeepLink")
    d?.set(Date().timeIntervalSince1970 * 1000, forKey: "tulmi.kb.pendingDeepLinkAt")
    resetMicButtonAppearance()
    guard hasFullAccess else {
      // Without Full Access the keyboard cannot open its app, so the only
      // honest thing left is to say what happened where they can read it.
      setStatus(label("words_out_status", "Out of free words — open X0 Bot to get more."),
                actionable: true, blocking: true)
      return
    }
    setStatus(label("words_out_status", "Out of free words — open X0 Bot to get more."),
              actionable: true, blocking: true)
    attemptOpenApp(appURL(screen: screen)) { [weak self] _, _ in
      self?.resetMicButtonAppearance()
    }
  }

  @objc private func micTapped() {
    // A PASSWORD BOX — the tree hides the mic there (state.secured), and this
    // is the half that does not depend on the tree: a mic that opens in a
    // password field sends the password to be transcribed. A dictation
    // already running is left to its own stop.
    if hostIsSecureField() && !isStreaming && !isRecording && !flowRecording && !isHandoffActive && !micSurfaceBusy {
      sduiRenderer?.reflectDictating(false)
      setStatus(label("micSecure", "Dictation is off in password fields."), actionable: true)
      return
    }
    // OUT OF WORDS — before anything else, and before the microphone opens.
    //
    // Every mic mode below ends in a request that would be refused, so the
    // only question is whether the user finds out before or after speaking.
    // A live session already running is left alone: stopping one mid-sentence
    // to sell something is worse than letting the words already spoken land.
    if wordsExhausted && !isStreaming && !isRecording && !flowRecording && !micSurfaceBusy {
      openAppForWords()
      return
    }
    // iOS blocks the microphone inside a keyboard extension, so the ONLY
    // reliable path is Flow (the background-audio session held by the main
    // app). An ABSENT or UNKNOWN kb.mic.mode must therefore resolve to "flow";
    // the in-extension record paths run ONLY when the backend EXPLICITLY opts
    // into them:
    //   kb.mic.mode = "stream"   → live WebSocket dictation
    //   kb.mic.mode = "local"    → batch record → upload → refine
    //   kb.mic.mode = "handoff"  → hand the mic to the main app for one capture
    let mode = (kbConfig?.flags["kb.mic.mode"] as? String)?.lowercased() ?? "flow"
    switch mode {
    case "handoff":
      if isHandoffActive { cancelHandoff() } else { beginMicHandoff() }
    case "stream":
      if isStreaming { stopStreaming() } else { startStreaming() }
    case "local":
      // Explicit opt-in to in-keyboard batch recording.
      if isRecording { stopAndTranscribe() } else { startRecording() }
    default:
      // "flow" — and any ABSENT/UNKNOWN mode — the Wispr model, the only
      // reliable iOS mic. If the app already holds a live session, toggle
      // dictation right here in the keyboard. If not, open the app once to arm
      // it (the user swipes back and dictations run without leaving the keyboard).
      //
      // The mic surface (kb.mic.route = "page", off unless the server turns it on) sits
      // beside this: a recording already running through it is finished first,
      // and with no live Flow session it records right here instead of opening
      // the app. Off, or after any failure of it, this is today's code.
      if micSurfaceBusy {
        micSurfaceTapped()
        return
      }
      if flow.isSessionActive {
        if flowRecording { stopFlowDictation() } else { startFlowDictation() }
      } else if micSurfaceWanted {
        micSurfaceTapped()
      } else {
        openAppToArmFlow()
      }
    }
  }

  // MARK: - Mic surface (hidden web view; unofficial, server-switched)

  /// The server picked the page route (`kb.mic.route` = "page" with a
  /// `kb.mic.pageUrl`), the keyboard has Full Access, and it has not failed yet
  /// in this keyboard session. Absent or unknown route → false → the
  /// app-opening route, as today. The URL itself is checked again (https, one
  /// host) by TulmiMicSurface before anything loads.
  private var micSurfaceWanted: Bool {
    ((kbConfig?.flags["kb.mic.route"] as? String)?.lowercased() == "page")
      && !((kbConfig?.flags["kb.mic.pageUrl"] as? String) ?? "").isEmpty
      && hasFullAccess && !micSurfaceFailed
  }

  private func micSurfaceTapped() {
    // A tap while it is opening or uploading does nothing: there is nothing
    // to stop yet, and a second start would race the first.
    if micSurfaceStarting || micSurfaceUploading { return }
    if micSurfaceRecording { stopMicSurface() } else { startMicSurface() }
  }

  private func startMicSurface() {
    micSurfaceStarting = true
    if micSurface == nil {
      let m = TulmiMicSurface(host: view)
      m.onLimit = { [weak self] in
        guard let self = self, self.micSurfaceRecording else { return }
        self.stopMicSurface()
      }
      micSurface = m
    }
    micSurface?.start(pageURL: (kbConfig?.flags["kb.mic.pageUrl"] as? String).flatMap { URL(string: $0) }, onReady: { [weak self] in
      guard let self = self else { return }
      self.micSurfaceStarting = false
      self.micSurfaceRecording = true
      // The same "recording" look the in-keyboard recorder uses.
      self.micButton.setImage(UIImage(systemName: knobString("kb.mic.stopGlyph", "stop.fill")), for: .normal)
      self.setStatus("")
      self.sduiRenderer?.reflectDictating(true)
    }, onFail: { [weak self] error in
      self?.micSurfaceFallBack("start: \(error)")
    })
  }

  private func stopMicSurface() {
    micSurfaceRecording = false
    micSurfaceUploading = true
    micButton.setImage(brandMarkImage(), for: .normal); micButton.imageView?.startAnimating()
    sduiRenderer?.reflectDictating(false)
    setStatus("")  // transient — the text lands in the field
    micSurface?.stop { [weak self] result in
      guard let self = self else { return }
      switch result {
      case .failure(let error):
        // The words were already spoken: opening the app now would help nobody.
        // The route is marked failed, so the NEXT tap takes the app route.
        self.micSurfaceEnd(failed: true, why: "stop: \(error)")
      case .success(let fileURL):
        let targetApp = (self.kbConfig?.flags["kb.dictation.targetApp"] as? String) ?? self.hostFieldKind()
        TulmiBackend.transcribeClean(fileURL: fileURL, targetApp: targetApp,
                                     fieldKind: self.serverFieldKind(),
                                     tzOffsetMinutes: TimeZone.current.secondsFromGMT() / 60) { [weak self] result in
          DispatchQueue.main.async {
            guard let self = self else { return }
            // A keyboard that was dismissed meanwhile has already let go of this.
            guard self.micSurfaceUploading else { return }
            switch result {
            case .success(let cleaned):
              if cleaned.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty {
                // Nothing was said (or nothing was heard). Not a fault of the route.
                self.micSurfaceEnd(failed: false, why: "empty text")
                return
              }
              self.micSurfaceUploading = false
              // Same landing as stopAndTranscribe: a conversational refusal
              // is dropped, anything else is typed and flashed.
              if self.looksLikeFiller(cleaned) {
                self.setStatus("")
              } else {
                self.textDocumentProxy.insertText(cleaned)
                self.flashKeysForText(cleaned)
                self.lastInserted = cleaned
                self.lastRawTranscript = nil
                self.setStatus("")
              }
            case .failure(let error):
              // The network or the server, not the route: the next tap may try again.
              self.micSurfaceEnd(failed: false, why: "upload: \(error)")
            }
          }
        }
        // transcribeClean read the file into its request before returning.
        try? FileManager.default.removeItem(at: fileURL)
      }
    }
  }

  /// The web mic failed. Remember it for this keyboard session and do exactly
  /// what the keyboard does without it: open the app to arm Flow.
  private func micSurfaceFallBack(_ why: String) {
    NSLog("[Tailzu][micsurface] failed — falling back to the app route: %@", why)
    micSurfaceFailed = true
    micSurfaceStarting = false
    micSurfaceRecording = false
    micSurfaceUploading = false
    micSurface?.cancel()
    micButton.setImage(brandMarkImage(), for: .normal); micButton.imageView?.startAnimating()
    sduiRenderer?.reflectDictating(false)
    refreshFlowButton()
    openAppToArmFlow()
  }

  /// A recording that ended without words: put the mic back to rest and say so,
  /// without opening the app (the person has already spoken; a jump to the app
  /// now is the inconvenience this route exists to remove). `failed` marks the
  /// route itself as broken for this keyboard session, so the next tap takes
  /// the app route.
  private func micSurfaceEnd(failed: Bool, why: String) {
    NSLog("[Tailzu][micsurface] ended without words: %@", why)
    if failed { micSurfaceFailed = true }
    micSurfaceStarting = false
    micSurfaceRecording = false
    micSurfaceUploading = false
    micSurface?.cancel()
    micButton.setImage(brandMarkImage(), for: .normal); micButton.imageView?.startAnimating()
    sduiRenderer?.reflectDictating(false)
    refreshFlowButton()
    setStatus(label("voice_not_listening", "Not listening — tap the mic to try again."))
  }

  /// Let go of everything when the keyboard goes away: no callback, no
  /// fallback, no stuck state on the next appearance.
  private func micSurfaceLetGo() {
    guard micSurface != nil else { return }
    micSurfaceStarting = false
    micSurfaceRecording = false
    micSurfaceUploading = false
    micSurface?.teardown()
    micSurface = nil
  }

  // MARK: - Flow Session (background-audio mic)

  private func flowGlyph(_ key: String, _ fallback: String) -> String {
    (kbConfig?.flags[key] as? String).flatMap { $0.isEmpty ? nil : $0 } ?? fallback
  }

  /// Whether dictated words paint the field LIVE as you speak (true) or only
  /// arrive as one committed block AFTER you stop (false). This is the "button
  /// logic" the backend tunes without a rebuild — `kb.mic.liveText`. Governs the
  /// Flow path and the in-keyboard stream path alike. Default true preserves the
  /// live-typing feel when the flag is absent; the backend sets the desired
  /// value. (Note: with a batch provider like Groq there are no interim partials
  /// to begin with, so text arrives after stop regardless of this flag; the flag
  /// is what lets a streaming provider like Deepgram ALSO defer to after-stop.)
  private var micLiveText: Bool {
    (kbConfig?.flags["kb.mic.liveText"] as? Bool) ?? true
  }

  /// kb.mic.deferUntilStop — hold EVERYTHING back until the user stops, then
  /// insert the refined text once.
  ///
  /// Showing the raw transcript and then rewriting it makes the product look
  /// like it is making mistakes and correcting them: the user watches "whats
  /// up" appear and turn into "WhatsApp". Inserting only the finished sentence
  /// makes it look like it understood them. Speed is unaffected — both engines
  /// still stream while the user talks, so transcription is already done when
  /// they stop and only the writing step remains.
  ///
  /// It also removes the hardest part of the live path: nothing was ever put at
  /// the cursor, so there is no tail to match, no partial to reconcile, and no
  /// way to eat an edit the user made mid-refine.
  private var micDeferUntilStop: Bool {
    (kbConfig?.flags["kb.mic.deferUntilStop"] as? Bool) ?? true
  }

  /// Reflect the Flow Session state on the mic button + status — Wispr's exact
  /// model, all three states backend-tunable:
  ///   • no live session → a "Start Flow" affordance (distinct glyph + hint).
  ///     The first tap opens the app once to arm the background mic.
  ///   • session armed, idle → the mic. Tap to talk.
  ///   • recording → a checkmark. Tap to finish (Wispr taps ✓ to end an utterance).
  /// Called on appear, after the backend config loads, and on every transition.
  private func refreshFlowButton() {
    let mode = (kbConfig?.flags["kb.mic.mode"] as? String)?.lowercased() ?? "flow"
    // The SDUI mic renders the armed/unarmed distinction itself — feed it the
    // live session state (this hub runs on appear, arm, record, and end).
    if !["local", "stream", "handoff"].contains(mode) {
      sduiRenderer?.reflectFlowArmed(flow.isSessionActive || flowRecording || micSurfaceWanted)
    }
    guard mode == "flow" else { return }
    if flowRecording {
      micButton.imageView?.stopAnimating()
      micButton.setImage(UIImage(systemName: flowGlyph("kb.flow.stopGlyph", "checkmark")), for: .normal)
      micButton.tintColor = .black
      return
    }
    if flow.isSessionActive {
      // Armed & idle — the mic. Tap to talk. Clear any lingering Flow hint.
      micButton.setImage(brandMarkImage(), for: .normal)
      micButton.imageView?.startAnimating()
      let hint = label("flow_start_hint", "Tap to start Flow")
      let arming = label("flow_arming", "Turning on Flow — swipe back when you land in X0 Bot.")
      if statusLabel.text == hint || statusLabel.text == arming { setStatus("") }
    } else {
      // No session — this is "Start Flow", not a dictation mic. A distinct glyph
      // + a persistent hint make it obvious the first tap opens the app to arm.
      // (Backend can blank kb.flow.startGlyph→mic or flow_start_hint→"" to hide.)
      micButton.imageView?.stopAnimating()
      micButton.setImage(UIImage(systemName: flowGlyph("kb.flow.startGlyph", "bolt.fill")), for: .normal)
      micButton.tintColor = .black
      setStatus(label("flow_start_hint", "Tap to start Flow"), actionable: true)
    }
  }

  private func startFlowDictation() {
    pendingPartial = ""
    flowDictatedText = ""
    flowRecording = true
    flowTailWaits = false
    flowTailToken &+= 1                    // a still-waiting tail from the last
                                           // utterance must not write into this one
    flowDictationToken &+= 1
    // The one-shot transport uploads from the APP, which cannot see this text
    // field. Leave what's at the cursor (and where we are) in the App Group so
    // the written sentence still fits the draft it's joining — the same context
    // the streaming path passes to /v1/refine itself.
    if let ug = UserDefaults(suiteName: TulmiFlow.appGroup) {
      let contextChars = max(0, knobInt("kb.dictation.contextChars", 600))
      let before = String((textDocumentProxy.documentContextBeforeInput ?? "").suffix(contextChars))
      ug.set(before.trimmingCharacters(in: .whitespacesAndNewlines), forKey: "tulmi.flow.context")
      ug.set((kbConfig?.flags["kb.dictation.targetApp"] as? String) ?? hostFieldKind(),
             forKey: "tulmi.flow.targetApp")
      // Removed, not left, when unknown: the last field's kind must not ride
      // along with this one's words.
      if let kind = serverFieldKind() {
        ug.set(kind, forKey: "tulmi.flow.fieldKind")
      } else {
        ug.removeObject(forKey: "tulmi.flow.fieldKind")
      }
      // Which keys are up: with no internet the app reads the words itself,
      // and it has to know the language (OfflineWords.language).
      ug.set(sduiRenderer?.layoutLanguage ?? "", forKey: "tulmi.flow.layout")
      ug.removeObject(forKey: "tulmi.flow.failed")
      ug.removeObject(forKey: "tulmi.flow.preRefined")
      ug.removeObject(forKey: "tulmi.flow.reading")
    }
    let token = flowDictationToken
    let hbAtStart = flow.heartbeatStamp    // liveness baseline (see watchdog below)
    // Morph to the "finish" affordance (checkmark) — Wispr's tap-✓-to-end.
    micButton.imageView?.stopAnimating()
    micButton.setImage(UIImage(systemName: flowGlyph("kb.flow.stopGlyph", "checkmark")), for: .normal)
    micButton.tintColor = .black
    setStatus("")                          // clear the "Tap to start Flow" hint
    sduiRenderer?.reflectDictating(true)   // particles burst — recording
    flow.startDictation()                  // nudge the app to begin capturing
    // Liveness confirm (fixes "animates but records nothing" / "records with no
    // app alive"). A LIVE app keeps stamping its heartbeat ~1×/sec after we nudge
    // it, so within ~1.3s the stamp MUST advance. If it hasn't advanced — or the
    // session already reads inactive — the app is force-quit/suspended and we're
    // animating into a dead mic: bail and re-open to re-arm. This "did it advance"
    // test is what the old absolute-age check missed: a just-died app's last
    // stamp can still look fresh for a couple of seconds, so the tap slipped past.
    // kb.flow.livenessCheckMs — how long the app gets to prove it's alive.
    DispatchQueue.main.asyncAfter(deadline: .now() + knobDouble("kb.flow.livenessCheckMs", 1300) / 1000.0) { [weak self] in
      guard let self = self, self.flowRecording, token == self.flowDictationToken else { return }
      if !self.flow.isSessionActive || self.flow.heartbeatStamp == hbAtStart {
        self.abandonDeadFlowDictation()
      }
    }
  }

  /// The Flow Session turned out to be dead (app force-quit) while we were
  /// "recording". Stop the animation and re-open the app to arm a fresh session
  /// so the user isn't stuck talking to a mic that captures nothing.
  private func abandonDeadFlowDictation() {
    flowRecording = false
    sduiRenderer?.reflectMicLevel(0)
    pendingPartial = ""
    flowDictationToken &+= 1                // invalidate any in-flight watchdog
    sduiRenderer?.reflectDictating(false)
    flow.markSessionDead()
    micButton.imageView?.stopAnimating()
    micButton.setImage(UIImage(systemName: flowGlyph("kb.flow.startGlyph", "bolt.fill")), for: .normal)
    micButton.tintColor = .black
    NSLog("[Tailzu][kb] flow: session was dead (app force-quit) — waiting for a tap.")
    // DO NOT OPEN THE APP HERE.
    //
    // This runs when a dictation is found to be talking to a session that is
    // gone, which happens while the user is mid-sentence in someone else's
    // app. Re-arming means bringing Tailzu to the front, and doing that on the
    // keyboard's own initiative throws the user out of what they were writing
    // to fix a problem they did not know they had.
    //
    // The app only ever comes forward because a finger asked for it. The mic
    // is back to idle and says so; the next tap takes the ordinary path, which
    // sees no live session and opens the app exactly as it always has. One
    // tap lost, no app switch nobody asked for.
    setStatus(label("flow_dead", "Voice turned off. Tap the mic to turn it back on."), actionable: true)
  }

  private func stopFlowDictation() {
    flowRecording = false
    sduiRenderer?.reflectMicLevel(0)
    flow.stopDictation()                   // app finalizes; final lands via onTranscript
    // Back to the armed-idle mic — the session stays live for the next utterance
    // (no app trip). The final transcript still commits via onTranscript.
    micButton.setImage(brandMarkImage(), for: .normal)
    micButton.imageView?.startAnimating()
    sduiRenderer?.reflectDictating(false)
    // STOP is the signal that the thought is finished — and the only moment a
    // refine can be correct. An instruction usually arrives at the END of an
    // utterance ("...make it formal", "...write this in Marathi"), so refining
    // per sentence or per pause would commit the wrong text before the
    // instruction was ever heard. The tail may still be in flight, so give the
    // last final a beat to land before reading what was said.
    guard kbConfig?.refine ?? true else { return }
    // Nothing is at the cursor in deferred mode, so say what's happening —
    // otherwise stopping the mic looks like it lost the words.
    if micDeferUntilStop { setStatus(label("refining", "Writing…")) }
    awaitDictationTail()
  }

  /// Wait for the last of the utterance to land, then write it.
  ///
  /// The tail arrives on very different clocks depending on transport: a
  /// streamed utterance is usually complete within a beat of stop, while a
  /// one-shot utterance hasn't been transcribed AT ALL yet — the app is still
  /// uploading it. A single blind timer can't serve both, so poll for the words
  /// on the settle interval up to a hard deadline, and give up quietly if
  /// nothing ever arrives (silence, or an upload that failed).
  private func awaitDictationTail() {
    flowTailToken &+= 1
    flowTailWaits = true
    let settle = Double(kbConfig?.flags["kb.flow.settleMs"] as? Int ?? 450) / 1000.0
    let waitMs = kbConfig?.flags["kb.flow.tailWaitMs"] as? Int
      ?? (flowOneShot ? 20000 : 1200)
    flowReadingUntil = Date().addingTimeInterval(knobDouble("kb.flow.readingWaitMs", 30000) / 1000.0)
    pollDictationTail(token: flowTailToken, settle: settle,
                      deadline: Date().addingTimeInterval(Double(waitMs) / 1000.0))
  }

  /// The app says the words are all here: write them now. The settle time is
  /// for an app that cannot say so, and it was most of a second of waiting
  /// after every dictation. With nothing heard and nothing failed, the wait
  /// goes on as it was.
  private func dictationDrained() {
    guard flowTailWaits, !flowRecording else { return }
    let failed = UserDefaults(suiteName: TulmiFlow.appGroup)?.bool(forKey: "tulmi.flow.failed") == true
    guard failed || !flowDictatedText.isEmpty else { return }
    flowTailToken &+= 1
    pollDictationTail(token: flowTailToken, settle: 0, deadline: Date())
  }

  private func pollDictationTail(token: Int, settle: Double, deadline: Date) {
    DispatchQueue.main.asyncAfter(deadline: .now() + settle) { [weak self] in
      guard let self = self, self.flowTailToken == token else { return }
      // A new dictation started — that one owns the cursor now.
      guard !self.flowRecording else { return }
      // The app gave up sending the utterance. Say so rather than waiting out
      // the deadline in silence — the user needs to know the words are gone.
      let ug = UserDefaults(suiteName: TulmiFlow.appGroup)
      // No internet, and the app is reading the words on the phone: they come
      // in one piece, so the first half does not go in without the rest.
      if ug?.bool(forKey: "tulmi.flow.reading") == true, Date() < self.flowReadingUntil {
        self.pollDictationTail(token: token, settle: max(settle, 0.3), deadline: deadline)
        return
      }
      if ug?.bool(forKey: "tulmi.flow.failed") == true {
        self.flowTailWaits = false
        ug?.removeObject(forKey: "tulmi.flow.failed")
        self.setStatus(self.label("dictation_failed", "Couldn't hear that — try again"))
        KeyboardTelemetry.bump(.refineFailed)
        DispatchQueue.main.asyncAfter(deadline: .now() + knobDouble("kb.status.transientMs", 2500) / 1000.0) { [weak self] in
          guard let self = self, self.flowTailToken == token else { return }
          self.setStatus("")
        }
        return
      }
      if self.flowDictatedText.isEmpty {
        guard Date() < deadline else { self.flowTailWaits = false; self.setStatus(""); return }
        self.pollDictationTail(token: token, settle: settle, deadline: deadline)
        return
      }
      self.flowTailWaits = false
      self.refineDictation()
    }
  }

  /// True when the app buffers each utterance and sends it in one request at
  /// stop rather than streaming it. Backend's choice; the app reads the same
  /// flag when it arms the session, so the two stay in step.
  private var flowOneShot: Bool {
    (kbConfig?.flags["kb.flow.transport"] as? String) == "oneshot"
  }

  /// Refine what was just dictated — and ONLY that.
  ///
  /// This is what brings keyboard dictation up to the app's quality: the raw
  /// transcript becomes properly written text, an embedded instruction is
  /// executed instead of transcribed, the user's script is preserved, and
  /// their tone/style portrait applies. Everything the streaming path alone
  /// cannot do.
  private func refineDictation() {
    let spoken = flowDictatedText.trimmingCharacters(in: .whitespacesAndNewlines)
    flowDictatedText = ""
    guard !spoken.isEmpty else { return }
    // The words finished after the user moved into a password box: they were
    // not spoken for it, and its contents must not go to the server as context.
    if hostIsSecureField() {
      setStatus(label("micSecure", "Dictation is off in password fields."), actionable: true)
      return
    }

    // ONE-SHOT transport: the app POSTed the whole utterance to
    // /v1/transcribe-clean, which transcribes AND writes in a single call, so
    // what just arrived is already the finished sentence. Refining it again
    // would be a second pass over written text — slower, and each pass drifts
    // further from what the user actually said. Consumed once, so a stale
    // marker can never suppress the refine of a later streamed utterance.
    let ugroup = UserDefaults(suiteName: TulmiFlow.appGroup)
    let preRefined = ugroup?.bool(forKey: "tulmi.flow.preRefined") ?? false
    ugroup?.removeObject(forKey: "tulmi.flow.preRefined")
    if preRefined {
      // Live mode already put this exact text at the cursor — nothing to do.
      guard micDeferUntilStop else { return }
      textDocumentProxy.insertText(spoken + " ")
      flashKeysForText(spoken)
      lastInserted = spoken + " "
      lastRawTranscript = nil
      sduiRenderer?.resetTypingContext(tailAtBoundary: true)
      return
    }

    // DEFERRED mode put nothing at the cursor, so there is no tail to find and
    // nothing to protect — the refined sentence is simply inserted. LIVE mode
    // already wrote the raw transcript, so we must locate that exact tail and
    // replace it, and bail if the field moved under us.
    let deferred = micDeferUntilStop
    let before = textDocumentProxy.documentContextBeforeInput ?? ""
    var tailNow = ""
    if !deferred {
      tailNow = flowTail(spoken, in: before)
      guard !tailNow.isEmpty else { return }   // field changed under us; leave it
    }
    // What the user had already written. Sent as context so the model can fit
    // the new sentence to an existing draft — never rewritten.
    let priorText = deferred ? before : String(before.dropLast(tailNow.count))

    KeyboardTelemetry.bump(.refineRequested)
    sduiRenderer?.reflectRefining(true)
    if deferred { setStatus(label("refining", "Writing…")) }
    // The flag wins when an operator sets it; otherwise describe the field,
    // which is the only thing iOS can honestly say about where this is going.
    let targetApp = (kbConfig?.flags["kb.dictation.targetApp"] as? String) ?? hostFieldKind()
    let ud = UserDefaults(suiteName: TulmiFlow.appGroup)
    let pickedTone = ud?.string(forKey: "tulmi.kb.tone")
    // The shadow engine's reading, relayed by the app when the server ran two
    // engines and they disagreed. Consumed once — a stale alternative from an
    // earlier utterance must never be reconciled into this one.
    let alternative = ud?.string(forKey: "tulmi.flow.alternative")
    ud?.removeObject(forKey: "tulmi.flow.alternative")

    TulmiBackend.refine(text: spoken, targetApp: targetApp, fieldKind: serverFieldKind(),
                        tzOffsetMinutes: TimeZone.current.secondsFromGMT() / 60,
                        tone: pickedTone,
                        context: priorText.trimmingCharacters(in: .whitespacesAndNewlines),
                        alternative: alternative) { [weak self] result in
      DispatchQueue.main.async {
        guard let self = self else { return }
        self.sduiRenderer?.reflectRefining(false)
        self.setStatus("")

        // Decide what text to land. A refusal or an empty completion is a
        // failure dressed as success — treat it as one.
        var finalText: String?
        if case .success(let refined) = result {
          let clean = refined.trimmingCharacters(in: .whitespacesAndNewlines)
          if !clean.isEmpty, !self.looksLikeFiller(clean) { finalText = clean }
        } else {
          KeyboardTelemetry.bump(.refineFailed)
        }

        if deferred {
          // NOTHING is at the cursor yet, so this branch must ALWAYS insert
          // something — falling back to the raw transcript when refine failed.
          // Silently dropping a user's dictation because a network call failed
          // would be the worst outcome in the whole product.
          let text = finalText ?? spoken
          self.textDocumentProxy.insertText(text + " ")
          self.flashKeysForText(text)
          self.lastInserted = text + " "
          self.lastRawTranscript = (finalText == nil) ? nil : spoken
          self.sduiRenderer?.resetTypingContext(tailAtBoundary: true)
          return
        }

        // LIVE mode: the raw transcript is already at the cursor. Only swap it
        // when refine actually produced something better AND the tail is still
        // the last thing in the field — the user may have typed or deleted
        // while we were away, and rewriting then would eat their edit.
        guard let clean = finalText else { return }
        let ctx = self.textDocumentProxy.documentContextBeforeInput ?? ""
        let tail = self.flowTail(spoken, in: ctx)
        guard !tail.isEmpty, ctx.hasSuffix(tail) else { return }
        for _ in 0..<tail.count { self.textDocumentProxy.deleteBackward() }
        self.textDocumentProxy.insertText(clean + " ")
        self.lastInserted = clean + " "
        self.lastRawTranscript = spoken
        self.sduiRenderer?.resetTypingContext(tailAtBoundary: true)
      }
    }
  }

  /// The dictated text as it actually sits in the field (it was inserted with a
  /// trailing space, and the field may normalise whitespace). Empty when the
  /// tail no longer matches — the caller then leaves the field alone.
  private func flowTail(_ spoken: String, in context: String) -> String {
    for candidate in [spoken + " ", spoken] where context.hasSuffix(candidate) {
      return candidate
    }
    return ""
  }

  /// Open the app once to arm a Flow Session. The keyboard can't call openURL,
  /// so we drop a deep-link tombstone the app consumes on foreground (routes to
  /// the SDUI "flow_arm" screen, which calls armFlowSession) AND try the
  /// responder-chain open for an instant hop.
  private func openAppToArmFlow() {
    // kb.flow.armScreenId — the app screen that arms the session. The app
    // special-cases "flow_arm"; change it only together with the app.
    let armScreen = knobString("kb.flow.armScreenId", "flow_arm")
    let d = UserDefaults(suiteName: "group.com.tulmi.app")
    d?.set("screen/\(armScreen)", forKey: "tulmi.kb.pendingDeepLink")
    d?.set(Date().timeIntervalSince1970 * 1000, forKey: "tulmi.kb.pendingDeepLinkAt")
    // The mic is a UIButton(type:.system): tapping it toward an app-switch can
    // leave its auto-highlight stuck (the "greyed out, no response" you saw).
    // Force it back to a clean, obviously-tappable state on every tap.
    resetMicButtonAppearance()
    // The App-Group tombstone above is the guaranteed half (opening Tailzu by
    // hand also consumes it and arms Flow). Show the optimistic status now and
    // downgrade it only when BOTH open mechanisms report failure — the attempt
    // is asynchronous (extensionContext.open reports via completion handler).
    // iOS 26 refuses container-app opens from keyboards WITHOUT Full Access
    // ("unable to make sandbox extension: 2") — and a delete/reinstall silently
    // resets that toggle to OFF. Without this gate, that state is
    // indistinguishable from "the open mechanism is broken".
    guard hasFullAccess else {
      setStatus(label("full_access_required", "Enable “Allow Full Access” in Settings to use voice."),
                actionable: true, blocking: true)
      return
    }
    setStatus(label("flow_arming_return", "Turning on Flow — swipe back into your app."), actionable: true)
    attemptOpenApp(appURL(screen: armScreen)) { [weak self] opened, diag in
      guard let self = self else { return }
      // A tap that rides into an app switch can leave the system button stuck
      // in its grey highlight — clear it whenever the attempt settles.
      self.resetMicButtonAppearance()
      // OTA-switchable field diagnostics: with kb.coldOpen.debugStatus on, the
      // status bar shows the binary stamp + exactly which open path ran and
      // what iOS answered — a console-log substitute readable on the phone.
      if (self.kbConfig?.flags["kb.coldOpen.debugStatus"] as? Bool) ?? false {
        self.setStatus("\(SDUIRenderer.buildStamp) · \(diag)", actionable: true)
        return
      }
      if !opened {
        self.setStatus(self.label("flow_arm_manual", "Tap the mic again, or open X0 Bot once, to turn on voice."),
                       actionable: true)
      }
    }
    // Insurance for the same grey-mic stick when the completion is slow: UIKit
    // re-applies the highlight as the touch sequence ends, after our sync
    // reset above ran. One more pass on the next runloop turn clears it.
    DispatchQueue.main.asyncAfter(deadline: .now() + knobDouble("kb.mic.resetSecondPassMs", 600) / 1000.0) { [weak self] in
      self?.resetMicButtonAppearance()
    }
  }

  /// The containing app's URL for a screen: kb.deepLink.urlTemplate with
  /// "{screen}" replaced — the renderer's openApp action builds it the same
  /// way. The app routes tulmi://s/<id> to that SDUI screen.
  ///
  /// The template is a SERVER knob, so it goes through the same own-scheme
  /// test the renderer uses (SDUIRenderer.ownSchemeURL). A knob naming
  /// anything but one of our own schemes falls back to the compiled
  /// tulmi://s/<screen>: a keyboard may never open someone else's app
  /// (App Review 4.4.1).
  private func appURL(screen: String) -> URL? {
    let enc = screen.addingPercentEncoding(withAllowedCharacters: .urlPathAllowed) ?? screen
    let template = knobString("kb.deepLink.urlTemplate", "tulmi://s/{screen}")
    let built = template.replacingOccurrences(of: "{screen}", with: enc)
    return SDUIRenderer.ownSchemeURL(built) ?? URL(string: "tulmi://s/\(enc)")
  }

  /// Best-effort open of the containing app.
  ///
  /// GROUNDING — this is no longer folklore. An Apple DTS engineer answered
  /// exactly our case (voice keyboard opens its container app to record) on
  /// developer.apple.com/forums/thread/812091 (Jan 2026):
  ///  • ALLOWED: App Review 4.4.1's "keyboards must not launch other apps"
  ///    explicitly EXCLUDES the containing app.
  ///  • MECHANISM: walk the responder chain for the real UIApplication object
  ///    (`as? UIApplication` — NOT "first thing that answers responds(to:)")
  ///    and call the modern open(_:options:completionHandler:) ON IT, which
  ///    reports genuine success/failure via its completion handler.
  ///  • iOS 26: this REQUIRES "Allow Full Access" — without it, iOS logs
  ///    "unable to make sandbox extension: 2" and refuses the open.
  ///
  /// Post-mortems this design absorbs:
  ///  • The crash build fired the modern selector's IMP at the FIRST responder
  ///    that merely CLAIMED responds(to:) — an internal proxy with a
  ///    mismatched ABI — and passed Swift structs through a C function
  ///    pointer. Typed method call on the genuine UIApplication fixes both.
  ///  • The extensionContext.open-first variant deferred the fallback behind
  ///    an async completion, pushing it OUTSIDE the tap's user-interaction
  ///    window (iOS only honors extension-initiated switches inside it), and
  ///    ctx.open is refused for keyboards anyway. Everything here runs
  ///    synchronously inside the tap.
  ///  • Exactly ONE mechanism fires per tap — two together cancel each other
  ///    (see the field history in openURLViaResponderChain).
  /// The completion also carries a compact diagnostic of which path ran and
  /// what iOS answered ("app✓ open=NO", "app✗ legacy=YES", …) so the keyboard
  /// can display it in the field via kb.coldOpen.debugStatus.
  private func attemptOpenApp(_ url: URL?, completion: @escaping (Bool, String) -> Void) {
    guard let url = url else { completion(false, "no-url"); return }
    // THE CHOKE POINT. Every caller builds its URL from a server knob
    // (kb.deepLink.urlTemplate and friends), so the own-scheme lock is
    // enforced here, once, where iOS is actually asked to switch apps —
    // not in each of the three callers. App Review 4.4.1: a keyboard may
    // open its OWN containing app and nothing else.
    guard SDUIRenderer.isOwnSchemeURL(url) else {
      NSLog("[Tailzu][kb] cold-open refused: not one of our own schemes.")
      completion(false, "not-own-scheme"); return
    }
    var depth = 0
    var responder: UIResponder? = self
    while let r = responder {
      if let app = r as? UIApplication {
        NSLog("[Tailzu][kb] cold-open: UIApplication found in chain — calling modern open.")
        app.open(url, options: [:]) { ok in
          NSLog("[Tailzu][kb] cold-open: modern open reported %@.", ok ? "SUCCESS" : "FAILURE")
          DispatchQueue.main.async { completion(ok, "app✓@\(depth) open=\(ok ? "YES" : "NO")") }
        }
        return
      }
      depth += 1
      responder = r.next
    }
    // No UIApplication anywhere in the chain (older iOS variants) — fall back
    // to the untouched build-38 legacy path. Mutually exclusive with the
    // modern call above, so no double-fire is possible.
    NSLog("[Tailzu][kb] cold-open: no UIApplication in chain — build-38 legacy fallback.")
    let hit = openURLViaResponderChain(url)
    completion(hit, "app✗ legacy=\(hit ? "YES" : "NO")")
  }

  /// Clear any stuck highlight/dim so the mic never looks "greyed out & dead"
  /// after a tap that tried (and maybe failed) to switch apps.
  private func resetMicButtonAppearance() {
    micButton.isHighlighted = false
    micButton.alpha = 1
    micButton.backgroundColor = .white
  }

  private func beginMicHandoff() {
    guard hasFullAccess else {
      setStatus(label("full_access_required", "Enable “Allow Full Access” in Settings to use voice."), actionable: true, blocking: true)
      return
    }
    // The app records and uploads this one, and sends what is passed here as
    // its targetApp — so it is the same field description every other path
    // sends, never a guess at the host app (a keyboard cannot know it).
    let hostField = (kbConfig?.flags["kb.dictation.targetApp"] as? String) ?? hostFieldKind()
    isHandoffActive = true
    micButton.setImage(UIImage(systemName: knobString("kb.mic.stopGlyph", "stop.fill")), for: .normal)
    setStatus(handoff.isAppWarm
              ? label("mic_handoff_warm", "Speak in X0 Bot — swipe back when done")
              : label("mic_handoff_cold", "Opening X0 Bot — grant mic once, then swipe back"))
    _ = handoff.beginHandoff(hostApp: hostField) { [weak self] url in
      return self?.openURLViaResponderChain(url) ?? false
    }
  }

  private func cancelHandoff() {
    handoff.cancelPending()
    isHandoffActive = false
    micButton.setImage(brandMarkImage(), for: .normal); micButton.imageView?.startAnimating()
    setStatus("")
  }

  /// Best-effort "open a URL from a keyboard extension." Apple doesn't provide
  /// a first-class API, so we walk the responder chain for something that can
  /// open a URL. The OLD version cast each responder `as? UIApplication` — but
  /// that class almost never appears in a keyboard extension's responder chain,
  /// so it returned false and the app didn't open (the "works sometimes" bug).
  /// Match by CAPABILITY instead: any responder that RESPONDS to `openURL:`
  /// (UIApplication does) — the trick shipping keyboards (Gboard, Grammarly)
  /// actually use, and it hits far more often. Still best-effort: iOS can refuse
  /// it, which is why we ALWAYS leave the App-Group tombstone so the user
  /// opening the app by hand still arms Flow.
  @discardableResult
  private func openURLViaResponderChain(_ url: URL) -> Bool {
    // The same own-scheme lock as attemptOpenApp. This one is reachable on
    // its own (the mic hand-off passes its opener straight in), so the test
    // sits here too rather than only at the one caller.
    guard SDUIRenderer.isOwnSchemeURL(url) else {
      NSLog("[Tailzu][kb] open refused: not one of our own schemes.")
      return false
    }
    // Walk the ENTIRE responder chain and call openURL: on EVERY responder that
    // services it — build 38's mechanism, made more reliable. Build 38 stopped
    // at the FIRST responder that answered, which is often NOT the real
    // UIApplication, so it opened only "sometimes". Hitting every responder that
    // answers guarantees the real opener (UIApplication) is reached — the
    // "sometimes → reliably" difference. Requires "Allow Full Access" ON.
    //
    // TWO deliberate choices, both learned the hard way:
    //  • Match by CAPABILITY (responds(to:)), NOT `as? UIApplication`. That cast
    //    almost never matches in a keyboard extension's responder chain, so it
    //    returns false and the app never opens.
    //  • Invoke via perform(), NOT a direct app.open(_:options:completionHandler:).
    //    open() is NS_EXTENSION_UNAVAILABLE, so a direct call FAILS the real
    //    app-extension build — even though the CI's plain `swiftc -typecheck`
    //    (no -application-extension) lets it pass. perform() bypasses that at
    //    runtime and is how shipping keyboards do it.
    // FIELD HISTORY — read before touching this function again:
    //  • build 38: this exact form (legacy openURL:, FIRST responder match,
    //    stop) → opened the app on a cold tap MOST of the time, never crashed.
    //  • walk-every-responder variant → NEVER opened (a second invocation
    //    cancels the switch the first started).
    //  • modern openURL:options:completionHandler: via a runtime IMP cast →
    //    CRASHED the extension on invocation (tap → iOS swaps in the native
    //    keyboard). An extension crash is strictly worse than a refused open.
    // This is the stable ceiling for the unsupported cold-open trick; the
    // App-Group tombstone (written before this is called) remains the
    // guaranteed path, and warm-keeping makes cold taps rare.
    let sel = NSSelectorFromString("openURL:")
    var responder: UIResponder? = self
    while let r = responder {
      if r.responds(to: sel) {
        _ = r.perform(sel, with: url)
        return true
      }
      responder = r.next
    }
    return false
  }

  // MARK: - Live (streaming) dictation

  private func startStreaming() {
    // Re-entry guard: ignore a second start while one is already in flight or
    // running. requestRecordPermission is async, so without this a double-tap
    // spawns a second TulmiStream that orphans the first's engine/tap/socket.
    guard !isStreaming, !isStartingStream else { return }
    // Full Access is required for network AND mic in a keyboard extension.
    // Without it, requestRecordPermission returns false with no explanation,
    // so we check first and route the user to Settings with a clear message.
    guard self.hasFullAccess else {
      setStatus(label("full_access_required", "Enable “Allow Full Access” in Settings to use voice."), actionable: true, blocking: true)
      return
    }
    isStartingStream = true
    AVAudioSession.sharedInstance().requestRecordPermission { [weak self] granted in
      DispatchQueue.main.async {
        guard let self = self else { return }
        self.isStartingStream = false
        guard granted else {
          self.setStatus(self.label("mic_denied", "Microphone denied. Allow it in X0 Bot settings."), actionable: true, blocking: true)
          return
        }
        self.beginStreaming()
      }
    }
  }

  private func beginStreaming() {
    pendingPartial = ""
    dictatedSomething = false
    isStreaming = true
    micButton.setImage(UIImage(systemName: knobString("kb.mic.stopGlyph", "stop.fill")), for: .normal)
    setStatus("")  // transient — mic button animation is the visible cue
    sduiRenderer?.reflectDictating(true)
    let s = TulmiStream { [weak self] event in
      DispatchQueue.main.async { self?.handleStreamEvent(event) }
    }
    stream = s
    // Backend flags: kb.dictation.targetApp (default "Generic"), kb.dictation.language (default "auto")
    // The flag wins when an operator sets it; otherwise describe the field,
    // which is the only thing iOS can honestly say about where this is going.
    let targetApp = (kbConfig?.flags["kb.dictation.targetApp"] as? String) ?? hostFieldKind()
    // Flag override takes precedence (lets backend force a specific language
    // for debugging / A/B tests); otherwise use the user's chosen language
    // from the shared App Group. Empty falls through to "auto" so the STT
    // provider does language detection + code-switch handling on its own.
    let lang = (kbConfig?.flags["kb.dictation.language"] as? String) ?? TulmiBackend.language
    s.start(targetApp: targetApp, language: lang)
  }

  private func handleStreamEvent(_ event: TulmiStream.Event) {
    switch event {
    case .ready:
      setStatus("")  // transient — mic button animation is the visible cue
    case .partial(let text):
      // Same backend-tuned rule as Flow: only paint interim words live when
      // kb.mic.liveText is on; otherwise wait for the final (after-stop).
      if micLiveText { replacePartial(with: text) }
    case .finalText(let text):
      commitFinal(text)
    case .error(let msg):
      // A 401/unauthorized means the shared token expired. Batch would fail the
      // same way, so DON'T silently fall back to it — tell the user to reopen
      // the app once, which re-shares a fresh token on foreground.
      let lower = msg.lowercased()
      if lower.contains("unauthorized") || lower.contains("invalid or missing token") {
        endStreaming()
        setStatus(label("auth_expired", "Open X0 Bot once to sign in again"), actionable: true, blocking: true)
        return
      }
      // The WebSocket dropped BEFORE we committed a word. The OLD behavior fell
      // back to in-extension batch recording — but iOS blocks the microphone
      // inside a keyboard extension, so that recorder captures nothing. Rather
      // than a dead silent fallback, end cleanly and point the user at the main
      // app (which CAN hold the mic). Once a partial has landed we instead keep
      // that text and surface the generic error below.
      if !dictatedSomething && pendingPartial.isEmpty {
        endStreaming()
        setStatus(label("stream_lost_open_app", "Open X0 Bot once to use voice, then try again."), actionable: true)
        return
      }
      setStatus(label("voice_not_listening", "Not listening — tap the mic to try again."))
      endStreaming()
    case .closed:
      // A partial may still be sitting in the field that never got its
      // finalizing "final" (socket closed right after the last partial). It's
      // real dictated text already at the cursor — treat it as committed so the
      // tail isn't dropped and refine still runs over it.
      if !pendingPartial.isEmpty {
        dictatedSomething = true
        pendingPartial = ""
      }
      endStreaming()
      if dictatedSomething && (kbConfig?.refine ?? true) { refineTapped() }
      dictatedSomething = false
    }
  }

  private func replacePartial(with text: String) {
    // Live words never go into a password box the user moved into mid-dictation.
    if hostIsSecureField() { return }
    let proxy = textDocumentProxy
    for _ in 0..<pendingPartial.count { proxy.deleteBackward() }
    proxy.insertText(text)
    pendingPartial = text
    // Dictation rewrote the tail — the renderer's typed-word tracker is void.
    sduiRenderer?.resetTypingContext()
  }

  // Conversational refusal/clarification the STT/refine can emit on silence
  // ("I didn't catch that", "say that again", "no speech detected"). The server
  // now filters these, but this is the last line of defense: such a string must
  // NEVER land on the typepad. Precise + length-bounded so a real short
  // dictation is never dropped. Mirrors the backend looksLikeMeta guard.
  //
  // kb.dictation.fillerPatterns (case-insensitive regexes) and
  // kb.dictation.fillerMaxLen come from the server; the lists below are the
  // fallback. Compiled once per distinct list, not per check.
  private var fillerCache: (source: [String], compiled: [NSRegularExpression])?
  private var fillerPatterns: [NSRegularExpression] {
    let pats = knobStrings("kb.dictation.fillerPatterns", [
      "\\bi (didn'?t|couldn'?t|can'?t|could not|did not) (catch|hear|understand|make out) (that|it|you|anything)\\b",
      "\\bi (don'?t|didn'?t) get anything\\b",
      "\\b(could|can) you (say (that|it) again|repeat that)\\b",
      "\\bsay (that|it) again\\b",
      "\\b(please )?repeat that\\b",
      "\\bno (speech|audio|input|sound) (was )?(detected|found|received|captured)\\b",
      "\\bnothing (was said|to transcribe|was detected|was captured)\\b",
    ])
    if let c = fillerCache, c.source == pats { return c.compiled }
    let compiled = pats.compactMap { try? NSRegularExpression(pattern: $0, options: .caseInsensitive) }
    fillerCache = (pats, compiled)
    return compiled
  }

  private func looksLikeFiller(_ text: String) -> Bool {
    let t = text.trimmingCharacters(in: .whitespacesAndNewlines)
    guard !t.isEmpty, t.count <= knobInt("kb.dictation.fillerMaxLen", 140) else { return false }
    let r = NSRange(t.startIndex..., in: t)
    return fillerPatterns.contains { $0.firstMatch(in: t, options: [], range: r) != nil }
  }

  /// Remove whatever provisional partial is currently showing at the cursor.
  private func clearPendingPartial() {
    guard !pendingPartial.isEmpty else { return }
    let proxy = textDocumentProxy
    for _ in 0..<pendingPartial.count { proxy.deleteBackward() }
    pendingPartial = ""
  }

  private func commitFinal(_ text: String) {
    let trimmed = text.trimmingCharacters(in: .whitespacesAndNewlines)
    // Empty final = the utterance finalized to nothing (silence/noise). Never
    // insert a bare space; and clear any provisional partial so noise can't get
    // stranded at the cursor. (The server now sends an empty final for exactly
    // this — a sanitized-to-nothing segment.)
    guard !trimmed.isEmpty else { clearPendingPartial(); return }
    // Never commit a conversational refusal to the typepad — drop it and wipe
    // the provisional partial it was replacing.
    guard !looksLikeFiller(trimmed) else { clearPendingPartial(); return }
    let inserted = text.hasSuffix(" ") ? text : text + " "
    // Deferred mode: keep the words, show nothing. The finished sentence lands
    // in one piece when the user stops (see refineDictation).
    guard !micDeferUntilStop else {
      clearPendingPartial()
      dictatedSomething = true
      flowDictatedText += inserted
      // A final that lands AFTER the mic stopped has nothing scheduled to write
      // it — the tail wait may already have run out. Re-arm on it. This is what
      // keeps a slow arrival (a one-shot upload, a late streamed tail) from
      // being accumulated and then silently dropped, whatever the keyboard
      // believed about the transport.
      if !flowRecording, kbConfig?.refine ?? true { awaitDictationTail() }
      return
    }
    // Live mode, and the focus is now a password box: nothing goes in there.
    if hostIsSecureField() { pendingPartial = ""; return }
    let proxy = textDocumentProxy
    for _ in 0..<pendingPartial.count { proxy.deleteBackward() }
    proxy.insertText(inserted)
    flashKeysForText(inserted)
    pendingPartial = ""
    dictatedSomething = true
    flowDictatedText += inserted
    // The commit always ends with a trailing space → clean word boundary.
    sduiRenderer?.resetTypingContext(tailAtBoundary: true)
    // Track for the top-bar UNDO. Multiple finals in one session collapse to
    // "undo the most recent final" — matches user expectation of "take back
    // what just appeared".
    lastInserted = inserted
    lastRawTranscript = nil
  }

  private func stopStreaming() {
    // Don't tear down yet. finish() stops the mic and asks the server to flush
    // the speech engine's final tail + send "done" — we keep the socket AND the
    // stream reference alive so those tail segments still land at the cursor.
    // Teardown happens when .closed arrives (handleStreamEvent) or finish()'s
    // watchdog fires. Tearing down here (the old behaviour) cancelled the socket
    // before the tail arrived → truncated endings.
    guard let s = stream else { endStreaming(); return }
    setStatus(label("transcribing", "Finishing…"))
    s.finish()
  }

  private func endStreaming() {
    isStreaming = false
    // Stop mic capture + audio session on EVERY teardown path. The .error and
    // .closed events land here WITHOUT going through finish()/cancel(), so
    // without this the AVAudioEngine tap and audio session stay live (mic hot,
    // other-app audio not restored) until nondeterministic dealloc — and it can
    // race the local-record fallback that re-activates the session. cancel() is
    // idempotent, so calling it after a graceful finish() (stopStreaming) is safe.
    stream?.cancel()
    stream = nil
    micButton.setImage(brandMarkImage(), for: .normal); micButton.imageView?.startAnimating()
    if statusLabel.text == label("transcribing", "Finishing…") { setStatus("") }
    sduiRenderer?.reflectDictating(false)
  }

  private func startRecording() {
    // Synchronous re-entry guard (mirrors isStartingStream): a fast double-tap
    // would otherwise clear the async requestRecordPermission twice and spawn a
    // second AVAudioRecorder that orphans the first's mic/engine. Bail if a
    // start is already in flight or a recording is live.
    guard !isRecording, !isStartingRecording else { return }
    // Every early-return path below must call bailDictating() so the SDUI
    // mic button flips back to idle and the next tap can start again.
    // Without this, state.dictating stays true after a bail and the second
    // tap dispatches stopDictation into a no-op branch (isRecording=false)
    // — that's exactly the symptom the user reported: "line-on-orange shows
    // but nothing lands in the field and no POST hits the backend."
    guard self.hasFullAccess else {
      setStatus(label("full_access_required", "Enable “Allow Full Access” in Settings to use voice."), actionable: true, blocking: true)
      bailDictating()
      return
    }
    isStartingRecording = true
    let session = AVAudioSession.sharedInstance()
    session.requestRecordPermission { [weak self] granted in
      DispatchQueue.main.async {
        guard let self = self else { return }
        self.isStartingRecording = false
        guard granted else {
          self.setStatus(self.label("mic_denied_settings", "Microphone denied. Open X0 Bot settings to allow it."), actionable: true, blocking: true)
          self.bailDictating()
          return
        }
        self.beginRecording(session: session)
      }
    }
  }

  /// Reset the SDUI dictating state so the mic button flips back to idle
  /// after a permission/config/hardware bail. Also mirrored into the
  /// state so any binding reading state.dictating re-evaluates.
  private func bailDictating() {
    sduiRenderer?.reflectDictating(false)
  }

  private func beginRecording(session: AVAudioSession) {
    let url = FileManager.default.temporaryDirectory.appendingPathComponent("tulmi_rec.m4a")
    // Backend flags:
    //   kb.audio.sampleRate  (default 16000) — Hz
    //   kb.audio.channels    (default 1)
    //   kb.audio.quality     (default "high") — min/low/medium/high/max
    // (Format is fixed AAC — changing it requires a native filename change too.)
    let flags = kbConfig?.flags ?? [:]
    let sr = flags["kb.audio.sampleRate"] as? Double ?? 16000
    let ch = flags["kb.audio.channels"] as? Int ?? 1
    let quality: AVAudioQuality = {
      switch (flags["kb.audio.quality"] as? String ?? "high").lowercased() {
      case "min":    return .min
      case "low":    return .low
      case "medium": return .medium
      case "max":    return .max
      default:       return .high
      }
    }()
    let settings: [String: Any] = [
      AVFormatIDKey: Int(kAudioFormatMPEG4AAC),
      AVSampleRateKey: sr,
      AVNumberOfChannelsKey: ch,
      AVEncoderAudioQualityKey: quality.rawValue,
    ]

    // Configure the session for the given category/mode and actually START a
    // recorder. Returns the LIVE recorder, or nil if the route didn't come up
    // so the caller can retry with a plainer category.
    //
    // Key point: inside a keyboard extension a category can be ACCEPTED (no
    // throw) yet still fail to provision a mic input — so `record() == false`
    // is a real, recoverable failure, not just a thrown error. The old code
    // only fell back when setCategory THREW, so a non-functional .voiceChat IO
    // dead-ended at "Not listening — tap the mic to try again.". We also prepareToRecord() to warm
    // the input route (record() right after setActive can otherwise return
    // false before the route settles).
    func tryStart(_ category: AVAudioSession.Category, _ mode: AVAudioSession.Mode) -> AVAudioRecorder? {
      do {
        try session.setCategory(category, mode: mode, options: [.duckOthers])
        try session.setActive(true)
        let r = try AVAudioRecorder(url: url, settings: settings)
        r.delegate = self
        // Metering on so we can drive voice-reactive UI (mic art speed follows
        // level, same behavior as the main app's dictation screen).
        r.isMeteringEnabled = true
        r.prepareToRecord()
        if r.record() { return r }
        r.stop()
      } catch {
        // fall through — the caller retries with a plainer session
      }
      return nil
    }

    // 1) OS voice-processing (.voiceChat → AEC/NS/AGC) for clean speech in a
    //    noisy room. 2) If that route won't come up in the extension, reset the
    //    session and retry with a plain capture session.
    var recorder = tryStart(.playAndRecord, .voiceChat)
    if recorder == nil {
      try? session.setActive(false)
      recorder = tryStart(.record, .default)
    }
    guard let live = recorder else {
      // Both routes failed — the extension couldn't provision a mic input
      // (record() == false). In a keyboard this almost always means "Allow
      // Full Access" is OFF (or the host app revoked it). Surface a clear,
      // actionable message rather than a cryptic code or silent dead mic.
      NSLog("[Tailzu][kb] beginRecording: both audio routes failed (record()==false) — likely Full Access off / host blocked mic")
      setStatus(
        label("mic_unavailable", "Couldn’t start the mic. Turn on “Allow Full Access” in Settings › General › Keyboard › Keyboards › X0 Bot."),
        actionable: true, blocking: true,
      )
      cleanupRecorder()
      bailDictating()
      return
    }

    audioRecorder = live
    recordingURL = url
    isRecording = true
    micButton.setImage(UIImage(systemName: knobString("kb.mic.stopGlyph", "stop.fill")), for: .normal)
    setStatus("")  // transient — mic button animation is the visible cue
    sduiRenderer?.reflectDictating(true)
  }

  private func stopAndTranscribe() {
    isRecording = false
    micButton.setImage(brandMarkImage(), for: .normal); micButton.imageView?.startAnimating()
    sduiRenderer?.reflectDictating(false)
    audioRecorder?.stop()
    try? AVAudioSession.sharedInstance().setActive(false)

    guard let url = recordingURL,
          FileManager.default.fileExists(atPath: url.path) else {
      setStatus(label("voice_not_listening", "Not listening — tap the mic to try again."))
      cleanupRecorder()
      return
    }
    setStatus("")  // transient — refined text will land in the field
    let fileURL = url

    // The flag wins when an operator sets it; otherwise describe the field,
    // which is the only thing iOS can honestly say about where this is going.
    let targetApp = (kbConfig?.flags["kb.dictation.targetApp"] as? String) ?? hostFieldKind()
    TulmiBackend.transcribeClean(fileURL: fileURL, targetApp: targetApp,
                                 fieldKind: serverFieldKind(),
                                 tzOffsetMinutes: TimeZone.current.secondsFromGMT() / 60) { [weak self] result in
      DispatchQueue.main.async {
        guard let self = self else { return }
        switch result {
        case .success(let cleaned):
          // Drop a conversational refusal to nothing rather than typing it into
          // the field — same last-line-of-defense guard as the streaming path.
          if self.looksLikeFiller(cleaned) {
            self.setStatus("")
          } else {
            self.textDocumentProxy.insertText(cleaned)
            self.flashKeysForText(cleaned)
            self.lastInserted = cleaned
            self.lastRawTranscript = nil
            self.setStatus("")
          }
        case .failure(let error):
          self.setStatus(self.statusForBackendError(error), actionable: true, blocking: self.isBlockingBackendError(error))
        }
        self.cleanupRecorder()
      }
    }
    // transcribeClean read the file into its request before returning: what
    // was said is not kept on disk past this point.
    try? FileManager.default.removeItem(at: fileURL)
  }

  private func cleanupRecorder() {
    audioRecorder = nil
    recordingURL = nil
  }

  /// Map a backend error to a user-facing status. A 401 means the token the
  /// main app shared into the Keychain has expired — the keyboard can't refresh
  /// a Supabase session itself, so the fix is to open the app once (which
  /// re-shares a fresh token on foreground). Everything else is the generic
  /// "backend unavailable" copy.
  ///
  /// Which status each failure shows is the server's: kb.errors.statusByCode
  /// maps an HTTP code ("401"), a class ("5xx") or "network" (no response at
  /// all) to a label key. A code the map doesn't name shows nothing — the
  /// old "generic hiccup is cosmetic" rule, now the server's to change.
  /// Signed out or out of words: voice stays blocked until the user acts in
  /// the app, so the status line may say so.
  private func isBlockingBackendError(_ error: Error) -> Bool {
    if case TulmiBackend.BackendError.http(let code, _) = error { return code == 401 || code == 429 }
    return false
  }

  private func statusForBackendError(_ error: Error) -> String {
    let map: [String: String] = {
      if let raw = kbConfig?.flags["kb.errors.statusByCode"] as? [String: Any] {
        return raw.compactMapValues { $0 as? String }
      }
      return ["401": "auth_expired", "429": "words_out_status", "5xx": "voice_unavailable"]
    }()
    let key: String?
    if case TulmiBackend.BackendError.http(let code, _) = error {
      key = map[String(code)] ?? map["\(code / 100)xx"]
    } else {
      key = map["network"]
    }
    guard let k = key, !k.isEmpty else { return "" }
    return statusText(forLabelKey: k)
  }

  /// The copy for a status label key, with the literal each one has always
  /// had as its fallback.
  private func statusText(forLabelKey key: String) -> String {
    switch key {
    case "auth_expired":        return label("auth_expired", "Open X0 Bot once to sign in again")
    case "words_out_status":    return label("words_out_status", "Out of free words — open X0 Bot to get more.")
    case "voice_unavailable":   return label("voice_unavailable", "Voice is unavailable right now — try again soon.")
    case "voice_not_listening": return label("voice_not_listening", "Not listening — tap the mic to try again.")
    case "dictation_failed":    return label("dictation_failed", "Couldn't hear that — try again")
    default:                    return kbConfig?.labels[key] ?? ""
    }
  }

  // MARK: - Refine

  @objc private func refineTapped() {
    // Refine reads the whole field and sends it to the server. In a password
    // box that is the password.
    if hostIsSecureField() {
      sduiRenderer?.reflectRefining(false)
      setStatus(label("refineSecure", "Refine is off in password fields."), actionable: true)
      return
    }
    let proxy = textDocumentProxy
    let before = proxy.documentContextBeforeInput ?? ""
    let after = proxy.documentContextAfterInput ?? ""
    let full = (before + after).trimmingCharacters(in: .whitespacesAndNewlines)
    guard !full.isEmpty else {
      // Nothing to refine — do NOT print instructions onto the typepad. Just a
      // tiny haptic nudge so the tap isn't silent, and bail. The renderer set
      // "refining" when the key was pressed; put it back.
      sduiRenderer?.reflectRefining(false)
      if hasFullAccess { selectionHaptic.selectionChanged() }
      return
    }
    setStatus("")  // transient — refined text will land in the field
    KeyboardTelemetry.bump(.refineRequested)
    sduiRenderer?.reflectRefining(true)

    // The flag wins when an operator sets it; otherwise describe the field,
    // which is the only thing iOS can honestly say about where this is going.
    let targetApp = (kbConfig?.flags["kb.dictation.targetApp"] as? String) ?? hostFieldKind()
    // The tone the user picked on the keyboard's pill (tone ID, App Group) —
    // sent explicitly so refine matches the pill even before the keyboard's
    // fire-and-forget PUT /v1/personality save has landed server-side.
    let pickedTone = UserDefaults(suiteName: TulmiFlow.appGroup)?.string(forKey: "tulmi.kb.tone")
    TulmiBackend.refine(text: full, targetApp: targetApp, fieldKind: serverFieldKind(),
                        tzOffsetMinutes: TimeZone.current.secondsFromGMT() / 60,
                        tone: pickedTone) { [weak self] result in
      DispatchQueue.main.async {
        guard let self = self else { return }
        switch result {
        case .success(let refined):
          // If refine came back as a conversational refusal, DON'T apply it —
          // replacing would wipe the user's field text with the refusal. Leave
          // the original text untouched (drop the bad refine to nothing).
          if self.looksLikeFiller(refined) {
            self.setStatus("")
          } else {
            self.replaceFieldText(before: before, after: after, with: refined)
            self.setStatus("")
          }
        case .failure(let error):
          KeyboardTelemetry.bump(.refineFailed)
          self.setStatus(self.statusForBackendError(error), actionable: true, blocking: self.isBlockingBackendError(error))
        }
        self.sduiRenderer?.reflectRefining(false)
      }
    }
  }

  private func replaceFieldText(before: String, after: String, with newText: String) {
    let proxy = textDocumentProxy
    proxy.adjustTextPosition(byCharacterOffset: after.count)
    for _ in 0..<(before.count + after.count) { proxy.deleteBackward() }
    proxy.insertText(newText)
    flashKeysForText(newText)
    // Track for UNDO: keep the pre-refine text as "raw" so a single undo tap
    // reverts refine back to what the user originally had.
    lastInserted = newText
    lastRawTranscript = before + after
  }

  // MARK: - Key flash on response arrival

  /// Fired whenever a refined / transcribed response lands at the cursor.
  /// Runs a staggered orange flash across the keys that spell out the
  /// arriving text — a visible "the keyboard just typed that" signal that
  /// echoes the response in the physical space the user is looking at
  /// (the keys), not the text field (which is in another app entirely).
  ///
  /// Backend flags (all optional, sensible defaults baked in):
  ///   kb.flash.color            — hex accent (default = the keyboard's
  ///                                accent color)
  ///   kb.flash.durationMs       — how long each key stays orange
  ///                                (default 260ms)
  ///   kb.flash.staggerMs        — delay between successive letters
  ///                                (default 32ms — feels like ~30wpm)
  ///   kb.flash.enabled          — false → no-op the whole feature
  private func flashKeysForText(_ text: String) {
    let flags = kbConfig?.flags ?? [:]
    if (flags["kb.flash.enabled"] as? Bool) == false { return }

    let colorHex = flags["kb.flash.color"] as? String ?? kbConfig?.accent ?? "#8E8E93"
    let flashColor = UIColor(tulmiHex: colorHex)
    let durationMs = flags["kb.flash.durationMs"] as? Double ?? 260
    let staggerMs = flags["kb.flash.staggerMs"] as? Double ?? 32
    let duration = durationMs / 1000.0
    let stagger = staggerMs / 1000.0

    // Cap at a reasonable length so a paragraph-long refine doesn't queue
    // 500 animations — the eye reads "typing wave" in the first ~30 keys.
    let charLimit = max(0, knobInt("kb.flash.maxChars", 40))
    let chars = Array(text.lowercased().prefix(charLimit))

    for (i, ch) in chars.enumerated() {
      let delay = Double(i) * stagger
      DispatchQueue.main.asyncAfter(deadline: .now() + delay) { [weak self] in
        self?.flashKey(matching: ch, color: flashColor, duration: duration)
      }
    }
  }

  /// Locate the on-screen key that would insert `char` and briefly tint it.
  /// Space is the space bar; letters map by title; unknown chars are ignored
  /// (they'd need a page switch to be visible; the flash still adds up on
  /// letters even if a few chars miss).
  private func flashKey(matching char: Character, color: UIColor, duration: TimeInterval) {
    let target: UIButton?

    if char == " " {
      // Space is one of the persistent bottom-row buttons.
      target = bottomKeys.first(where: { $0.currentTitle == " " || $0.titleLabel?.text?.trimmingCharacters(in: .whitespaces).isEmpty == true })
    } else {
      // Letters: match by button title (case-insensitive, ignoring shift state).
      let want = String(char)
      target = allKeys.first { btn in
        (btn.currentTitle ?? "").lowercased() == want
      }
    }

    guard let btn = target else { return }
    let restore = btn.backgroundColor ?? .clear
    UIView.animate(withDuration: 0.08, animations: {
      btn.backgroundColor = color
    }, completion: { _ in
      UIView.animate(withDuration: duration - 0.08, delay: 0, options: [.curveEaseOut], animations: {
        btn.backgroundColor = restore
      })
    })
  }

  // MARK: - Status

  private func setStatus(_ text: String, actionable: Bool = false, blocking: Bool = false) {
    // ALWAYS log to the device console (Console.app / Xcode) — even when the
    // banner is suppressed — so a mic that bails is DIAGNOSABLE. Suppressing
    // every on-screen string made all failures invisible; this keeps the trail.
    if !text.isEmpty { NSLog("[Tailzu][kb] status: %@", text) }
    // NO TEXT BY THE MIC unless voice cannot work at all. Chatter
    // ("Listening…", "Finishing…") never showed; now hints ("Tap to start
    // Flow", "Turning on Flow…") and one-off refusals don't either — the mic
    // and the keys are the feedback, and the mic tap itself opens the app
    // when that is what it takes. What still shows is what blocks voice until
    // the user acts somewhere else: Allow Full Access, the microphone
    // permission, signing in again, running out of words. kb.status.show is
    // the server's switch: "blocking" (default), "all" (every actionable
    // message, as before), or "none".
    let show: Bool = {
      guard !text.isEmpty else { return false }
      switch knobString("kb.status.show", "blocking") {
      case "none": return false
      case "all":  return actionable || blocking
      default:     return blocking
      }
    }()
    statusLabel.text = show ? text : ""
    statusLabel.isHidden = !show
    sduiRenderer?.reflectStatus(show ? text : "")
  }

  override func textWillChange(_ textInput: UITextInput?) {}

  // Stop any in-flight recording / timers if the keyboard goes away.
  override func viewWillDisappear(_ animated: Bool) {
    super.viewWillDisappear(animated)
    // The extension can be killed the moment it's dismissed, so write the tail
    // of this session's counters now instead of waiting for the throttle.
    KeyboardTelemetry.flushToDisk()
    // This controller outlives the appearance: a sheet left open now would sit
    // in memory, invisible, until the next open replaced it.
    sduiRenderer?.releaseTransientViews()
    deleteTimer?.invalidate()
    deleteTimer = nil
    if isRecording {
      isRecording = false
      audioRecorder?.stop()
      _ = audioRecorder?.deleteRecording()   // abandoned: nothing said stays on disk
      try? AVAudioSession.sharedInstance().setActive(false)
      cleanupRecorder()
      bailDictating()   // flip the SDUI mic button back to idle
      setStatus("")
    }
    if isStreaming {
      stream?.cancel()
      endStreaming()    // already resets the SDUI dictating state
      setStatus("")
    }
    // Flow / handoff can also be mid-flight when the keyboard is dismissed. Reset
    // their state + UI so the mic button doesn't reappear stuck in "recording" on
    // the next appearance.
    if flowRecording {
      flowRecording = false
      pendingPartial = ""
    }
    micSurfaceLetGo()
    sduiRenderer?.reflectMicLevel(0)
    isHandoffActive = false
    sduiRenderer?.reflectDictating(false)
  }

  /// THE TRIAL ENDS HERE, and nowhere else.
  ///
  /// The keyboard was dismissed and the view is gone: the config on trial ran
  /// a whole session without taking the extension down. viewWillDisappear is
  /// too early to be a clean finish — the teardown below it (a recording
  /// being stopped, an audio session going inactive, the tree being released)
  /// is exactly where a session can still die — and the 20 second timer this
  /// replaces could not see a memory death at all.
  override func viewDidDisappear(_ animated: Bool) {
    super.viewDidDisappear(animated)
    configSurvived()
  }
}

// MARK: - Hex color helper

extension UIColor {
  /// True for light colors (so callers can pick black vs white text for contrast).
  var tulmiIsLight: Bool {
    var r: CGFloat = 0, g: CGFloat = 0, b: CGFloat = 0, a: CGFloat = 0
    getRed(&r, green: &g, blue: &b, alpha: &a)
    return (0.299 * r + 0.587 * g + 0.114 * b) > 0.6
  }

  /// Parse "#rrggbb" or "#rrggbbaa" (server theme tokens) into a UIColor.
  /// 8-char adds the trailing alpha byte (0-255). Falls back to gray on
  /// anything else — the SDUI schema uses hex strings throughout.
  convenience init(tulmiHex hex: String) {
    var s = hex.trimmingCharacters(in: .whitespacesAndNewlines)
    if s.hasPrefix("#") { s.removeFirst() }
    var rgb: UInt64 = 0
    if s.count == 6, Scanner(string: s).scanHexInt64(&rgb) {
      self.init(
        red: CGFloat((rgb & 0xFF0000) >> 16) / 255.0,
        green: CGFloat((rgb & 0x00FF00) >> 8) / 255.0,
        blue: CGFloat(rgb & 0x0000FF) / 255.0,
        alpha: 1
      )
      return
    }
    if s.count == 8, Scanner(string: s).scanHexInt64(&rgb) {
      self.init(
        red: CGFloat((rgb & 0xFF000000) >> 24) / 255.0,
        green: CGFloat((rgb & 0x00FF0000) >> 16) / 255.0,
        blue: CGFloat((rgb & 0x0000FF00) >> 8) / 255.0,
        alpha: CGFloat(rgb & 0x000000FF) / 255.0
      )
      return
    }
    self.init(white: 0.15, alpha: 1)
  }
}

// MARK: - SDUI host bridge

/// UIInputViewAudioFeedback conformance — required for playInputClick() to
/// actually play the system click. Returning true whenever Full Access is on
/// lets Apple respect the user's "Keyboard Feedback → Sound" toggle. When
/// Full Access is off, the sound API silently no-ops anyway.
extension KeyboardViewController: UIInputViewAudioFeedback {
  var enableInputClicksWhenVisible: Bool { hasFullAccess }
}

/// The renderer holds `self` weakly and calls into these host hooks so that
/// dictation / refine / text-proxy semantics stay in the existing code path.
extension KeyboardViewController: KBHostControllerProtocol {
  var hostTextDocumentProxy: UITextDocumentProxy { textDocumentProxy }
  var hostHasFullAccess: Bool { hasFullAccess }
  var hostExtensionContext: NSExtensionContext? { extensionContext }

  func hostLabel(_ key: String, _ fallback: String) -> String { label(key, fallback) }

  func hostStartDictation() {
    // Route through the same entry point the mic button uses so the streaming
    // vs file-based branch is chosen from cfg.liveVoice.
    if !isStreaming && !isRecording {
      micTapped()
    }
  }
  func hostStopDictation() {
    // Symmetric with the mode dispatch in micTapped(): stop whichever mic path
    // is actually live. Flow + handoff were missing, so a stop tap in those
    // modes fell through to the "not listening" branch and could never end the
    // session (Flow in particular could not be stopped at all).
    if micSurfaceRecording { stopMicSurface() }
    else if flowRecording { stopFlowDictation() }
    else if isHandoffActive { cancelHandoff() }
    else if isStreaming { stopStreaming() }
    else if isRecording { stopAndTranscribe() }
    else {
      // Neither flag is set — startRecording bailed silently before
      // isRecording could flip true (Full Access off / mic permission
      // denied / AVAudioSession threw). The SDUI mic button was flipped
      // optimistically to state.dictating=true on tap 1, so we MUST reset
      // it here or the icon stays as "recording" forever. Also surface a
      // status so the user knows what happened.
      NSLog("[Tailzu] hostStopDictation: neither streaming nor recording — resetting SDUI dictating state.")
      sduiRenderer?.reflectDictating(false)
      if statusLabel.text?.isEmpty ?? true {
        setStatus(label("voice_not_listening", "Not listening — tap the mic to try again."))
      }
    }
  }
  func hostRunRefine() { refineTapped() }
  func hostAdvanceInputMode() { advanceToNextInputMode() }
  func hostPresent(_ vc: UIViewController) {
    present(vc, animated: true, completion: nil)
  }

  /// The current field's autocap trait, read via the text-input traits on the
  /// text document proxy. Defaults to `.sentences` (Apple's default) when the
  /// proxy doesn't expose the trait.
  func hostAutocapitalizationType() -> UITextAutocapitalizationType {
    (textDocumentProxy as? UITextInputTraits)?.autocapitalizationType ?? .sentences
  }

  /// The current field's returnKeyType. Same lookup path — mirrors what
  /// Apple's system keyboard reads to render "Go / Send / Search / Done…"
  /// with the system-blue accent on action keys.
  func hostReturnKeyType() -> UIReturnKeyType {
    (textDocumentProxy as? UITextInputTraits)?.returnKeyType ?? .default
  }

  /// Does this field only accept numbers?
  ///
  /// The keyboard types Apple exposes for numeric entry. `.numbersAndPunctuation`
  /// is deliberately NOT here: it accepts text too, and swapping a user into a
  /// dialer for a field that takes both takes away more than it gives.
  /// What KIND of field this is — the honest iOS answer to "where is this
  /// text going?".
  ///
  /// A keyboard extension cannot learn its host app: Apple exposes no public
  /// API for it, and the tricks that exist are private and a rejection. So
  /// targetApp has always been the constant "Generic" here, while the Android
  /// keyboard reads the real package name and sends it. The writer was
  /// adapting to context on one platform and flying blind on the other.
  ///
  /// But the field itself declares a great deal, through traits iOS DOES
  /// expose and this keyboard already reads. A search field wants a query, not
  /// a polite sentence. A URL or email field wants no prose at all. A Send
  /// button means a message to a person. That is most of what the app name was
  /// being used to infer, available without guessing and without a private API.
  func hostFieldKind() -> String {
    // THE WORDS FOR THE FIELD ARE THE SERVER'S to write, from the fieldKind
    // enum sent beside them (serverFieldKind; the backend's describeField).
    // With kb.field.prose off this says only "Generic", as targetApp did
    // before the field was read, and the keyboard sends no English of its own
    // to the writer. On, as today, these words go too, for servers that read them.
    if !knobBool("kb.field.prose", true) { return "Generic" }
    let traits = textDocumentProxy as UITextInputTraits
    switch traits.keyboardType ?? .default {
    case .emailAddress: return "an email address field"
    case .URL, .webSearch: return "a URL or web search field"
    case .numberPad, .phonePad, .decimalPad, .asciiCapableNumberPad: return "a number field"
    case .twitter: return "a social post"
    default: break
    }
    switch traits.returnKeyType ?? .default {
    case .search, .google, .yahoo: return "a search field"
    case .send: return "a message being sent to a person"
    case .join, .route, .emergencyCall: return "a short form field"
    case .next, .continue: return "one field of a longer form"
    default: return "a text field"
    }
  }

  /// The same field, as the server's fieldKind enum (search | url | email |
  /// number | phone | name | address | message | text), sent beside targetApp
  /// on every call that writes text. targetApp keeps the prose description
  /// above (older servers read it); this is the machine-readable twin, and it
  /// can also use textContentType, which hostFieldKind() never looked at.
  ///
  /// Nil in a password field: it says nothing about itself. iOS gives a
  /// keyboard no placeholder, so there is no fieldLabel to go with it.
  func serverFieldKind() -> String? {
    if hostIsSecureField() { return nil }
    let traits = textDocumentProxy as UITextInputTraits
    let keyboard = traits.keyboardType ?? .default
    let returnKey = traits.returnKeyType ?? .default
    // What textContentType alone says. Password types are refused here too,
    // whatever kb.secure.contentTypes says: "never" for a password means never.
    var fromContent: String?
    if let content: UITextContentType = traits.textContentType ?? nil {
      switch content {
      case .password, .newPassword: return nil
      case .URL: fromContent = "url"
      case .emailAddress: fromContent = "email"
      case .telephoneNumber: fromContent = "phone"
      case .name, .namePrefix, .givenName, .middleName, .familyName, .nameSuffix, .nickname:
        fromContent = "name"
      case .fullStreetAddress, .streetAddressLine1, .streetAddressLine2, .addressCity,
           .addressState, .addressCityAndState, .sublocality, .countryName, .postalCode, .location:
        fromContent = "address"
      default: break
      }
    }
    switch keyboard {
    // A keypad that cannot type letters: whatever lands must be digits.
    case .numberPad, .decimalPad, .asciiCapableNumberPad: return "number"
    case .phonePad: return "phone"
    // The browser bar: searched far more often than typed into.
    case .webSearch: return "search"
    default: break
    }
    switch returnKey {
    case .search, .google, .yahoo: return "search"
    default: break
    }
    if keyboard == .URL || fromContent == "url" { return "url" }
    if keyboard == .emailAddress || fromContent == "email" { return "email" }
    if let kind = fromContent { return kind }
    // What hostFieldKind() calls "a message being sent to a person": a Send
    // key, unless the twitter keyboard already made it a social post.
    if keyboard != .twitter && returnKey == .send { return "message" }
    return "text"
  }

  /// kb.field.numericKeyboardTypes — the keyboardType names that get the
  /// number pad.
  func hostIsNumericField() -> Bool {
    knobStrings("kb.field.numericKeyboardTypes", ["numberPad", "phonePad", "decimalPad", "asciiCapableNumberPad"])
      .contains(hostKeyboardTypeName())
  }

  /// The field's keyboardType by its UIKit name — what field.keyboardType
  /// reads in the tree's conditions, and what the numeric list above names.
  func hostKeyboardTypeName() -> String {
    switch (textDocumentProxy as? UITextInputTraits)?.keyboardType ?? .default {
    case .default:               return "default"
    case .asciiCapable:          return "asciiCapable"
    case .numbersAndPunctuation: return "numbersAndPunctuation"
    case .URL:                   return "URL"
    case .numberPad:             return "numberPad"
    case .phonePad:              return "phonePad"
    case .namePhonePad:          return "namePhonePad"
    case .emailAddress:          return "emailAddress"
    case .decimalPad:            return "decimalPad"
    case .twitter:               return "twitter"
    case .webSearch:             return "webSearch"
    case .asciiCapableNumberPad: return "asciiCapableNumberPad"
    @unknown default:            return "default"
    }
  }

  /// True in a password field (field.isSecure and state.secured in the
  /// tree's conditions).
  ///
  /// iOS swaps in the system keyboard for a dotted secure field, so that case
  /// rarely reaches us. What does reach us is the same password shown in the
  /// clear — a "show password" toggle, or a login form that marks the box as a
  /// password by content type alone. Dictating, refining or autocorrecting
  /// there would send or rewrite the user's password, so those count too:
  /// kb.secure.contentTypes names which content types (the server's list).
  func hostIsSecureField() -> Bool {
    let traits = textDocumentProxy as? UITextInputTraits
    if traits?.isSecureTextEntry ?? false { return true }
    guard let type: UITextContentType = traits?.textContentType ?? nil else { return false }
    for name in knobStrings("kb.secure.contentTypes", ["password", "newPassword"]) {
      switch name {
      case "password":    if type == .password { return true }
      case "newPassword": if type == .newPassword { return true }
      case "oneTimeCode": if type == .oneTimeCode { return true }
      default:            if type.rawValue == name { return true }
      }
    }
    return false
  }

  /// The globe key's touches, forwarded to the system switcher — Apple's
  /// sample wires its globe to exactly this for .allTouchEvents.
  func hostHandleInputModeList(from view: UIView, with event: UIEvent) {
    handleInputModeList(from: view, with: event)
  }

  /// openApp / openSettings / openUrl from the tree: the same app-opening
  /// path the mic uses to reach Tailzu. The renderer has already written the
  /// App-Group tombstone, which stays the guaranteed half.
  func hostOpenURL(_ url: URL) {
    attemptOpenApp(url) { opened, diag in
      NSLog("[Tailzu][kb] action open %@: %@", url.absoluteString, opened ? "ok" : diag)
    }
  }

  /// The current field's autocorrection trait — the renderer keeps autocorrect
  /// and suggestion chips out of fields that opt out (URL, email, code).
  func hostAutocorrectionType() -> UITextAutocorrectionType {
    // A password is not a word: no corrections, no suggestion chips.
    if hostIsSecureField() { return .no }
    return (textDocumentProxy as? UITextInputTraits)?.autocorrectionType ?? .default
  }

  /// Word-boundary text expansion: the user's Tailzu dictionary first (their
  /// explicit triggers always win), then the iOS supplementary lexicon
  /// (contacts, system text replacements).
  func hostExpansion(for word: String) -> String? {
    let key = word.lowercased()
    return expansions[key] ?? lexiconExpansions[key]
  }

  /// Whether the OS wants a next-keyboard switch key visible. This is true iff
  /// the user has more than one keyboard installed — the same flag native iOS
  /// checks before rendering the language code on space.
  func hostNeedsInputModeSwitchKey() -> Bool { needsInputModeSwitchKey }

  /// The two-letter primary language code (uppercased) of the currently active
  /// input mode — matches what native iOS labels its space bar with when
  /// multiple keyboards are enabled. Falls back to the device locale.
  func hostPrimaryLanguageCode() -> String {
    // primaryLanguage returns "en-US"-style; take the language part and upper-case.
    // Locale.current.language is iOS 16+, but the keyboard deploys to iOS 15.1,
    // so fall back to the (deprecated but 15-safe) languageCode there.
    let localeLang: String?
    if #available(iOS 16.0, *) {
      localeLang = Locale.current.language.languageCode?.identifier
    } else {
      localeLang = Locale.current.languageCode
    }
    let raw = textInputMode?.primaryLanguage ?? localeLang
    guard let head = raw?.split(separator: "-").first, !head.isEmpty else {
      return knobString("kb.space.languageFallback", "EN")
    }
    return head.uppercased()
  }
}
