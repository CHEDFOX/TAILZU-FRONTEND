import SwiftUI
import WatchKit

/// X0 on the wrist, kept as simple as a watch should be: two pages, scrolled with the crown.
///
///   Talk   say what you need done, hands free: X0 answers aloud, or hands it to the bot whose work it is. Started with a
///          tap on Blip, Double Tap, or "Hey Siri, talk to X0" (Intents.swift)
///   Now    updates: what needs you (answered with a tap), what the bots are doing, what finished
///
/// And X0's notifications, which need nothing here: the iPhone app's own reach the watch with their buttons (Reply,
/// Done, Yes / No), and those buttons are answered by the iPhone app in the background.
///
/// Signed in by the iPhone app (PhoneLink.swift); until it has been, the watch says to open X0 on the iPhone.
@main
struct X0WatchApp: App {
  @StateObject private var link = PhoneLink.shared
  @StateObject private var now = NowModel()
  /// Which page shows: 0 Talk, 1 Now. Siri's "Talk to X0" turns it to Talk.
  @State private var page = 0

  init() {
    PhoneLink.shared.start()
  }

  var body: some Scene {
    WindowGroup {
      Group {
        if link.linked {
          TabView(selection: $page) {
            TalkView().tag(0)
            NowView().tag(1)
          }
          .tabViewStyle(.verticalPage)
          .onReceive(NotificationCenter.default.publisher(for: .x0Talk)) { _ in page = 0 }
        } else {
          NotLinkedView()
        }
      }
      .environmentObject(now)
      // X0 is ink on black: no system accent anywhere (titles, spinners, controls).
      .tint(X0.ink)
      .onAppear { NowModel.scheduleRefresh() }
    }
    // The complication stays near the truth while the app is closed: about every 30 minutes, as watchOS allows.
    .backgroundTask(.appRefresh(x0RefreshTask)) {
      await NowModel.refreshInBackground()
    }
  }
}

struct NotLinkedView: View {
  var body: some View {
    VStack(spacing: 8) {
      Image("BlipHead").resizable().interpolation(.high).aspectRatio(contentMode: .fit).frame(height: 54)
        .accessibilityHidden(true)
      Text("X0").x0Font(22, .bold).tracking(-0.4).foregroundStyle(X0.ink)
      Text("Open X0 on your iPhone, signed in, to set up your watch.")
        .x0Font(14)
        .multilineTextAlignment(.center)
        .foregroundStyle(X0.meta)
    }
    .padding()
  }
}
