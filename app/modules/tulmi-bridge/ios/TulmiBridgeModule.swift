import ExpoModulesCore
import WidgetKit

/// Writes the app's backend URL + the user's token into the shared App Group so
/// the Tulmi keyboard extension can read them (it's sandboxed separately from
/// the main app, so an App Group is the only way to share).
public class TulmiBridgeModule: Module {
  // Must match the App Group declared in the app + keyboard entitlements.
  private static let appGroup = "group.com.tulmi.app"
  // The keyboard extension's bundle id, as it appears in the system's list of
  // enabled keyboards. Must match the target's bundle id (see
  // targets/keyboard/expo-target.config.js — "com.tulmi.app" + ".keyboard").
  private static let keyboardBundleId = "com.tulmi.app.keyboard"

  public func definition() -> ModuleDefinition {
    Name("TulmiBridge")

    // At launch: take down a Flow activity left by a session that died with
    // the last process, and listen for the activity's End button from here on.
    //
    // Only the two closures that forward a token to JavaScript are set up here.
    // The Live Activity OBSERVERS start in the app delegate
    // (TulmiShortcutsAppDelegate, TulmiShortcuts.swift), because this block runs
    // once the JavaScript engine is up and again on every reload, which is too
    // late for a cold background wake and twice too often for a `for await`
    // loop. Whatever arrives before a listener is attached is in the App Group:
    // JS reads it with botsActivityPushToken / botsActivityPushTokenInfo /
    // botsActivityPushToStartToken on every start.
    OnCreate {
      FlowSessionManager.shared.adoptLaunch()
      // The watch's session comes up early, so its state is known by the time JavaScript asks (src/watch/watchLink.ts).
      WatchLink.shared.start()
      #if canImport(ActivityKit)
      if #available(iOS 16.2, *) {
        BotsLiveActivity.shared.onPushToken = { [weak self] token, job in
          self?.sendEvent("onBotsActivityPushToken", ["token": token, "jobId": job])
        }
        BotsLiveActivity.shared.onStartToken = { [weak self] token in
          self?.sendEvent("onBotsActivityPushToStartToken", ["token": token])
        }
      }
      #endif
    }

    Function("setKeyboardCredentials") { (baseUrl: String, token: String) in
      let defaults = UserDefaults(suiteName: TulmiBridgeModule.appGroup)
      // baseUrl isn't sensitive — user-visible in Connection screen. Kept in
      // UserDefaults so a keyboard cold-start doesn't wait on Keychain.
      defaults?.set(baseUrl, forKey: "tulmi.baseUrl")
      // Bearer token lives in the shared Keychain — encrypted at rest and out
      // of any UserDefaults dump. The keyboard reads it via TulmiKeychain.
      TulmiKeychain.set(token, forKey: "tulmi.token")
      // Clear any legacy token still sitting in UserDefaults from an older
      // build so a compromised backup can't leak it forever.
      defaults?.removeObject(forKey: "tulmi.token")
    }

    // User-selected language code (hi / es / fr / hinglish / auto / …). The
    // keyboard reads this to bias STT and to pass into refine so refinement
    // output lands in the user's tongue. Called by the main app on language
    // change (LanguageSelectScreen + Settings).
    // THE APPLE WATCH (WatchLink.swift). setWatchLink: the watch's sign-in as JSON, or "" for signed out. watchState: is
    // there a paired watch with X0 on it, and did it say its key is gone. clearWatchKeyGone: a new key was made for it.
    Function("setWatchLink") { (json: String) in
      WatchLink.shared.set(json)
    }

    Function("watchState") { () -> [String: Any] in
      WatchLink.shared.state()
    }

    Function("clearWatchKeyGone") { () in
      WatchLink.shared.clearKeyGone()
    }

    Function("setKeyboardLanguage") { (code: String) in
      let defaults = UserDefaults(suiteName: TulmiBridgeModule.appGroup)
      defaults?.set(code, forKey: "tulmi.language")
    }

    // Text-expansion dictionary (JSON array of { word, replacement }). The
    // keyboard reads this from the App Group and expands typed triggers.
    Function("setDictionary") { (json: String) in
      let defaults = UserDefaults(suiteName: TulmiBridgeModule.appGroup)
      defaults?.set(json, forKey: "tulmi.dictionary")
    }

    // Read the keyboard's published state.
    //
    // ADDING A KEYBOARD DOES NOT RUN IT. The App Group values below are
    // written by KeyboardViewController, which only exists once the extension
    // has actually been instantiated — that is, once the user has opened the
    // keyboard in some text field. Someone who adds Tailzu in Settings, grants
    // Full Access and comes straight back has run nothing, so lastActive is 0
    // and the app concluded the keyboard was never added. The onboarding step
    // waiting on that signal waited forever.
    //
    // The system's own list is the answer for "is it added": AppleKeyboards is
    // maintained by iOS and updates the moment the keyboard is turned on,
    // whether or not it has ever been used. Entries carry a suffix, so this
    // matches on prefix.
    //
    // FULL ACCESS CANNOT BE READ FROM HERE AT ALL. UIInputViewController
    // .hasFullAccess exists only inside the extension, and there is no
    // containing-app equivalent — so fullAccess stays the extension's
    // heartbeat and remains false until the keyboard has run once. Anything
    // that must know Full Access is granted has to wait for that; anything
    // that only needs to know the keyboard is set up should use `enabled`.
    Function("getKeyboardStatus") { () -> [String: Any] in
      let d = UserDefaults(suiteName: TulmiBridgeModule.appGroup)
      let fullAccess = d?.bool(forKey: "tulmi.kb.fullAccess") ?? false
      let lastActive = d?.double(forKey: "tulmi.kb.lastActive") ?? 0
      let listed = (UserDefaults.standard.object(forKey: "AppleKeyboards") as? [String])?
        .contains { $0.hasPrefix(TulmiBridgeModule.keyboardBundleId) } ?? false
      return [
        "enabled": listed || lastActive > 0,
        "fullAccess": fullAccess,
        "lastActiveMs": lastActive,
      ]
    }

    // Deep-link tombstone: keyboard extensions cannot call open(_:) from
    // NSExtensionContext, so `openApp` / `openSettings` actions leave a
    // pending path here. The app reads + clears it on foreground.
    // Returns "" when nothing is pending.
    //
    // `maxAgeMs` (optional) is how fresh the tombstone must be to count — the
    // server's number, passed from JS; 45 s when absent or not positive.
    Function("consumeKeyboardDeepLink") { (maxAgeMs: Double?) -> String in
      let d = UserDefaults(suiteName: TulmiBridgeModule.appGroup)
      let path = d?.string(forKey: "tulmi.kb.pendingDeepLink") ?? ""
      guard !path.isEmpty else { return "" }
      // Only honor a RECENT tombstone. The keyboard writes this on a mic tap and
      // tries to open the app; when that open fails (iOS often refuses it), the
      // tombstone lingers and would otherwise fire on the NEXT, unrelated app
      // launch — dumping the user on the flow-arm ("swipe back") screen out of
      // nowhere. Always clear it; only return it if it's fresh (~45s), which
      // covers "tapped the mic, then opened the app by hand" without hijacking a
      // later normal open.
      var window: Double = 45_000
      if let m = maxAgeMs, m.isFinite, m > 0 { window = m }
      let at = d?.double(forKey: "tulmi.kb.pendingDeepLinkAt") ?? 0
      let ageMs = Date().timeIntervalSince1970 * 1000 - at
      d?.removeObject(forKey: "tulmi.kb.pendingDeepLink")
      d?.removeObject(forKey: "tulmi.kb.pendingDeepLinkAt")
      if at <= 0 || ageMs > window { return "" }
      return path
    }

    // MARK: - Mic handoff

    // The keyboard extension can't hold the microphone (iOS blocks recording
    // in extension processes even with Full Access). So mic input flows:
    //   keyboard mic tap → writes a record-request tombstone to App Group +
    //                      opens tulmi://s/keyboard_record (warm) or
    //                      tulmi://s/keyboard_primer (cold)
    //   main app        → foregrounds, records via AVAudioEngine, uploads to
    //                      /v1/transcribe-clean, writes the cleaned text back
    //                      to App Group + fires a Darwin notification
    //   keyboard        → listens for the Darwin notification, reads the
    //                      result, inserts at the cursor
    //
    // "Warm" = the main app has been foregrounded within the last 15 minutes,
    // so the handoff to it feels near-instant. "Cold" = the primer screen
    // gets shown so the user knows to grant mic + come back.

    // Called by SduiApp on every foreground so the keyboard can tell whether
    // the app is warm (fast handoff) or cold (needs the primer flow).
    Function("writeAppWarmHeartbeat") { () in
      let d = UserDefaults(suiteName: TulmiBridgeModule.appGroup)
      d?.set(Date().timeIntervalSince1970 * 1000, forKey: "tulmi.app.lastActiveAt")
    }

    // Called by SduiApp on foreground to see whether the keyboard left a
    // pending record-request. Returns [sessionId, requestedAtMs] or empty
    // strings when nothing is pending. Consumes the tombstone.
    Function("consumeKeyboardRecordRequest") { () -> [String: Any] in
      let d = UserDefaults(suiteName: TulmiBridgeModule.appGroup)
      let sid = d?.string(forKey: "tulmi.kb.recordRequest.sessionId") ?? ""
      let at = d?.double(forKey: "tulmi.kb.recordRequest.requestedAt") ?? 0
      let host = d?.string(forKey: "tulmi.kb.recordRequest.hostApp") ?? ""
      if !sid.isEmpty {
        d?.removeObject(forKey: "tulmi.kb.recordRequest.sessionId")
        d?.removeObject(forKey: "tulmi.kb.recordRequest.requestedAt")
        d?.removeObject(forKey: "tulmi.kb.recordRequest.hostApp")
      }
      return [
        "sessionId": sid,
        "requestedAtMs": at,
        "hostApp": host,
      ]
    }

    // Called by the SDUI completeKeyboardHandoff action once the main app has
    // recorded + refined the text. Writes the result to the App Group + fires
    // a Darwin notification; the keyboard extension observes that
    // notification and inserts the text at the cursor.
    Function("completeKeyboardHandoff") { (sessionId: String, text: String) in
      let d = UserDefaults(suiteName: TulmiBridgeModule.appGroup)
      d?.set(text, forKey: "tulmi.kb.handoffResult.text")
      d?.set(sessionId, forKey: "tulmi.kb.handoffResult.sessionId")
      d?.set(Date().timeIntervalSince1970 * 1000, forKey: "tulmi.kb.handoffResult.completedAt")
      // Darwin notifications wake the extension synchronously when it's
      // alive — same-App-Group cross-process nudge. Name is stable so the
      // extension registers once at load.
      let name = "space.tailzu.tulmi.handoff.complete" as CFString
      CFNotificationCenterPostNotification(
        CFNotificationCenterGetDarwinNotifyCenter(),
        CFNotificationName(name),
        nil, nil, true
      )
    }

    // MARK: - Flow Session (background-audio mic)

    // Arm the background-audio Flow Session. Called by the SDUI arming screen
    // when it loads. The app then holds the mic alive in the background and the
    // keyboard drives each dictation over Darwin notifications (see
    // FlowSessionManager). idleTimeoutMs comes from the backend (kb.flow.*).
    // `oneShot` picks the transport for each utterance: false streams it to the
    // socket (partials at the cursor), true buffers it and POSTs once at stop
    // (nothing until the finished text lands). Backend-chosen — see
    // kb.flow.transport.
    //
    // `options` (optional, trailing) carries the rest of the session's numbers
    // from the server's flags — heartbeatMs, bufferFreshMs, prerollCapBytes,
    // oneShotCapBytes, closeTimeoutMs, minUtteranceBytes, oneShotRetries,
    // oneShotRetryDelayMs, oneShotTimeoutMs, duckOthers, voiceProcessing,
    // tapFrames, streamPath, uploadPath (see FlowTuning). Absent, or any field
    // absent, keeps the value that was hardcoded.
    Function("armFlowSession") { (baseUrl: String, token: String, language: String, idleTimeoutMs: Double, oneShot: Bool, options: [String: Any]?) in
      FlowSessionManager.shared.arm(
        baseUrl: baseUrl, token: token, language: language, idleTimeoutMs: idleTimeoutMs,
        oneShot: oneShot, tuning: FlowTuning(options))
    }

    // End the Flow Session (user turned Flow off). Deactivates the audio session
    // and tells the keyboard the session is over.
    Function("endFlowSession") { () in
      FlowSessionManager.shared.end()
    }

    // THE MONTH. The numbers the app last fetched, as JSON, kept in the App
    // Group under "tulmi.widget.month". The Month widget that drew them was
    // retired (the X0 widget took its place: setWidgetGlance), so nothing on
    // iOS reads them now; the call stays so an older JS build is unharmed.
    Function("setWidgetMonth") { (json: String) in
      let defaults = UserDefaults(suiteName: TulmiBridgeModule.appGroup)
      defaults?.set(json, forKey: "tulmi.widget.month")
    }

    // THE X0 WIDGET'S GLANCE. GET /v1/shell/glance?v=2 as the app checked it
    // (src/widgets/glanceCore.ts; the contract is the backend's
    // docs/widget-glance-v2.md), kept in the App Group under "x0.glance" with
    // the moment it was written ("x0.glance.writtenAt", ms: an answer pressed
    // after it is drawn over its question until the next write), and the
    // widget (kind space.tailzu.x0) is drawn again. An empty string clears it
    // (sign-out): the widget shows its empty state. The bots' faces are files
    // the app downloads beside it (faces/<face>.png in the group's container);
    // the widget never fetches anything.
    Function("setWidgetGlance") { (json: String) in
      let defaults = UserDefaults(suiteName: TulmiBridgeModule.appGroup)
      if json.isEmpty {
        defaults?.removeObject(forKey: "x0.glance")
      } else {
        defaults?.set(json, forKey: "x0.glance")
      }
      defaults?.set(Date().timeIntervalSince1970 * 1000, forKey: "x0.glance.writtenAt")
      if #available(iOS 14.0, *) {
        WidgetCenter.shared.reloadTimelines(ofKind: "space.tailzu.x0")
      }
    }

    // "BOTS AT WORK", THE RUNNING JOB AS A LIVE ACTIVITY (BotsLiveActivity.swift).
    // Each takes { jobId, state: <ContentState>, dismissAfterSec? } as JSON.
    // start: show the job (only while the app is in front; one running for the
    // job is updated, one for another job ends); update: what it is doing now;
    // end: its last state stays dismissAfterSec seconds (at most 15 minutes;
    // 0 or no state: it goes now; "" ends every one, for sign-out).
    Function("startBotsActivity") { (json: String) in
      #if canImport(ActivityKit)
      if #available(iOS 16.2, *) {
        BotsLiveActivity.shared.start(json)
      }
      #endif
    }

    Function("updateBotsActivity") { (json: String) in
      #if canImport(ActivityKit)
      if #available(iOS 16.2, *) {
        BotsLiveActivity.shared.update(json)
      }
      #endif
    }

    Function("endBotsActivity") { (json: String) in
      #if canImport(ActivityKit)
      if #available(iOS 16.2, *) {
        BotsLiveActivity.shared.end(json)
      }
      #endif
    }

    // The running Bots at work activity's APNs push token (hex), or null. It
    // also arrives as the event onBotsActivityPushToken { token, jobId } when
    // iOS hands it over or changes it (token null: the activity has gone).
    Function("botsActivityPushToken") { () -> String? in
      #if canImport(ActivityKit)
      if #available(iOS 16.2, *) {
        return BotsLiveActivity.shared.pushToken
      }
      #endif
      return nil
    }

    // The same token WITH the job it belongs to: { token, jobId }, or null.
    // Read it on every start and after every glance sync and register it,
    // whether or not this app has a memo for that job — an activity the server
    // pushed to start has no memo here, so its token would otherwise never be
    // registered and the server could never move it on. Kept as a separate
    // function because an older OTA bundle still calls botsActivityPushToken
    // and expects a plain string back.
    Function("botsActivityPushTokenInfo") { () -> [String: String]? in
      #if canImport(ActivityKit)
      if #available(iOS 16.2, *) {
        return BotsLiveActivity.shared.pushTokenInfo
      }
      #endif
      return nil
    }

    // THE WIDGET THEME. The colours and alphas the app writes on every
    // bootstrap (from widget.color.* / widget.alpha.*), kept in the App Group
    // as before; an empty string clears it (sign-out). The iOS widgets and
    // Live Activities no longer read it: their palette is the app's own,
    // light and dark (X0Palette in targets/widgets/TailzuWidgets.swift). A
    // running mic-session Live Activity is still redrawn.
    Function("setWidgetTheme") { (json: String) in
      let defaults = UserDefaults(suiteName: TulmiBridgeModule.appGroup)
      defaults?.set(json, forKey: "tulmi.widget.theme")
      #if canImport(ActivityKit)
      if #available(iOS 16.2, *) {
        DispatchQueue.main.async { FlowLiveActivity.shared.redraw() }
      }
      #endif
    }

    // THE FLOW SESSION'S WORDS, FOR THE LIVE ACTIVITY. A JSON object of
    // strings (listening, writing, ready, readyHint, words, stop,
    // end, compact, and the SF Symbols) from the server's labels; the widget
    // extension reads it from the App Group, each word falling back to the one
    // it replaced. A running activity is redrawn so the change shows now.
    // The setup Live Activity (SetupLiveActivity.swift): the server's step as
    // JSON, or an empty string / "null" to end it. Only ever starts while the
    // app is in front, which is when a bootstrap calls this.
    Function("setSetupActivity") { (json: String) in
      #if canImport(ActivityKit)
      if #available(iOS 16.2, *) {
        SetupLiveActivity.shared.apply(SetupLiveActivity.state(from: json))
      }
      #endif
    }

    Function("setFlowActivityCopy") { (json: String) in
      let defaults = UserDefaults(suiteName: TulmiBridgeModule.appGroup)
      defaults?.set(json, forKey: "tulmi.widget.flow.copy")
      #if canImport(ActivityKit)
      if #available(iOS 16.2, *) {
        DispatchQueue.main.async { FlowLiveActivity.shared.redraw() }
      }
      #endif
    }

    // Which screen the Dictate control opens to arm ("screen/<id>"), the
    // server's choice. The control reads it when pressed.
    Function("setWidgetDictatePath") { (path: String) in
      let defaults = UserDefaults(suiteName: TulmiBridgeModule.appGroup)
      defaults?.set(path, forKey: "tulmi.widget.dictate.path")
    }

    // THE DICTATE CONTROL, AS THE SERVER DESCRIBES IT. A JSON object with the
    // arming screen (path) and the control's words (label, symbol,
    // description) from the server's widget.dictate.* — the control reads the
    // label + symbol at render time (DictateControl.swift), each falling back
    // to its literal. The arming screen is also mirrored to the back-compat
    // `tulmi.widget.dictate.path` key, which the control's intent reads when
    // pressed, so an unparsable or older payload still arms the right screen.
    Function("setWidgetDictate") { (json: String) in
      let defaults = UserDefaults(suiteName: TulmiBridgeModule.appGroup)
      defaults?.set(json, forKey: "tulmi.widget.dictate")
      if let data = json.data(using: .utf8),
         let o = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any],
         let path = o["path"] as? String, !path.isEmpty {
        defaults?.set(path, forKey: "tulmi.widget.dictate.path")
      }
    }

    // MARK: - Quick access: From your people's rows, the widgets' token, the icon's long-press list

    // FROM YOUR PEOPLE'S ROWS. GET /v1/widgets/now's document, as the app
    // checked and wrote it (src/widgets/now.ts): the rows already worded, each
    // tap's link, the look. Kept in the App Group for the widget extension
    // (QuickAccess.swift), with the moment it was written. An empty string
    // clears it (sign-out). The widget redraws. (Its needs section was the
    // retired Needs you widget's; the X0 widget asks from the glance.)
    Function("setWidgetNow") { (json: String) in
      let defaults = UserDefaults(suiteName: TulmiBridgeModule.appGroup)
      if json.isEmpty {
        defaults?.removeObject(forKey: "tulmi.widget.now")
        defaults?.removeObject(forKey: "tulmi.widget.now.state")
      } else {
        defaults?.set(json, forKey: "tulmi.widget.now")
      }
      defaults?.set(Date().timeIntervalSince1970 * 1000, forKey: "tulmi.widget.now.writtenAt")
      if #available(iOS 14.0, *) {
        WidgetCenter.shared.reloadTimelines(ofKind: "space.tailzu.people")
      }
    }

    // THE WIDGETS' OWN TOKEN (POST /v1/widgets/token): it can only answer this
    // person's needs-you and tick their own tasks, and runs out in a day. The
    // X0 widget's answers and the Bots at work activity's post with it
    // (targets/widgets/_shared/WidgetAct.swift). The
    // token goes to the shared Keychain, beside the session's but never the
    // session's (its own account, "tulmi.widget.token"); where a button posts
    // and when it runs out go to the App Group. An empty string deletes both
    // (sign-out, or answering in place switched off).
    Function("setWidgetToken") { (json: String) in
      let defaults = UserDefaults(suiteName: TulmiBridgeModule.appGroup)
      guard !json.isEmpty, let data = json.data(using: .utf8),
            let o = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any],
            let token = o["token"] as? String, !token.isEmpty else {
        TulmiKeychain.set(nil, forKey: "tulmi.widget.token")
        defaults?.removeObject(forKey: "tulmi.widget.token.meta")
        return
      }
      TulmiKeychain.set(token, forKey: "tulmi.widget.token")
      var meta: [String: Any] = [:]
      for k in ["expiresAt", "baseUrl", "path"] { if let v = o[k] { meta[k] = v } }
      if let m = try? JSONSerialization.data(withJSONObject: meta), let s = String(data: m, encoding: .utf8) {
        defaults?.set(s, forKey: "tulmi.widget.token.meta")
      }
    }

    // THE APP ICON'S LONG-PRESS LIST (Home Screen quick actions), as the
    // server lists it (src/quickActions): a JSON array of { id, title,
    // subtitle?, icon? (an SF Symbol), url, arm? }. Applied on the main
    // thread; an empty array clears it. A press is handled by
    // TulmiShortcuts (the app delegate side) and taken by consumeQuickAction.
    Function("setQuickActions") { (json: String) in
      TulmiShortcuts.apply(json)
    }

    // The link a quick action left (once), or "" when there is none.
    Function("consumeQuickAction") { () -> String in
      TulmiShortcuts.consume() ?? ""
    }

    // A little time in the background while an answer from a notification's
    // button goes out (the app may have been woken just for it). Returns a
    // handle for endBackgroundWork; the system ends it on its own after about
    // half a minute.
    Function("beginBackgroundWork") { () -> Int in
      TulmiShortcuts.beginWork()
    }

    Function("endBackgroundWork") { (id: Int) in
      TulmiShortcuts.endWork(id)
    }

    // WHAT THIS BINARY CAN DO THAT A JAVASCRIPT UPDATE CANNOT ADD. An update
    // reaches binaries built before these existed, so the app tells the server
    // only what the binary says here (src/device/binaryCore.ts):
    //   timeSensitive  the Time Sensitive entitlement is signed into this app
    //                  (app.config.ts), so a leave-by or a bill due today may
    //                  break through a Focus; without it iOS would treat one
    //                  as an ordinary push
    //   glanceSteps    the X0 widget switches its lines on its own at the
    //                  glance's `steps` (X0Glance.swift `asOf(_:)`, X0Provider)
    //   realtimeCall   this build links the live voice client (react-native-webrtc)
    //                  and TulmiStream's callAudio, so Nudj's call can be a
    //                  real conversation instead of turn by turn; the server draws
    //                  the call screen's realtime mode only for a phone that says
    //                  this (src/sdui/voice/callRealtime.ts)
    //   nativeLook     this build carries the nlook interpreter (targets/widgets/
    //                  NLook/*), so widget and Live Activity LOOKS can be sent as
    //                  data: layouts, words, pictures, palettes, fonts, the dotted
    //                  bot as a still. Told as NativeLook1. The server sends a
    //                  design only to a phone that says this; everything else keeps
    //                  today's hand-written views
    //   keySkin        the KEYBOARD in this same binary draws key faces (prints,
    //                  marks, press effects, our fonts: targets/keyboard/KBKeyFace
    //                  .swift). Told as KeySkin1, so the Keybot skin picker shows
    //                  only on a build whose keyboard can draw a skin. The keyboard
    //                  itself says the same thing in its X-Tulmi-Keyboard-Can header
    //   activityPushStart  push-to-start tokens are registered here, so "Bots at
    //                  work" can start on the Lock Screen while the app is shut.
    //                  iOS 17.2 and later only: an older phone must not be sent a
    //                  push-to-start, so this one is asked of the OS, not assumed
    //   offlineSpeech  a dictation the server never answered is read by the
    //                  iPhone's own speech recognition (OfflineSpeech.swift),
    //                  and the usage string says so
    //   widgetBoard    the spare "X0 Board" widget kind is in this build, so the
    //                  server may offer boards for it. A shipped widget kind can
    //                  never be removed
    // A name is added here only in the same build as what it promises. If an item
    // is cut on the cut date, its name comes OUT of this list in the same commit:
    // the server believes this list completely.
    Function("binaryFeatures") { () -> [String] in
      var names = ["timeSensitive", "glanceSteps", "realtimeCall", "nativeLook", "keySkin", "widgetBoard", "offlineSpeech"]
      if #available(iOS 17.2, *) { names.append("activityPushStart") }
      return names
    }

    // SERVER DESIGNS (nlook). The widget extension has no network, so everything it draws must already be a file in the
    // App Group. These three put the files there; nothing else does. Each checks again what the app already checked,
    // because a file can be anything. See TulmiNativeLooks.swift for the write order that makes this safe while a widget
    // may be drawing.
    //
    // `{ "index": { … }, "designs": { "<id>": { … } } }`, already cleaned by src/native/looksCore.ts. Answers with the
    // version folder it wrote, or "" when nothing was written — in which case the last good version keeps drawing.
    Function("setNativeLooks") { (json: String) -> String in
      TulmiNativeLooks.setLooks(json)
    }

    // One art file, by content hash: nlook/art/<sha>@<scale>.png. The app downloaded it and checked its sha; this checks
    // the PNG magic bytes and the size cap. A sha already on disk is the same bytes, so it is simply left alone.
    Function("writeNativeArt") { (sha: String, scale: Int, path: String) -> Bool in
      TulmiNativeLooks.writeArt(sha: sha, scale: scale, from: path)
    }

    // One hooked font: TTF or OTF, at most 300 KB, kept by content like art. The widget extension registers it into its
    // own process at first draw (CTFontManagerRegisterFontsForURL), so there is no plist entry to add.
    Function("writeNativeFont") { (sha: String, path: String) -> Bool in
      TulmiNativeLooks.writeFont(sha: sha, from: path)
    }

    // The catalog version this phone actually holds, for the glance's `nl`. Read off the pointer, so it is the truth even
    // after a write failed halfway.
    Function("nativeLooksVersion") { () -> Int in
      TulmiNativeLooks.heldVersion()
    }

    // Design ids a widget's crash marker struck twice. The app reports them so the server stops naming them for this
    // phone, then clears them so the same ids are not sent again on every launch.
    Function("nativeLookBadIds") { () -> [String] in
      TulmiNativeLooks.badDesigns()
    }

    Function("clearNativeLookBadIds") {
      TulmiNativeLooks.clearBadDesigns()
    }

    // The push-to-start token, readable at any time: it may have arrived before JS attached its listener.
    Function("botsActivityPushToStartToken") { () -> String? in
      #if canImport(ActivityKit)
      if #available(iOS 16.2, *) { return BotsLiveActivity.shared.startToken }
      #endif
      return nil
    }

    // A quick action pressed while the app runs: JS is told, and consumes it.
    // The Bots at work activity's push token, and the push-to-START token, as iOS hands each of them over.
    Events("onQuickAction", "onBotsActivityPushToken", "onBotsActivityPushToStartToken")

    OnStartObserving {
      TulmiShortcuts.onQueued = { [weak self] in self?.sendEvent("onQuickAction", [:]) }
    }

    OnStopObserving {
      TulmiShortcuts.onQueued = nil
    }

    // Whether a Flow Session is currently armed in this process.
    // Dictation with no internet (OfflineSpeech): the person's yes. Reading never prompts.
    Function("speechStatus") { () -> String in OfflineSpeech.status() }
    AsyncFunction("speechAsk") { (promise: Promise) in OfflineSpeech.ask { promise.resolve($0) } }

    Function("isFlowActive") { () -> Bool in
      FlowSessionManager.shared.isArmed
    }

    // Called by SduiApp when the user cancels / abandons the handoff so the
    // keyboard's status returns to idle instead of "recording…" forever.
    Function("cancelKeyboardHandoff") { (sessionId: String) in
      let d = UserDefaults(suiteName: TulmiBridgeModule.appGroup)
      d?.set(sessionId, forKey: "tulmi.kb.handoffResult.sessionId")
      d?.set("", forKey: "tulmi.kb.handoffResult.text")
      d?.set(Date().timeIntervalSince1970 * 1000, forKey: "tulmi.kb.handoffResult.completedAt")
      d?.set(true, forKey: "tulmi.kb.handoffResult.cancelled")
      let name = "space.tailzu.tulmi.handoff.complete" as CFString
      CFNotificationCenterPostNotification(
        CFNotificationCenterGetDarwinNotifyCenter(),
        CFNotificationName(name),
        nil, nil, true
      )
    }
  }
}
