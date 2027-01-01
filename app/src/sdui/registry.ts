/**
 * What this renderer build can draw + do. Sent to the server in the capability
 * handshake so it never emits a node/action we can't handle.
 *
 * This build draws the Bots app and nothing else: its kit, its sign-in and the
 * keyboard's handoff screens. The renderer implementations live in
 * components/ (nodes, one file each; components/index.ts is the registry) and
 * actions.ts (actions).
 *
 * THE LIST IS A PROMISE, SO IT ONLY NAMES WHAT ACTUALLY WORKS. The server
 * withholds anything this bundle does not advertise and draws a fallback
 * instead. So every registered component is listed, and so is each
 * NOT-A-COMPONENT declaration below: a behaviour of this bundle the server
 * relies on before it sends something that needs it.
 */
export const CORE_COMPONENTS = [
  // The Bots kit's primitives (Button: the bootstrap's launch card).
  "Screen", "Stack", "Text", "Image", "Button", "TextField", "Grid", "SafeArea", "SVG",
  // A box that scrolls on its own inside a card (components/Scroll.tsx).
  "Scroll",
  // The keyboard handoff screens' mic and dictation (keyboard_record, keyboard_primer, flow_arm).
  "VoiceButton", "VoiceToggle",

  /**
   * NOT A COMPONENT — this build draws only the Bots app: it has no old screens left to fall back on, so the
   * server always serves it the Bots app, whatever its switch says, and opens Home for any other screen id.
   */
  "BotsOnly",
  /**
   * NOT A COMPONENT — a declaration that this bundle's Screen honours
   * `holdTouches`, i.e. that it can carry a draggable control without the
   * scroll stealing the gesture. The backend withholds any screen that needs
   * it from a bundle that does not say this, rather than shipping one whose
   * way in does nothing.
   */
  "ScreenHoldTouches",
  /**
   * NOT A COMPONENT — a declaration that this bundle's toast, snackbar and
   * copy fill in what they say: "@key" from the catalog's copy, "$state.x"
   * inside a sentence, a row's own text on the clipboard. The backend sends
   * those only to a bundle that says this.
   */
  "ActionText",
  /**
   * NOT A COMPONENT — a declaration that this bundle's openUrl and
   * openInAppBrowser fill in "$state.x" in the address, so a page the server
   * only learns after a call (a connected app's sign-in) can be opened from
   * the answer. The backend sends the Connect tap only to a bundle that says
   * this.
   */
  "ActionUrl",
  /**
   * NOT A COMPONENT — a declaration that this bundle's navigate fills in
   * "$state.x" in its params, so a screen can open what an answer named (the
   * task an ask just left waiting for approval). An older bundle would send
   * the reference itself as the param; the backend sends one only to a bundle
   * that says this.
   */
  "ActionParams",
  // The sign-in screen's pieces, drawn from the server's auth tree.
  "SwipePill", "AppleSignIn", "GoogleSignIn", "CodeEntry", "AuthPhase",
  // Entrance motion.
  "Rise",
  // MorphOut — the opening scene drawn into what it becomes, so it hands over as one object rather than two.
  "MorphOut",
  /**
   * The onboarding run, and the one character that walks through it.
   * OnboardStage holds a run of steps and glides between them; BlipSpot marks
   * where Blip stands in a step. Declaring them also promises what ships in the
   * same bundle for them: SwipePill variant "field", CodeEntry variant
   * "boxes", the labelled Google/Apple buttons, VoiceButton's `hold` and
   * `bind.state`. The server draws the new onboarding only for a bundle that
   * says both names.
   */
  "OnboardStage", "BlipSpot",
  /** Home's welcome: Blip waving, who turns and walks off the side when `goWhen` turns true (onboard/BlipWalkOut.tsx). */
  "BlipWalkOut",
  /**
   * NOT A COMPONENT — the Bots app's kit (types.ts BOTS_KIT_CAPABILITY):
   * SVG `shapes` with breathe / pop / draw (SvgShapes.tsx, still under Reduce
   * Motion), SafeArea `edges` / `inset` / `barStyle`, TextField `on.onSubmit`.
   * The server boots the Bots app only for a bundle that says this.
   */
  "BotsKit",
  /**
   * NOT A COMPONENT — the living bot tiles (types.ts BOTS_MOTION_CAPABILITY): BotTiles, Home's grid with a
   * tiny Blip playing in each tile on a faint fabric, and BotCard, a card with one on top (the first-arrival
   * permission card, Keybot's). One physics core, src/botTiles/core.ts (the window's botTiles.js is generated
   * from it). The server sends them only to a bundle that says this; others get static tiles and plain cards.
   */
  "BotsMotion", "BotTiles", "BotCard",
  /** A full-width strip under BotTiles' grid (Notes), its bot at the left, in the same world as the tiles (BotTiles.tsx). */
  "BotTilesStrip",
  /** BotTilesProps.stage: the bot at the top of each tile, its name and line under him (BotTiles.tsx). */
  "BotTilesStage",
  /** A bot's own tiny bot on its pages (BotBuddy.tsx; types.ts BotBuddyProps), on the same core. */
  "BotBuddy",
  /**
   * He rises from BEHIND an edge of the screen, holds, and ducks back (BotPeek.tsx; types.ts BotPeekProps) — the
   * window's own gesture (TAILZU-DESKTOP blip.js `rise`), clipped by the edge so he is only ever half there, and
   * never crossing the screen: he takes his next place while he is below the edge. `notch` hangs him upside down
   * from it. Builds without it keep the ask bar and his walk along the bottom of Home.
   */
  "BotPeek",
  /**
   * NOT A COMPONENT — BotBuddy's act "carry" and `doneWhen` (BotBuddy.tsx): a lane under a message on its way, where
   * he hauls it as a bag, heavier each trip, and sets it down when the answer is here. Others get "Asking…".
   */
  "BotBuddyCarry",
  /**
   * NOT A COMPONENT — the bots' looks and moments (types.ts BOT_MOMENTS_CAPABILITY): avatars and moments from the
   * server's catalog (botTiles/looks.ts keeps it, core.ts plays it), on BotTiles, BotBuddy and BotCard (`avatar`,
   * `moment`, `momentMode`, `momentEndWhen`, BotTiles `surprises`). Builds without it get a moment's plain act.
   */
  "BotMoments",
  /**
   * NOT A COMPONENT — looks format 2, scenes (types.ts BOT_MOMENTS2_CAPABILITY): the animation language in
   * botTiles/scene.ts, drawn by the same core. It is backed only by JS in this very bundle, so a constant here is
   * the honest answer; the binary-feature rule (device/binaryCore.ts) is for names that need native code.
   */
  "BotMoments2",
  /**
   * NOT A COMPONENT — callEndpoint's `stream` (askStream.ts): an answer's words and what the bot is doing, written into state
   * as they come over the live socket (topic ask:<id>), and the id the server's stop names.
   */
  "AskStream",
  /** Home's header, alive (HomeHead.tsx): the line that writes itself, the living mark, the compact bar on scroll. */
  "WriteOn", "LiveMark", "HeadBar",
  /**
   * NOT COMPONENTS — the media actions (media.ts; types.ts FILE_UPLOAD_CAPABILITY …): uploadFile (a photo, a
   * screenshot, a video or any file, sent with progress), playAudio / stopAudio (one sound at a time, stopped when the
   * screen goes), recordVoice (the microphone into a field, through /v1/transcribe-clean). The server draws Ask's
   * attach and mic, Add to chat's pickers and the voices' play buttons only for a bundle that says these.
   */
  "FileUpload", "AudioPlay", "VoiceRecord",
  /**
   * NOT A COMPONENT — download's `then` (actions.ts): "photos" saves what was downloaded to Photos, "files" hands it to the share
   * sheet (Save to Files). The server's media viewer offers Save to Photos and Download only to a bundle that says this.
   */
  "MediaSave",
  /**
   * COPY AND PASTE IN A CHAT (types.ts TEXT_SELECT_CAPABILITY …), all three backed only by JS in this bundle and
   * expo-clipboard, which every binary carries: a Text's `selectable` (the system's copy menu on a long press), the action
   * copyImage (a picture on the clipboard), and a box's on.onPasteFiles — its Paste key while a picture is on the clipboard
   * (components/pasteKey.tsx) — with uploadFile's pick "clipboard". The server puts Copy under every answer either way.
   */
  "TextSelect", "CopyImage", "PasteFiles",
  /**
   * A running web page or artifact in a sandbox of its own (LiveView.tsx), and — NOT A COMPONENT — the outbox
   * (offline.tsx): asks kept while offline and sent once, in order; `online`, `outbox`, `outboxWaiting` in every
   * screen's state; the Offline page in place of Home while offline, and the line over the others. types.ts 3e.
   */
  "LiveView", "Outbox",
  /** A LiveView plays a video where it is on the page (allowsInlineMediaPlayback), as the editor by hand shows one. types.ts 3e. */
  "LiveViewInline",
  /**
   * A real site, signed in on this phone in a WebView that keeps it, and read here (SiteView.tsx, siteViewCore.ts):
   * the server draws the site's own sign-in with it, and unseen reads of a connected site, only for a build that says
   * this. Nothing of the session leaves the phone: what goes back is a host name, or a page's words. types.ts 3e.
   */
  "SiteView",
  /** A SiteView read that can wait: a script that answers { wait: true } is asked again two seconds on (SiteView.tsx). */
  "SiteViewWait",
  /**
   * The account's session for a SiteView (siteSession.ts): a site's cookies and localStorage held by the server for the account,
   * loaded before the site opens and sent back after. NOT A COMPONENT, and not backed by JavaScript alone: it needs the native cookie
   * module (siteCookies.ts), which only a store build has, so capabilities.ts says it only when the module is really there.
   */
  "SiteViewSession",
  /**
   * NOT A COMPONENT: the same thing as SiteViewSession, said by a bundle whose iPhone hold is safe (SiteView.tsx holdSource). The
   * server sends an iPhone the session only when it hears this one, because the first bundle that said SiteViewSession took the
   * app down on iPhones. Needs the native cookie module just the same.
   */
  "SiteViewSession2",
  /**
   * NOT A COMPONENT: a sign-in here may go to Facebook's sign-in as well as Google's and Apple's (signInHosts.ts SIGN_IN_HANDOFFS).
   * The server names Facebook only to a build that says this: one before it draws nothing then.
   */
  "SiteViewSocial",
  /**
   * NOT A COMPONENT: a sign-in here may go to a company's or a school's sign-in too (Microsoft, Okta, GitHub, Amazon…: signInHosts.ts
   * COMPANY_HANDOFFS), and one at an address on no list is asked about, not refused (SignInGoesOn.tsx). JavaScript alone, so an update brings it.
   */
  "SiteViewSso",
  /**
   * NOT A COMPONENT: a SiteView that does a thing on the site while they watch (mode "act", SiteView.tsx): the page is looked at, our
   * API says the one next step, it is run, and the page is looked at again. JavaScript alone, so an update brings it.
   */
  "SiteViewAct",
  /**
   * NOT A COMPONENT — pull to refresh with a bot in it (types.ts PULL_BOT_CAPABILITY): a screen's `pullBot` turns it on
   * for the top, the bottom or both of its Screen (PullBot.tsx, pullBotCore.ts). The server sends it only to a bundle
   * that says this.
   */
  "PullBot",
  /**
   * NOT A COMPONENT — the action `tabAgain` (types.ts TAB_AGAIN_CAPABILITY): the tab you are on, tapped again, plays its screen's
   * pull by itself and refreshes it (bots/tabTap.ts, PullBot.tsx). The server gives the current tab that tap only when it hears this.
   */
  "TabAgain",
  /**
   * NOT A COMPONENT — a screen's `pullBot.tapOnly` (types.ts PULL_BOT_TAP_CAPABILITY): nothing is pulled by the finger; the tab tapped
   * again still plays the pull and refreshes (PullBot.tsx). The Wall keeps its order until that tap.
   */
  "PullBotTap",
  /**
   * A card from the bottom of the page that the finger drags open, down and away, with a list in it (components/DragSheet.tsx,
   * dragSheetCore.ts). Who liked a post comes up in one; a build without it is sent a still card with no handle.
   */
  "DragSheet",
  /**
   * NOT A COMPONENT — "Hey Xo" (types.ts WAKE_LISTEN_CAPABILITY): a screen's `wake` listens for the wake phrase while it is on show
   * (media/wake.ts: by loudness on the phone, a burst of speech sent to be checked), and the action `wakeSet` turns it on or off.
   */
  "WakeListen",
  /** NOT A COMPONENT — a screen's `keepAwake`: the phone does not lock while it is on show (ScreenHost, expo-keep-awake). */
  "KeepAwake",
  /**
   * NOT A COMPONENT — a Screen's `on.onEndReached`: run when the page is scrolled near its end, once for each height it reaches
   * (Screen.tsx). The Wall loads its next posts with it, so it flows on with no button.
   */
  "ScreenEnd",
  /**
   * NOT A COMPONENT — a Screen's `on.onStartReached`: run when the person scrolls near its top, once for each height, their place kept
   * when what it asked for lands above them (Screen.tsx). Talk scrolls back through the whole chat with it.
   */
  "ScreenStart",
  /**
   * The bot's face that a finger turns, as one component (bots/TurnHead.tsx): the head from every angle on one sheet, the drag on the
   * UI thread, home on a spring. On any page, with or without the gesture and motion blocks, so a long chat never loses it.
   */
  "TurnHead",
  /** NOT A COMPONENT — a Camera's `everyMs`: a picture every few seconds by itself, each one `onComplete` (Camera.tsx). */
  "CameraEvery",
  /** NOT A COMPONENT — the action `sendFile`: a file the phone already has (a Camera's picture) to one of our paths (media.ts). */
  "SendFile",
  /**
   * NOT A COMPONENT — the bots' sounds (types.ts BOT_SOUNDS_CAPABILITY; sounds.ts): the pack the bootstrap's "bots.sounds"
   * names, played by pull-a-bot and the bots' moments; the phone's `soundsOn` in a screen that names it, and the action devicePref
   * "sounds" for the switch. The server shows the Sounds switch only to a bundle that says this.
   */
  "BotSounds",
  /**
   * Spaces, the family redesign (types.ts section 3i). BotStage: a full tiny bot on a stage of his own who roams with the
   * catalog's moments, walks out and back in, listens, and holds a thought (a box over him, joined to his head by three
   * bubbles, that follows him at rest and opens when tapped; bots/BotStage.tsx). BotCrowd: a box of tiny bots playing, that
   * grows taller and cheers (bots/BotCrowd.tsx). Vanish: its children vaporise and come back (components/Vanish.tsx).
   * MentionField: a message field where "@" picks a person and "/" a bot's thing (components/MentionField.tsx). LiveWords:
   * the words of the voice session as they are heard (components/LiveWords.tsx). The server sends the new Spaces, Home's
   * Ask and the space feed only to a build that says all of them; older builds keep today's screens.
   */
  "BotStage", "BotCrowd", "Vanish", "MentionField", "LiveWords",
  /**
   * NOT A COMPONENT — a lesson's bot (types.ts BOT_STAGE_PLAY): BotStage's `playWhen` (a moment played once each time its
   * condition turns true: a right answer, the grader's reason for a wrong one, a set's end), Vanish's `specks` (0: a plain
   * fade), and the speak action's `language` (said in that language's voice). Babbl's lessons keep him under them only for a
   * build that says this.
   */
  "BotStagePlay",
  /**
   * NOT A COMPONENT — what TALK'S bar needs of MentionField (components/MentionField.tsx, mentionCore.ts): `pick: "bot"`,
   * where a bot picked from "/" becomes the chip on the message and no things are fetched, and `commands`, the rows under
   * the bots for the names the screen keeps for itself ("/new").
   *
   * Its own name because the default is the opposite: without it, "/" then a bot opens that BOT'S THINGS to share one.
   * A build that does not say this and were sent Talk's field would answer "/plan" by fetching things nobody asked for,
   * so the server draws it the plain message box instead — which sends through the same door, and where plain language
   * still does everything. The marks are a faster way to say something, never the only way.
   */
  "MentionCommands",
  /**
   * NOT A COMPONENT — MentionField's `addPeople` (components/MentionField.tsx): an "@" list with nobody to show draws a small
   * ink + and the screen's tiny words instead of words.empty; picking it takes the "@wo" out of the words, closes the list
   * and runs the action. Xobe's bar opens its add-a-person card on it. Without it, the words it has always had.
   */
  "MentionAdd",
  /**
   * NOT A COMPONENT — the voiceLive and voiceStop actions (voice/voiceLive.ts): live words over /v1/transcribe-stream, a turn
   * ending on a pause. Only when this binary has the stream module: client/capabilities.ts takes the name out otherwise, and
   * the server then sends no voice piece at all.
   */
  "VoiceLive",
  /** NOT A COMPONENT — BotStage's on.onDoubleTap and a Home tile's doubleTap (BotTiles.tsx): a single tap then waits 260 ms. */
  "DoubleTap",
  /**
   * NOT A COMPONENT — a Scroll that goes SIDEWAYS (components/Scroll.tsx `horizontal`): a week of days, a row of anything
   * longer than the screen. Its own name because a build without it lays that row out DOWN the screen — a ScrollView puts
   * its children in contentContainerStyle, so a flexDirection on the box is ignored — and a week drawn as a column is
   * worse than the arrows it replaces. The server keeps the arrows for a build that does not say this.
   */
  "ScrollX",
  /**
   * NOT A COMPONENT — the kit's extras for the new screens: TextField keyboard / autoFocus / maxLength (TextField.tsx);
   * Screen and Scroll startAtEnd; a dotted border with a radius drawn dotted on Android too (Stack.tsx); callEndpoint.stay
   * (a phone never fetches the screen again after a write, so it has nothing to skip); a failed call's { code, message } at
   * `lastError` (actions.ts, as before).
   */
  "KitExtras",
  /**
   * People as their own tiny bots (types.ts section 3j). PersonBot: a person's full tiny bot standing in a size x size box, on the
   * bots' engine with the catalog's avatar and the person's colour, idling on his own seed; every one on a screen on one loop,
   * paused off screen (bots/PersonBot.tsx, personBotCore.ts). MentionField draws one in each row of its "@" list from the row's
   * `bot`. The server shows people this way only to a build that says it; others get a plain circle in the person's colour.
   */
  "PersonBot",
  /**
   * NOT A COMPONENT — PersonBot's `avatar` may be a look of its own (a spec over Blip, as BotBuddy takes), not only an id in the
   * catalog (personBotCore.ts readPersonBot; looks.avatar compiles it). The Wall's bots are drawn this way, each made from parts by
   * its owner; a build without it is sent the catalog's character nearest the look. With it, `gestures` names the moments
   * that one bot plays now and then instead of everyone's: its own signature move.
   */
  "PersonBotLook",
  /**
   * NOT A COMPONENT — a node's `on.onSwipeLeft` / `on.onSwipeRight` fire on a sideways swipe across it (swipe/Swipe.tsx, the rule
   * in swipeCore.ts): a finger that goes sideways more than up or down, far enough or fast enough. The Wall's bot maker is
   * swiped through this way; a build without it is given arrows to tap.
   */
  "Swipe1",
  /**
   * NOT A COMPONENT — the messages' face: "Tailzu Bricolage", "Tailzu Bricolage Medium" and "Tailzu Bricolage SemiBold"
   * (Bricolage Grotesque 400, 500, 600). Loaded as the Geist faces are, from the bootstrap's `fonts` (theme/remoteFonts.ts), which
   * the server fills with them for a build that says this; others get the same nodes in Geist.
   */
  "FontBricolage",
  /**
   * NOT A COMPONENT — a notification button that opens the app (Pay, Send, No, Open map) hands its id to the push's screen as the
   * `button` param (notifications/push.ts onTap). A plain tap on the notification has none, so the server's hand-off screens open
   * WhatsApp, UPI or Maps only for the button, and a tap just to look opens the Plan. Builds without it hand off on neither.
   */
  "PushButton",
  /**
   * NOT A COMPONENT — "X0 is calling" (notifications/calls.ts; the server's bots.plan.call screen). It promises the call screen's
   * pieces: speak.loud (on the speaker even with the silent switch on) and speak.onDone (run once when said, stopped or failed),
   * with "$state" filled in speak.text (sdui/voice/speech.ts); voiceLive.duplex (one audio session that plays and records, held
   * between turns: voice/voiceLive.ts); and Text format "elapsed" ("0:12" since a start time, ticking: components/Text.tsx). The
   * same name goes with the push token (callsCore.ts callCaps), where it says this JavaScript takes calls.
   */
  "BotCall",
  /**
   * NOT A COMPONENT — the launch ends on the bot's face. This bundle carries the head's art (assets/launch/head.png) and the header's
   * face (assets/launch/face.png, an Image `source: { asset: "LaunchFace" }`, media/resolveMedia.ts) and plays look format 3
   * (launch/launchCore.ts): the glasses fly to where Xobe's header draws the face and the head grows round them. The server then
   * draws that face in the header in place of the dotted mark and serves format 3 as "app.splash.look". Said only by a binary whose
   * native splash is plain black (8.9.3 on, launchCore faceBuild; client/capabilities.ts), because the glasses fly out of black.
   */
  "LaunchFace",
  /**
   * NOT A COMPONENT — THE TYPE BOX REMEMBERS: a TextField's or MentionField's `keep: { box, path }` (drafts/draftKeep.ts, the
   * rules in draftKeepCore.ts). What was typed and not sent is kept on the phone for the account, comes back after the app is
   * killed or the screen is fetched again, and is saved to `path` (GET / PUT) so the person's other devices show it too; a
   * live `draft:<box>` event says another device wrote. JavaScript alone, so said by every bundle that has it. The server
   * sends `keep` only to a build that says this; others keep the box as it always was.
   */
  "DraftKeep",
  /**
   * NOT HERE, ON PURPOSE — `VoiceRealtime` (Nudj's call as a live conversation: the voiceCall and voiceCallSet actions,
   * voice/callRealtime.ts). The live client is native code (react-native-webrtc, tulmi-stream's callAudio), so the name is not
   * this bundle's to promise: it comes from the bridge's `binaryFeatures` ("realtimeCall" → device/binaryCore.ts) and is added
   * by client/capabilities.ts. The same JavaScript on an older binary says nothing, so the server keeps today's turn call for it.
   */
] as const;

export const CORE_ACTIONS = [
  // nav & flow
  "navigate", "navigateBack", "switchTab", "openUrl", "openSettings",
  "openInAppBrowser", "dismiss",
  // data
  "callEndpoint", "refresh",
  // the tab you are on, tapped again: its pull plays and it refreshes (bots/tabTap.ts)
  "tabAgain",
  // "Hey Xo" on this phone, on or off (media/wake.ts)
  "wakeSet",
  // a file the phone already has, to one of our paths (media.ts sendFile)
  "sendFile",
  // state
  "setState", "toggleState", "incrementState", "clearState",
  "toggleInArray", "appendState",
  // feedback
  "haptic", "toast", "snackbar", "stopMedia", "speak", "confetti",
  // system / share / clipboard
  "share", "shareFile", "copyToClipboard", "copyImage", "readClipboard",
  "sms", "email", "phone", "download", "saveToPhotos",
  // media pickers
  "pickImage", "pickDocument", "scanQR",
  // send a picked file, play a sound, speak into a field (media.ts)
  "uploadFile", "playAudio", "stopAudio", "recordVoice",
  // keep an ask to send when online, take one out, try one again, clear the sent (offline.tsx)
  "outbox",
  // listen with live words, turn by turn; stop listening (voice/voiceLive.ts; capability VoiceLive)
  "voiceLive", "voiceStop",
  // a live voice call, and getting the mic ready for one (voice/callRealtime.ts). Running them is this bundle's promise; whether
  // the binary can hold a live call is the binary's (VoiceRealtime, above), and without it the server sends neither.
  "voiceCall", "voiceCallSet",
  // a setting kept on this phone: the Sounds switch (sounds.ts)
  "devicePref",
  // what this phone remembers, and a live topic written into state (pure/SPEC.md 2.9, 2.10). Running them is
  // this bundle's promise; whether a SCREEN may use one is the `local` / `data` block in the handshake's
  // `blocks`, and a screen that does not name the block never gets them.
  "local.set", "local.remove", "subscribe",
  // one of our own calls (pure/SPEC.md 2.13, the `call` block; TAILZU-BACKEND/docs/rooms.md). Running them is this bundle's promise;
  // whether this BINARY can hold a call is the live client's, so the block is registered only where it loads (blocks/registry.ts).
  "call.join", "call.set", "call.leave",
  // permissions
  "requestPermission", "checkPermission",
  // location, contacts, health: running them is this bundle's promise; whether the binary can is the module's (permCaps.ts:
  // Location1, ContactPick1, Health1), and without it the server sends none of them.
  "location.area", "contact.pick", "health.sync",
  // the phone's own things, build 8.9.1 (docs: perms2): the calendar editor and busy times, one Reminders list, whether a Focus is
  // on, and the arrival reminders the phone itself watches. Running them is this bundle's promise; whether this BINARY can is the
  // module's (permCaps.ts: CalendarAdd1, CalendarRead1, Reminders1, Focus1, Arrival1), and without it the server sends none.
  "calendar.editor", "calendar.sync", "reminders.sync", "focus.sync", "arrival.sync",
  // "Wait while I'm driving", on or off (Motion1). ANDROID can only answer the driving check while it is registered, and off
  // has to delete that registration, so the person's switch has to reach the phone both ways (perms2 5.2).
  "motion.watch",
  // Quiet phone's own screen (Android, QuietPhone1).
  "quiet.open",
  // auth
  "biometricPrompt", "signOut",
  // IAP
  "iap.showPaywall", "iap.subscribe", "iap.restore", "iap.checkEntitlement",
  // notifications
  "scheduleNotification", "cancelNotification", "requestPushPermission",
  // analytics
  "analytics.track", "analytics.identify", "analytics.reset",
  // calendar
  "calendar.addEvent",
  // review
  "requestReview",
  // mic handoff — main app records + refines, keyboard inserts (see
  // targets/keyboard/TulmiHandoff.swift and modules/tulmi-bridge).
  "completeKeyboardHandoff", "cancelKeyboardHandoff", "armFlowSession", "endFlowSession",
  // cache / dev
  "clearCache", "reloadApp",
  // composition
  "sequence", "parallel", "condition", "delay", "log",
] as const;

/**
 * Named layouts the app can compose from `template` + `blocks`: none. Every
 * screen the Bots app sends is a full `root` tree.
 */
export const CORE_TEMPLATES = [] as const;
