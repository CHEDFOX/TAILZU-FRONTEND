import SwiftUI

/// What your fitness bots counted. The watch reads no health itself: Apple Watch puts your steps and workouts in the iPhone's
/// Apple Health, and the iPhone app sends them to the bots you turned Health on for. This page shows what those bots keep:
/// counts over the kept days, nothing finer than a day. Each bot in its own colour, as X0 draws it.
struct MovesView: View {
  @State private var rows: [MovesRow]?
  @State private var problem: String?

  var body: some View {
    NavigationStack {
      ScrollView {
        VStack(alignment: .leading, spacing: 8) {
          if let problem { Text(problem).font(.system(size: 13, weight: .medium)).foregroundStyle(X0.meta) }
          if let rows {
            if rows.isEmpty {
              VStack(alignment: .leading, spacing: 8) {
                Image("BlipRest").resizable().interpolation(.high).aspectRatio(contentMode: .fit).frame(height: 56)
                  .accessibilityHidden(true)
                Text("No bot counts your moves yet. Turn on Health for one in X0 on your iPhone.")
                  .font(.system(size: 14)).foregroundStyle(X0.meta)
              }
            }
            ForEach(rows) { row in
              let tint = BotInk.tint(row.slug, hex: nil, palette: row.colour)
              Card {
                HStack(spacing: 8) {
                  BotFace(face: nil, faceUrl: nil, name: row.name, color: tint, size: 24)
                  Text(row.name.uppercased()).font(.system(size: 11, weight: .bold)).tracking(0.5).foregroundStyle(tint).lineLimit(1)
                }
                if let m = row.moves {
                  VStack(alignment: .leading, spacing: 0) {
                    Text(m.steps.formatted()).font(.system(size: 30, weight: .bold)).tracking(-0.8).foregroundStyle(X0.ink)
                    Text(m.stepDays > 0 ? "steps · about \((m.steps / m.stepDays).formatted()) a day" : "steps")
                      .font(.system(size: 12, weight: .medium)).foregroundStyle(X0.meta)
                  }
                  Rectangle().fill(X0.line).frame(height: 1)
                  Text(m.workouts == 1 ? "1 workout" : "\(m.workouts) workouts").font(.system(size: 14, weight: .semibold)).foregroundStyle(X0.ink)
                  if let day = m.lastDay {
                    Text("Last: \(day), \(m.lastMinutes) min").font(.system(size: 12, weight: .medium)).foregroundStyle(X0.meta)
                  }
                  if let sleep = m.sleepLast {
                    Text("Last night: \(Int(sleep) / 60) h \(Int(sleep) % 60) min").font(.system(size: 12, weight: .medium)).foregroundStyle(X0.meta)
                  }
                } else {
                  Text("Nothing counted yet").font(.system(size: 12, weight: .medium)).foregroundStyle(X0.meta)
                }
              }
            }
          } else if problem == nil {
            ProgressView().tint(X0.ink).frame(maxWidth: .infinity)
          }
        }
      }
      .navigationTitle("Moves")
    }
    .task { await load() }
  }

  private func load() async {
    do {
      rows = try await API.moves()
      problem = nil
    } catch {
      problem = (error as? WatchError)?.words ?? "Couldn't do that just now"
    }
  }
}
