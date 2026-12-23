import SwiftUI
import WidgetKit

/// X0 on the watch face: how many questions wait for you, or how many bots are working, and the lock-safe line under it.
/// A tap opens the watch app on Now.
///
/// What it shows is what the watch app last wrote (watch/Face.swift, the same shape as FaceInfo there). Older than two hours,
/// it shows only the X0 mark rather than a count that may be wrong.

private struct FaceInfo: Codable {
  var needs: Int
  var working: Int
  var title: String
  var line: String
  var at: Double
}

private struct Entry: TimelineEntry {
  var date: Date
  var face: FaceInfo?
}

private struct Provider: TimelineProvider {
  static let staleAfter: TimeInterval = 2 * 60 * 60

  func placeholder(in context: Context) -> Entry {
    Entry(date: Date(), face: FaceInfo(needs: 1, working: 1, title: "Code bot needs you", line: "Open X0 to answer", at: Date().timeIntervalSince1970))
  }

  func getSnapshot(in context: Context, completion: @escaping (Entry) -> Void) {
    completion(context.isPreview ? placeholder(in: context) : Entry(date: Date(), face: read()))
  }

  func getTimeline(in context: Context, completion: @escaping (Timeline<Entry>) -> Void) {
    let face = read()
    var entries = [Entry(date: Date(), face: face)]
    // The moment it goes stale, the face drops to the plain mark on its own.
    if let face {
      let stale = Date(timeIntervalSince1970: face.at + Self.staleAfter)
      if stale > Date() { entries.append(Entry(date: stale, face: nil)) }
    }
    completion(Timeline(entries: entries, policy: .never))
  }

  private func read() -> FaceInfo? {
    guard let data = UserDefaults(suiteName: "group.com.tulmi.app")?.data(forKey: "x0.watch.face"),
          let face = try? JSONDecoder().decode(FaceInfo.self, from: data),
          Date().timeIntervalSince1970 - face.at < Self.staleAfter else { return nil }
    return face
  }
}

private struct ComplicationView: View {
  @Environment(\.widgetFamily) private var family
  let entry: Entry

  private var count: Int { entry.face.map { $0.needs > 0 ? $0.needs : $0.working } ?? 0 }
  private var needs: Bool { (entry.face?.needs ?? 0) > 0 }

  var body: some View {
    switch family {
    case .accessoryInline:
      Text(entry.face?.title ?? "X0")
    case .accessoryRectangular:
      VStack(alignment: .leading, spacing: 1) {
        Text(entry.face?.title ?? "X0").font(.system(size: 15, weight: .bold)).tracking(-0.3).widgetAccentable().lineLimit(1)
        Text(entry.face?.line ?? "Ready").font(.system(size: 13)).foregroundStyle(.secondary).lineLimit(2)
      }
      .frame(maxWidth: .infinity, alignment: .leading)
    case .accessoryCorner:
      Text("X0").font(.system(size: 18, weight: .bold)).tracking(-0.4)
        .widgetLabel { Text(count > 0 ? "\(count)" : "Ready") }
    default:
      ZStack {
        AccessoryWidgetBackground()
        if count > 0 {
          // X0's marks beside the count: needs you is a filled dot, working is a dot with its halo.
          HStack(spacing: 3) {
            ZStack {
              if !needs { Circle().opacity(0.3).frame(width: 9, height: 9) }
              Circle().frame(width: 5, height: 5)
            }
            .frame(width: 9, height: 9)
            Text("\(count)").font(.system(size: 20, weight: .bold)).tracking(-0.4).widgetAccentable()
          }
        } else {
          Text("X0").font(.system(size: 18, weight: .bold)).tracking(-0.4)
        }
      }
    }
  }
}

@main
struct X0Complication: Widget {
  var body: some WidgetConfiguration {
    StaticConfiguration(kind: "com.tulmi.app.watch.x0", provider: Provider()) { entry in
      ComplicationView(entry: entry)
        .containerBackground(.clear, for: .widget)
    }
    .configurationDisplayName("X0")
    .description("What needs you, and what your bots are doing.")
    .supportedFamilies([.accessoryCircular, .accessoryRectangular, .accessoryInline, .accessoryCorner])
  }
}
