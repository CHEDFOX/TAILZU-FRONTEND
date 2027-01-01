# X0 Bot app — architecture

> Building a screen, a visual or anything the app draws? Read `TAILZU-BACKEND/docs/renderer.md` first: build it as server
> data with the existing blocks and catalogs, not as a new client component.

X0 Bot (the Bots app) is the phone client of Tailzu: an Expo / React Native app in TypeScript for iOS and
Android, plus the native parts JavaScript cannot be: two system keyboards, the widgets and Live Activities, the
share extension and a live-dictation socket.

The app is a **server-driven renderer**. It asks the backend (`TAILZU-BACKEND`) for a bootstrap — theme,
navigation, labels and flags — and then for screens, each a JSON tree of nodes and actions, and draws them with a
fixed registry of components. Nearly every product change ships from the server with no release; JavaScript changes
ship over the air (`eas update`), native changes need a store build.

**Only what serves on `main`:** the app, what builds and ships it, its tests, and its guides. Films, clips, store pictures and
previews are never merged; the ones there were are in the history (`docs/store-listing.md` says how to get them).

**Tests** sit beside their modules as `*.test.ts` (Node's test runner over the pure `*Core.ts` modules and helpers). They run on
every push (`.github/workflows/tests.yml`). A change comes with its test, and a test that fails is fixed, never skipped.

Sibling repos: `TAILZU-BACKEND` (the server and the screens' source), `TAILZU-DESKTOP` (the desktop app, which
shares the bot tiles' engine with this one), `TAILZU-WEB` (the site).

## The tree

```
.github/workflows/        CI: OTA updates and store builds (eas-release), taking an update back (undo-update), the tests, native compile checks, the keyboard simulators
app/                      the Expo app
├─ index.ts               entry: holds the splash, registers the notification background task, mounts App
├─ App.tsx                root: primes the knobs, loads the app inside an error boundary, Blip's overlay, the launch curtain
├─ app.config.ts          Expo config: ids, version, permissions, plugins, native targets
├─ eas.json               build and submit profiles
├─ assets/                icons, the launch art (assets/launch), the iOS privacy manifest
├─ src/                   the TypeScript app (below)
├─ modules/               local Expo native modules (Swift + Kotlin) and config plugins
│  ├─ tulmi-bridge/       app ↔ keyboard/widgets bridge: App Group, Keychain, Flow session, Live Activities, Android widgets, shortcuts
│  ├─ tulmi-keyboard/     the Android keyboard (InputMethodService) and its config plugin
│  ├─ tulmi-paste/        a chat box's own Paste takes a picture (iOS: hooks on the text boxes; Android: a content receiver)
│  ├─ tulmi-quiet/        Quiet phone, an opt-in Android home screen made of words with the person's own waits, limits and shut hours (Kotlin, in a process of its own)
│  ├─ tulmi-share/        share-in: the Android share intent, and the iOS share extension's App Group hand-off
│  ├─ tulmi-stream/       live dictation over a WebSocket (native mic capture)
│  └─ withPrivacyManifest.js   copies assets/PrivacyInfo.xcprivacy into the iOS app
├─ plugins/               config plugins for the generated native projects: withNoMetaIos.js (no Meta and no tracking
│                         prompt in the iPhone binary), withNoWebrtcFgs.js, withWebrtcPin.js
└─ targets/               iOS extensions (@bacons/apple-targets)
   ├─ keyboard/           the iOS keyboard extension (+ ci/: the simulator harness)
   ├─ share/              the share extension
   └─ widgets/            WidgetKit: the X0 widget, Live Activities (Bots at work, the mic session, setup), controls
docs/                     guides: launch, shipping, streaming protocol, SMS/OTP setup, keyboard spec, store listing
tools/
├─ ci/                    scripts the workflows run (ios-version.mjs, last-update.mjs) and the Swift stand-in for ExpoModulesCore
├─ knobs/                 knob manifests (app-knobs.json, keyboard-knobs.json) and the extractors that write them
├─ keyboard-sim/          types into the iOS keyboard's real touch code on Linux (CI: keyboard-sim)
├─ offline-words/         runs the iPhone's rules for dictation with no internet (OfflineWords.swift) on Linux (CI: keyboard-sim)
└─ android-compile/       check.sh: fast local type-check of the Android keyboard's Kotlin; test.sh: the same rules on Android
                          (OfflineSteps.kt, CI: keyboard-sim); jars.sh: the compiler both use
```

### `app/src`

```
src/
├─ api.ts                 the backend "brain" client: refine, transcribe, stream config, health
├─ security.ts            what a link, URL or screen id from the server may do
├─ storage.ts             what the app keeps on the phone (backend URL, language, launch count, knob snapshot…)
├─ sdui/                  the server-driven UI engine
│  ├─ SduiApp.tsx         the shell: state, the hooks below in order, and the frame (header, screen, tabs, toast, overlays)
│  ├─ Renderer.tsx        a node → its component: bindings, conditions, events, motion, styles
│  ├─ swipe/              a node's onSwipeLeft / onSwipeRight (Swipe1): Swipe.tsx wraps it, swipeCore.ts says what a swipe is
│  ├─ registry.ts         what this build declares to the server (node types, actions, capabilities)
│  ├─ actions.ts          the action interpreter (navigate, setState, callEndpoint, iap.*, …)
│  ├─ fill.ts             "$state.x" references in an action's params and text
│  ├─ state.ts            the per-screen Store (dot-path get/set)
│  ├─ knobs.ts            every server-tunable label and value, with its compiled-in fallback
│  ├─ types.ts            the wire types (client mirror of TAILZU-BACKEND shared/types/sdui.ts)
│  ├─ shell/              the shell's parts: Header, TabBar, ToastView, ScreenHost, LaunchCardOverlay,
│  │  │                   UpdateGateOverlay, ConnectionScreen, ErrorBoundary, edge-swipe gestures, tab icons, styles
│  │  └─ hooks/           one hook per concern of the shell (boot, session, keyboard entry, splash, navigation, …)
│  ├─ client/             transport: bootstrap + disk copy, screens + caches, capabilities, errors, endpoint, update check
│  ├─ theme/              ThemeContext, the type scale (typeRole), style resolution, remote fonts
│  ├─ components/         one file per node component; components/index.ts is the REGISTRY
│  ├─ bots/               the Bots app's living components: BotTiles, BotCard, BotBuddy, Home's header, pull-a-bot, BotStage
│  │                      (a bot with a thought; stageCore.ts its geometry and taps; thought.ts what a field in it may ask),
│  │                      BotCrowd (a box of tiny bots), PersonBot (a person as their own tiny bot, idling; personBotCore.ts
│  │                      his box, his idle and the one loop every PersonBot shares)
│  ├─ voice/              live words turn by turn (voiceLive / voiceStop: voiceLive.ts on tulmi-stream, voiceLiveCore.ts the loop),
│  │                      Plan Ease's call as a live conversation (voiceCall / voiceCallSet: callRealtime.ts on one WebRTC
│  │                      connection to the voice service, callRealtimeCore.ts its rules), and the voice bus (voiceBus.ts:
│  │                      the words and the level, kept out of the screen's state)
│  ├─ live/               live updates over the socket, and an answer's words streamed into state (askStream)
│  ├─ drafts/             a type box that remembers (DraftKeep): what was typed and not sent, kept on the phone and on the server
│  └─ offline/            the connection, the Offline page switch, the outbox, the can't-reach-the-server card
├─ auth/                  sign-in
│  ├─ AuthGateScreen.tsx  the gate: email/phone code flow, Apple, Google; draws the server's sign-in tree when it has one
│  ├─ gate/               the gate's parts: pills, country sheet, glyphs, look, styles, Apple and Google sign-in hooks
│  ├─ sdui/               the sign-in screen's SDUI nodes (SwipePill, CodeEntry, …) and their render context
│  └─ …                   Supabase client and config, captcha, sign-in links (PKCE state), session restore
├─ onboard/               Blip, the onboarding's character: stage, spots, figure, motion, the Skia overlay
├─ botTiles/              the living bot tiles' engine (core.ts, shared with the desktop), looks catalog, Skia surface
├─ media/                 media player and registry, uploads / audio / voice recording actions, the bots' sounds
├─ launch/                the launch curtain (glasses, the head, the flight to Xobe's header: launchCore.ts has the maths), the face hold (useFaceHeld) and its timing
├─ billing/               RevenueCat purchases, store prices, managing a subscription bought elsewhere
├─ notifications/         push token, notification categories and buttons, the background task for them, Plan Ease's calls
├─ widgets/               what the app hands the widgets: glance, now, quick access, Flow copy, theme
├─ quickActions/          the app icon's long-press items
├─ share/                 share-in: files from other apps to the backend, then the share screen
├─ deeplinks/             tulmi:// and universal-link parsing
├─ device/                device signals (microphone, keyboard enabled / full access; signalsCore.ts holds the one rule
│                         about which keyboard reading may leave the phone); what the binary can do that an
│                         update cannot add (binaryCore.ts: Time Sensitive pushes, the widget's steps, the live call)
└─ telemetry/             Sentry, PostHog analytics, Meta ads
```

## Where to find X

| Looking for | Go to |
|---|---|
| App start, the splash hold | `app/index.ts`, `app/App.tsx` |
| The shell: boot, navigation stack, tabs, toast | `src/sdui/SduiApp.tsx` and `src/sdui/shell/hooks/` |
| Bootstrap and first screen | `shell/hooks/useBootLoader.ts`, `sdui/client/bootstrap.ts` |
| Fetching and caching screens | `shell/hooks/useCurrentScreen.ts`, `sdui/client/screens.ts` |
| Rendering a node tree | `src/sdui/Renderer.tsx` |
| A screen the crash guard held back (two launches died on it): a card with Try again, never a blank page | `sdui/shell/ScreenOffCard.tsx`, `sdui/safety.ts` (`giveScreenBack`), rules in `sdui/safetyCore.ts` |
| A node component (Screen, Stack, Text, Image, Button, …) | `src/sdui/components/<Name>.tsx`; the type → component map is `components/index.ts` |
| The Bots kit (tiles, cards, buddy, Home's header, pull-a-bot) | `src/sdui/bots/`; engine in `src/botTiles/` |
| The @ and / field as TALK uses it (`pick: "bot"`: a bot picked from "/" becomes the chip and nothing is fetched; `commands`, the rows under the bots): capability `MentionCommands`. Without it the server draws Talk the plain message box, which sends through the same door. Each bot in "/" is its own tiny bot (PersonBot with its `kind`). "@" with nobody to show: the screen's `addPeople`, a + and tiny words (capability `MentionAdd`; Xobe opens its add-a-person card) | `sdui/components/MentionField.tsx` + `mentionCore.ts` (`pickAddPeople`), `sdui/bots/personBotCore.ts` (`kind`), declared in `sdui/registry.ts` (TAILZU-BACKEND/docs/talk-door.md) |
| Text that MEANS an "@" and is not a catalog key (`\@Mom`, an email address, Talk's "@" mark): without the escape a prop starting with "@" is looked up and a miss BLANKS it | `sdui/Renderer.tsx` (a node's props), `sdui/fill.ts` (an action's text); the server writes the backslash (`experience/bots/kit.ts atText`) |
| Spaces' pieces (section 3i): a bot with a thought, a crowd, a vanishing row, the @ and / field, live words | `sdui/bots/BotStage.tsx` + `stageCore.ts`, `sdui/bots/BotCrowd.tsx`, `sdui/components/Vanish.tsx`, `sdui/components/MentionField.tsx` + `mentionCore.ts`, `sdui/components/LiveWords.tsx` + `liveWordsCore.ts`; walking, roaming, listening, the thought's trail and follow in `src/botTiles/core.ts` |
| A person as their own tiny bot (section 3j: no initials anywhere in Spaces), in the "@" list too | `sdui/bots/PersonBot.tsx` (the node, PersonBotView for a list drawn from data), `sdui/bots/personBotCore.ts` (his box, his idle recipe and gestures, the one loop; tested on the real engine) |
| The messages' face (Bricolage Grotesque, capability FontBricolage) | no file of its own: the bootstrap's `fonts` names "Tailzu Bricolage", "… Medium", "… SemiBold" for a build that declares it, and `theme/remoteFonts.ts` registers them as it does Geist (the files and their licence are the server's, TAILZU-BACKEND tulmi/fonts) |
| Talking to a bot (voiceLive, voiceStop) | `sdui/voice/voiceLive.ts` (the microphone, the screen's actions), `voiceLiveCore.ts` (turns, pauses, the made-up level), `voiceBus.ts` |
| Plan Ease's call as a live conversation (`voiceCall`, `voiceCallSet`; capability `VoiceRealtime`, a store build only): one WebRTC connection from the phone straight to the voice service, our server doing the handshake with its own key and holding the session beside it, the data channel read only | `sdui/voice/callRealtime.ts` (the microphone, the connection, the screen's actions; the one guarded `require` of `react-native-webrtc`), `callRealtimeCore.ts` (phases, the words kept, the write throttle, the timers, the echo-canceller list, which screen holds the call) + `.test.ts`, `callRealtime.imports.test.ts` (no file imports the client), `callRealtime.turns.test.ts` (one microphone at a time: End
mid-open, two taps, the warm-up still opening, the app going behind something while it connects, a brief ICE "disconnected"); the phone's call audio in `modules/tulmi-stream` (`callAudio`: speaker, focus, interruptions; the software echo canceller in `CallAec.kt` + `TulmiStreamPackage.kt`, applied at the start of the app, `android/consumer-rules.pro`); the binary's own promise in `src/device/binaryCore.ts` (`realtimeCall`); the call ended with the screen in `sdui/shell/ScreenHost.tsx` and the Flow question in `modules/tulmi-bridge/index.ts` (`isFlowActive`); the native config in `app.config.ts`, `plugins/withNoWebrtcFgs.js` and `plugins/withWebrtcPin.js`; the protocol in `docs/STREAMING.md` |
| A real site in a signed-in WebView (`siteView`: a site's own sign-in, or an unseen read of a watched page): https only, and the start page, the name shown and every host it may go to must be one site (a sign-in may also hand off to another company's: Google, Apple, Facebook, capability `SiteViewSocial`; Microsoft, Okta, GitHub, Amazon and the rest, capability `SiteViewSso`; all compiled in, the same list as the server's `src/sites/handoffs.ts`, and a new one goes in here first); anything else draws nothing. A sign-in that wants to go on at an address on no list is not refused in silence: the person is shown the address and says | `sdui/components/SiteView.tsx` (draws), `signInHosts.ts` (the list, `goesOnTo`) + `.test.ts`, `SignInGoesOn.tsx` (the question), `siteViewCore.ts` (`siteViewOf`, `sameSite`, `hostAllowed`, and the pure rules of the account's session below) + `.test.ts` |
| Landing on a site's sign-in: the page is looked at every 0.7 s until it shows one and every 2 s after, covered meanwhile ("Opening the sign-in page"); where none has shown in 14 s, or 5 s after there was nothing more to press, the cover stays and says so, with "Look for it myself", and the site is not shown in its place; one that will not open says that; a check for people is shown, being theirs to pass; one they are signed in to already is through; a start that is not the site's home gets six looks to draw its form, one that is not there (404) none; a page that loads anew at the same address is asked for its sign-in again, three times at most; on Android the page gives up the room the keyboard takes | `sdui/components/SiteView.tsx`, `SiteNowhere.tsx` (what stands in the site's place), `siteViewCore.ts` (`lookEvery`, `coverOf`, `signInStep`, `startGone`, `loadedAgain`) + `.test.ts`, the words `siteView.*` in the knobs |
| X0 doing a thing on a site while they watch (SiteView mode `act`, capability `SiteViewAct`, JavaScript alone): the page is looked at with the server's script, what it saw goes to `act.at` on our API, the one step that comes back is run, and it is looked at again until the server says it is over; a look lost to a page change is asked again, a failed ask tried again a few times. What may be pressed is the server's to decide (its docs/site-act.md) | `sdui/components/SiteView.tsx` (the loop), `siteViewCore.ts` (`actAtOf`, `actReplyOf`, `actRetryMs`) + `.test.ts` |
| A site's sign-in belongs to the ACCOUNT, not the phone (SiteView's `session: { at }`, capability `SiteViewSession`, a store build only): before the site opens the WebView waits on about:blank while the server's cookies (and localStorage rows) are loaded into its store, and once a sign-in is through, or a read has answered, what the store holds for the site (httpOnly cookies too) is PUT back, never an empty cookie list. Declared only when the native cookie module is really in the binary. The hold is about:blank on Android and an empty page given as text on the iPhone (`siteViewCore.ts` `holdSource`), and a bundle with that fix also says `SiteViewSession2`, the name the server needs before it sends an iPhone the session | `sdui/components/siteSession.ts` (the GET and the PUT through `callEndpoint`, 5 s each), `siteCookies.ts` (the one lazy `require` of `@preeternal/react-native-cookie-manager`, read / clear / set against the WebView's store; iOS's Foundation store is kept in step because `sharedCookiesEnabled` mirrors it), `siteViewCore.ts` (cookie mapping both ways, which hosts, the storage scripts, `mayPut`), the capability filter in `sdui/client/capabilities.ts`, the name in `sdui/registry.ts` |
| A type box that REMEMBERS (TextField's or MentionField's `keep: { box, path }`, capability `DraftKeep`): what was typed and not sent stays after a kill or a screen fetched again, and shows on the person's other devices. One record per account and box on the phone (`local.ts`, `draftKeep.<box>`: `{ v, at, d }`, written at every change, wiped at sign-out), put in the box before its first frame (`Store.seed`); saved with `PUT <path> { value, from }` after a quiet `draft.saveMs` (1200), at once when emptied or sent, and now when the app goes to the back or the field goes away; asked with `GET <path>` at mount and back in front, taken only when clean, newer and asked after the last change here. A live `draft:<box>` event (`{ from, at }`) asks again, never reloads a screen; our own echo is ignored by `from`, a random id per app run. The calls go straight to fetch with `commonHeaders()`, never through `callEndpoint` (which clears kept answers on every write). Knobs `draft.enabled`, `draft.saveMs` | `sdui/drafts/draftKeepCore.ts` (`DraftBox`: every rule, + `.test.ts`), `sdui/drafts/draftKeep.ts` (`useDraftKeep`, `draftEvent`, the IO), `sdui/components/TextField.tsx`, `MentionField.tsx`, `sdui/live/live.ts` onEvent, declared in `sdui/registry.ts` |
| A dotted border with round corners; the screen behind an overlay, blurred | `sdui/components/dotted.tsx` (Stack draws it), `sdui/components/blur.tsx` (BotCard, BotStage) |
| A card from the bottom that the finger drags open, down and away, with a list in it (capability `DragSheet`: who liked a Wall post) | `sdui/components/DragSheet.tsx`, its rules `dragSheetCore.ts` (whose a finger's move is, where it rests, where it lands) |
| Actions (what a tap does) | `src/sdui/actions.ts`; media actions in `src/media/media.ts` |
| Quiet phone (Android, in a build with `TULMI_ANDROID_QUIET`): the home screen made of words, the question before an app, limits, shut hours, held notifications, screen time. All of it is native and stays on the phone; JavaScript only opens it (`quiet.open`, capability `QuietPhone1`) | `modules/tulmi-quiet/` (`QuietPhone.kt` first; the rules in `QuietRules.kt`, `QuietUsage.kt`, `QuietHold.kt`, tested on the JVM), its parts in the manifest by `modules/tulmi-quiet/plugin/withTulmiQuiet.js`, `src/device/quiet.ts` + `quietCore.ts` (TAILZU-BACKEND/docs/quiet-phone.md) |
| Copy and paste in a chat: selectable words (`TextSelect`), a picture copied (`copyImage`, `CopyImage`), a picture pasted into a box (`PasteFiles`: a long press in a box with `on.onPasteFiles` puts up our Paste bubble, the system's own paste button on iOS 16+, over the air; a binary with `modules/tulmi-paste` uses the box's own system Paste instead; uploadFile pick "clipboard") | `sdui/components/Text.tsx`, `sdui/components/pasteKey.tsx` + `pasteCore.ts` (used by `TextField.tsx`, `MentionField.tsx`), `modules/tulmi-paste/`, `sdui/actions.ts` copyImage, `src/media/media.ts` fromClipboard, declared in `sdui/registry.ts` (TAILZU-BACKEND/docs/copy-paste.md) |
| What the build declares to the server | `src/sdui/registry.ts` |
| Theme, type scale, styles | `src/sdui/theme/` |
| Knobs (server-tunable values) | `src/sdui/knobs.ts`; manifest `tools/knobs/app-knobs.json` (`node tools/knobs/extract.mjs`) |
| Sign-in | `src/auth/AuthGateScreen.tsx`, `src/auth/gate/`, server-drawn variant `src/auth/sdui/` |
| Session restore, sign-out cleanup | `shell/hooks/useAuthSession.ts`, `src/auth/restore.ts`, `sdui/client/bootstrap.ts` (forgetAccountData) |
| Purchases / paywall gate | `src/billing/purchases.ts`; the gate in `shell/hooks/useBootLoader.ts`; `iap.*` in `actions.ts` |
| Keyboard ↔ app (mic handoff, Flow session) | `shell/hooks/useKeyboardEntry.ts`, `useFlowArming.ts`, `src/widgets/flow.ts`, `modules/tulmi-bridge/` |
| Dictation with no internet: the phone's own speech recognition writes it, plain (docs/STREAMING.md) | iPhone, in the app that records for the keyboard: `modules/tulmi-bridge/ios/FlowSessionManager.swift` (keeps the sound, `readHere`), `OfflineSpeech.swift` (Apple's recognizer, on the phone only), `OfflineWords.swift` (language, sentences); the person's yes is `requestPermission` "speech" (capability `OfflineSpeech1`, a store build only). Android, in the keyboard: `TulmiOffline.kt`, `OfflineSteps.kt`, `Stream.kt` (`keep`, `onLost`) |
| iOS keyboard | `app/targets/keyboard/` (spec: `docs/keyboard-spec.md`) |
| Android keyboard (a password box, `state.secured`: no suggestions, mic or Refine; a field that asks not to be learned from, IME_FLAG_NO_PERSONALIZED_LEARNING such as an incognito tab, `state.unlearned`: no text around the caret, field kind or label sent with a dictation) | `app/modules/tulmi-keyboard/android/` (`TulmiKeyboardService.kt` refreshReturnKeyLabel decides both) |
| Widgets (iOS / Android) | `app/targets/widgets/` / `modules/tulmi-bridge/android/…/TailzuX0Widget.kt`; data from `src/widgets/` |
| Widget lines that switch on their own (the glance's `steps`: a leave-by, then the next thing) | `src/widgets/glanceCore.ts` (`cleanSteps`, `glanceAt`, the rule), `targets/widgets/X0Glance.swift` (`asOf`, `X0Provider`), `modules/tulmi-bridge/android/…/X0Steps.kt` and `TailzuX0Widget.kt` (the step alarm) |
| What only the binary can promise the server (PushTimeSensitive with the push token, GlanceSteps in the bootstrap and `steps=1` on the glance, VoiceRealtime for the live call) | `src/device/binaryCore.ts` (`binary.ts` reads the bridge's `binaryFeatures`, `TulmiBridgeModule.swift` / `.kt`); the Time Sensitive entitlement in `app.config.ts` |
| Which notification button opened the app (`PushButton`): an opening button's id goes to the push's screen as its `button` param, a plain tap has none, so the server's hand-off screens open UPI, WhatsApp or Maps only for Pay, Send, No or Open map | `src/notifications/push.ts` onTap, `categoriesCore.ts` pressedButton; declared in `src/sdui/registry.ts` |
| A notification button pressed once is answered once (Plan Ease follow-through): the act key is the push and the button (`pressKey`, from `data.pushId`, never the notification's identifier, which a follow's pushes share as their collapse id); a tap is remembered by notification, push and button (`tapSeenKey`); the same press still being answered by its other copy (409 in_progress) is tried again, not refused; the server's buttons registered on every bootstrap, the newest list last (`latestOnly`) | `src/notifications/categoriesCore.ts` (pressKey, answerKey, tapSeenKey, retryable, latestOnly), `actions.ts`, `push.ts` onTap, `categories.ts`; the bootstrap effect in `src/sdui/SduiApp.tsx` |
| "X0 is calling" (a leave-by or a bill due today rings the phone): the token caps, Android's call channels, the iPhone's ringtone, clearing old rings; the call screen's pieces (speak loud / onDone, voiceLive duplex, Text "elapsed") | `src/notifications/calls.ts` + `callsCore.ts`, `ringtone.ios.ts` / `ringtone.ts` + `ringtoneCore.ts`, `assets/sounds/x0_ring_1.wav` (made by `tools/sounds/make_ring.py`); `src/sdui/voice/speech.ts`, `voice/voiceLive.ts`, `components/Text.tsx` + `elapsedCore.ts`; declared as `BotCall` in `src/sdui/registry.ts` |
| Live Activities | `targets/widgets/BotsActivity.swift`, `FlowActivity.swift`, `SetupActivity.swift`; started from `modules/tulmi-bridge/ios/*LiveActivity.swift`; JS side `src/widgets/glance.ts`, `src/widgets/flow.ts` |
| Live updates (screens refreshed from another device) | `src/sdui/live/` |
| Offline page and outbox | `src/sdui/offline/` |
| Deep links | `src/deeplinks/router.ts`; which screens a link from outside may open, and only the params their links carry (an allow-list of every screen the backend, the widgets, quick actions, keyboards and desktop write into a `tulmi://screen/` link; the server can replace it with `deeplink.screens` / `deeplink.screenParams`) in `linkScreensCore.ts` + `.test.ts`; handled in `shell/hooks/useStartup.ts`; allowed bare actions in `useDeepLinkActions.ts` |
| Push notifications | `src/notifications/` |
| Share-in | `src/share/`, `modules/tulmi-share/`, `targets/share/` |
| Telemetry (Sentry, PostHog, Meta on Android only) | `src/telemetry/`; started in `shell/hooks/useStartup.ts`. Meta ships on Android alone: `plugins/withNoMetaIos.js` and `package.json`'s `expo.autolinking.ios.exclude` keep the SDK, the tracking prompt and every Facebook key out of the iPhone binary, and `meta.ts` leaves at once on iOS |
| Onboarding character (Blip) | `src/onboard/` |
| Launch animation | `src/launch/` |
| Live dictation protocol | `docs/STREAMING.md`, `modules/tulmi-stream/` |
| CI and release scripts | `.github/workflows/`, `tools/ci/` |
| Store listing and media | `docs/store-listing.md` |

## How the parts connect

**Boot.** `index.ts` holds the native splash and mounts `App`. `App.tsx` reads the last bootstrap's labels and
flags from a synchronous store and points the knobs at them *before* requiring the rest of the app (module-scope
values read knobs), then renders `SduiApp` inside an error boundary, with Blip's overlay and the launch curtain on
top. On a first launch it briefly waits for a pending OTA update.

**Session.** `useAuthSession` restores the Supabase session (a reinstall starts signed out; a refresh that fails
for a moment does not sign anyone out). No session → the sign-in gate (`AuthGateScreen`), which draws the server's
sign-in tree when the bootstrap sends one and the native screen otherwise. Sign-out clears everything the account
left on the phone.

**Bootstrap → screen.** `useBootLoader` reads the device signals, then paints from the bootstrap on disk while the
fresh one is fetched (`POST /v1/app/bootstrap`, with the capabilities from `client/capabilities.ts`). Committing a
bootstrap sets the knobs, fonts, layout direction, media registry, the widgets' data and the paywall gate, then
picks the first screen. `useCurrentScreen` fetches the screen on top of the stack (`POST /v1/app/screen`), drawing a
cached copy at once and revalidating behind it; `ScreenHost` gives each screen its `Store` and renders its tree
with `RenderNode`.

**Rendering.** `Renderer.tsx` walks the tree: for each node it binds props to the screen's state (`bind`), checks
`visibleIf`, resolves conditional style values and theme tokens, wires its events (`onAppear` fires when the node
becomes visible), and hands it to the component the registry names for its `type`. A type the build does not draw
falls back to the node's `fallback`; the server only sends what `registry.ts` declares.

**Actions.** A node's events name actions; `runAction` (`actions.ts`) interprets them — navigation through the
shell's `NavApi`, state changes on the screen's `Store`, `callEndpoint` to the backend (only under `/v1/`), media,
purchases, permissions, haptics, composition (`sequence`, `condition`, …). Offline, eligible calls wait in the
outbox and are sent in order once the phone is back.

**Native.** JavaScript reaches native code through the local modules: `tulmi-bridge` (App Group / Keychain shared
with the keyboards and widgets, the background Flow session that keeps the mic warm for the keyboards, Live
Activities, Android widgets and shortcuts), `tulmi-stream` (live dictation, and the phone's audio for a live call:
`callAudio`), `tulmi-share`, `tulmi-paste` (a picture pasted through a chat box's own Paste), `tulmi-quiet` (two functions: is it on, and open its screen). A store build also links `react-native-webrtc` for the live call. Optional native modules
are `require()`d inside functions on purpose, so a binary without one keeps working. The keyboards fetch their own
SDUI config from the server and run in their own processes.

**Calls.** Plan Ease can ring the phone for a leave-by or a bill due today instead of sending the push (the backend's
`docs/plan-ease.md` "Calls" has the whole story). It is an ordinary notification, "<Name> is calling" with Answer and Not
now (the server's categories `x0_call` and `x0_call_missed`, registered like any other), never CallKit or VoIP. The server
rings only a token whose `caps` say `BotCall` (`push.ts` registerForPushToken, `callsCore.ts` callCaps): always on iOS, and on
Android only when `calls.ts` makeCallChannels has made the `calls` channel (high importance, the default sound, a call-like
vibration) and `calls_missed` (quiet), and the person has blocked neither Calls nor Reminders (`plan_reminders`). Without it
the phone gets today's push. An iPhone also says `BotRingtone` once `ringtone.ios.ts` has copied the tone, shipped in the
update as an asset, into the App Group container's `Library/Sounds` (the registration waits up to 2 s for it); only then
does the server name `x0_ring_1.wav` as the push's sound. Android cannot play a sound an update brings (a notification
sound is a `res/raw` resource), so `ringtone.ts` there says no, and the channel `calls_ring` is kept for a store build that
packs `res/raw/x0_ring_1.wav` (a channel's sound is fixed once it is made). Every push of one call shares a collapse id and
tag (`call-<id>`), so ring 2 and the missed call replace ring 1; what a device keeps anyway is cleared here: on launch and
on coming to the front, a ring older than 50 s by its own delivery time (`clearRingingCalls`; never a live ring, never a
missed call, never from a push's arrival), and on a tap or button on any of a call's notifications, all of that call's
(`dismissCall`, from `push.ts` onTap). Answer, a tap and Call back open the server's `bots.plan.call` screen; Not now is a
background `call` button. The screen relies on `speak` with `loud` and `onDone` (`voice/speech.ts`), `voiceLive` with
`duplex`, and Text `format: "elapsed"`, which the bundle declares as `BotCall`.

**A call that is a conversation.** The call above is turn by turn: the bot speaks, then listens, then speaks. A STORE BUILD
can answer it live instead — one WebRTC connection from the phone straight to the voice service, both sides talking, either
able to interrupt (`voiceCall` / `voiceCallSet`, `sdui/voice/callRealtime.ts`; `docs/STREAMING.md` has the protocol and the
rest of the reasoning). Our server does the handshake with its own key and holds a second connection beside the call for the
tools, the record and the endings, so the phone never holds a credential and the data channel it reads is read only. Because
the client (`react-native-webrtc`) is native, the capability `VoiceRealtime` is NOT in `registry.ts`: it comes from the
bridge's `binaryFeatures` (`realtimeCall`), so the very same update on an older binary says nothing, is sent no live call, and
keeps the turn-by-turn one. The one `require` of the client is behind that feature and inside try/catch: no file
may import it instead. While a call is on — from the moment the audio session
is asked for, a warmed-up microphone included — `media.ts` (sounds, playback, dictation), `media/sounds.ts` (the bots' little
sounds) and `voice/speech.ts` stand aside rather than take the audio session from under it, and leaving the screen ends the
call with it (`ScreenHost.tsx` → `callRealtimeCore.ts` `leaveCall`, beside `leaveMedia` / `leaveVoice` / `leaveSpeech`). One
microphone opens at a time: the warm-up (`voiceCallSet` `warm`, which returns at once so the answer goes out beside it), the
call, and a second tap each wait for the one in front instead of opening their own, and an End mid-open ends whatever holds
the call (`endCallNow`). A
Flow session is asked about before the microphone is opened (`modules/tulmi-bridge` `isFlowActive`) and ended if one holds
it; one that will not let go means no live call. The native side of it is `modules/tulmi-stream`'s `callAudio` (loudspeaker,
communication mode and focus, interruptions); the live client sets the session again as its sound starts, without the
loudspeaker on an iPhone, and the phone can drop it again at any moment of a call, so `callRealtime.ts` `loud` keeps asking for
as long as the call is up: at each change of turn and every few seconds. The software echo canceller for phones whose own one is weak cannot be chosen
when a call starts — React builds the live client's audio as the app starts, before any JS runs — so `prepare` remembers what
`SOFT_AEC_MODELS` asked for and `CallAec.kt` applies it at the next start of the app, from `TulmiStreamPackage.kt`'s
application listener; it reaches the client by name, which `android/consumer-rules.pro` keeps, and loads nothing of the
client on a phone that does not need it. Because of that, `callAudio` answers which canceller the process really has, and a
call that needs the software one and has the phone's own stays a turn call (`openMic`, before anything is sent to the server):
on those models the bot hears itself and could answer its own read-back. `openMic` is also the ONLY place the ask is written, on
purpose: it runs only for people the server sent a live call to, so a phone pays that start-up load only if someone on it really
gets live calls. The store build's config is `app.config.ts` plus
`plugins/withNoWebrtcFgs.js` (no screen-sharing foreground service in the merged manifest) and `plugins/withWebrtcPin.js`
(one named libwebrtc on both phones, instead of the floating versions the library asks for), with `SYSTEM_ALERT_WINDOW`
blocked. `runtimeVersion` is unchanged, following commit 63e40b4: new native code, gated on a binary feature.

**The tile engine.** `src/botTiles/core.ts` is the living tiles' physics and drawing, shared with the desktop app
and now with the server: `node src/botTiles/genDesktop.mjs` writes `TAILZU-DESKTOP/botTiles.js` and
`--server` writes `TAILZU-BACKEND/shared/bots/engines/f2.cjs` (the same bytes), and tests on all sides check the
copy is current. `genStarter.mjs` copies the server's looks catalog into `starter.ts` (and the desktop) at release,
cut down to the format this build plays.

**Scenes: looks format 2** (`src/botTiles/scene.ts`, new). A scene is data the same core draws: layered shapes that
morph, turn and scale; dot fields where every dot follows its own formula; springs; ropes and closed soft rings;
groups that act as joints; repeats; keyframes; and live inputs (taps, his voice, his own motion, the moment's
events). It can also fade, squash, turn or hide parts of the bot himself (`rig`). From here, a new animation this
language can express is a server push, not a release.

- `scene.ts` imports nothing: `core.ts` hands it the expression compiler (`XAPI`), so the dependency runs one way,
  and `genDesktop.mjs` puts the two files into one generated module.
- Every value is a number, an expression, keyframes or a spring — never code. Frames never parse and never allocate.
- A per-dot formula is split three ways before it runs: the parts that read no dot run once a frame, the parts that
  read only a dot's rest place run once a play, and only what is left runs per dot per frame. Half the dots are
  brought up to date each frame and all of them are drawn.
- A catalog that does not compile is refused whole (as today). A scene that misbehaves while playing — throws, goes
  non-finite, does not fit, is too slow — is dropped alone, and the bot, the grid and the loop carry on. It is then
  **dead for that play**: its track does not start it again, so a scene that throws every frame is built once, not
  once a frame. If it dies before it has finished one frame, the moment plays its `fallback` act instead, so nobody
  sees half a moment.
- The governor times a whole frame, not a piece of one: the step and both draw passes go into one sample, one a
  frame, in a 30-frame average against `SCENE_LIMITS.ms`. Over it the scene freezes at its `still` frame — its names
  are not written again, so nothing is evaluated — and over it again it is dropped.
- The screen's budgets (`liveScreen`, `opsScreen`, `dotsScreen`) are counted across every surface at once: a scene
  that would take the screen over them never starts, and that bot plays the rig only. Nothing is reported, because
  nothing is wrong with the scene.
- A `part` element draws a catalog part: `core.ts` owns parts, so it hands the drawing to the run (`onPart`) when
  the scene starts.
- `TileCtx` gained five optional members (`bezierCurveTo`, `clip`, `dots`, `rotate`, `scale`). A host without them
  still draws every scene: cubics become pairs of quadratics, a group's `clip` is skipped, and dots are drawn as
  arcs at the same quantized radii. `SkiaCtx` has all five; `dots` is one `drawPoints` per group, with a pooled
  point array. **Scenes themselves never use `rotate` or `scale`** — the core works out every transform itself, so
  Skia and Canvas2D cannot drift apart over degrees, pivots or stroke widths. Only `rig` uses them, around the
  bot's own drawing; a host without them draws him faded and hidden as asked, but not squashed or turned.
- A `repeat` may hold a chain or a dot field. Each copy keeps its own rope; a repeated field keeps every copy's
  dots in one buffer, copy by copy, so `j` hoists as a per-dot name like `i`. The budgets count the copies.
- A chain's `len` is the whole rope's rest length, end to end (the perimeter when `closed`), so `n` changes how
  fine it is, never how long.
- `renderStill(ask, at, size, scheme)` draws one frame of any moment as PNG bytes on a CPU raster, for the widgets,
  the Live Activities and the keyboard's prints (`src/native/botArt.ts` calls it). It reaches for Skia, the Skia 2D
  context and `core.ts` at call time and returns null if any is missing, so the window and the server, which are
  handed the same generated module, simply have no stills. `looks.ts` exports `currentLooks()` (awaits the kept
  copy, for a silent-push wake) and `looksNow()` (this instant, with the server's switched-off moments).
- `BotMoments2` is declared from JS in `src/sdui/registry.ts`, because the engine is backed only by JS in the same
  bundle. The kept catalog moved to `tz.botLooks.f2` and is compared on (v, f), not v alone.
- The bootstrap's capabilities carry `looks: { v, f, ok, why?, bad?, slow? }` so a push is never a silent no-op.
  Every surface that plays moments feeds it and the voice level: BotTiles and BotCrowd as well as BotBuddy, BotCard
  and BotStage. A tap on BotStage is moved into the stage's own pixels first (`stageCore.ts` `tapInStage`), because
  his hit area is its own view translated onto his body.

## Contracts with the other repos

- `tools/knobs/app-knobs.json` (and `keyboard-knobs.json`) are read by the backend's `tulmi/scripts/sync-knobs.mjs`.
  Regenerate with `node tools/knobs/extract.mjs` (and `extract-keyboard.mjs`) after adding knobs.
- `TAILZU-DESKTOP/botTiles.js` is generated from `src/botTiles/core.ts` (header carries both hashes).
- `src/sdui/types.ts` and `src/api.ts` mirror `TAILZU-BACKEND/shared/types/sdui.ts` and `api.ts` by hand;
  `src/botTiles/starter.ts` is generated from `TAILZU-BACKEND/shared/bots/looks.json`.
- The backend's render check (`tulmi/scripts/bots-render`) bundles this app's renderer through
  `@app/sdui/Renderer`, `@app/sdui/components` (ThemeContext, typeRole), `@app/sdui/state`, `@app/sdui/knobs` and
  `@app/onboard/stageBus`; keep those modules and exports.
- The backend writes the keyboards' bundled first-open config into `targets/keyboard/default-config.json` and
  `modules/tulmi-keyboard/android/res/raw/tailzu_default_config.json` (`scripts/export-keyboard-snapshots.ts`).
- `tools/ci/ios-version.mjs` reads the `version:` line of `app/app.config.ts`.

## Run, test, build, ship

```bash
cd app
npm install
npx tsc --noEmit        # type-check
npm test                # node --test over src/**/*.test.ts
npx expo start          # Metro; the native parts need a development build (npx expo run:ios / run:android)
```

- Builds and submissions: EAS (`app/eas.json`), started from GitHub Actions → **EAS Release**
  (`.github/workflows/eas-release.yml`): an OTA update, an iOS build to TestFlight, or an Android `.aab`.
- **Take an update back**: Actions → Undo the last update (`.github/workflows/undo-update.yml`); then revert the commit on `main`.
- A push to `main` that touches `app/` sends an **over-the-air update to every installed phone** — unless it also
  touched a native file (`app/targets`, `app/modules`, `app.config.ts`, `package.json`, …), in which case no update
  is sent and a store build is needed.
- Day-to-day shipping for every repo: `docs/SHIP.md`. Launch checklist: `docs/LAUNCH.md`. Store copy:
  `docs/store-listing.md`. Phone sign-in setup: `docs/SUPABASE-OTP.md`, `docs/TWILIO-SMS.md`.
