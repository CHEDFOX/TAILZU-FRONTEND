import SwiftUI
import WatchKit

/// X0 on the wrist: three pages, scrolled with the crown.
///
///   Now    what needs you (answered with a tap), what the bots are doing, what finished
///   Ask    say it: X0 answers, or writes it in your own voice to send
///   Moves  what your fitness bots counted (from Apple Health, which the iPhone app sends)
///
/// Signed in by the iPhone app (PhoneLink.swift); until it has been, the watch says to open X0 on the iPhone.
@main
struct X0WatchApp: App {
  @StateObject private var link = PhoneLink.shared
  @StateObject private var now = NowModel()

  init() {
    PhoneLink.shared.start()
  }

  var body: some Scene {
    WindowGroup {
      Group {
        if link.linked {
          TabView {
            NowView()
            AskView()
            MovesView()
          }
          .tabViewStyle(.verticalPage)
        } else {
          NotLinkedView()
        }
      }
      .environmentObject(now)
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
      Text("X0").font(.title2.bold())
      Text("Open X0 on your iPhone, signed in, to set up your watch.")
        .font(.footnote)
        .multilineTextAlignment(.center)
        .foregroundStyle(.secondary)
    }
    .padding()
  }
}
