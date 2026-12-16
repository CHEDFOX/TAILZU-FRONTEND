import SwiftUI

/// What your fitness bots counted. The watch reads no health itself: Apple Watch puts your steps and workouts in the iPhone's
/// Apple Health, and the iPhone app sends them to the bots you turned Health on for. This page shows what those bots keep:
/// counts over the kept days, nothing finer than a day.
struct MovesView: View {
  @State private var rows: [(name: String, moves: Moves?)]?
  @State private var problem: String?

  var body: some View {
    NavigationStack {
      ScrollView {
        VStack(alignment: .leading, spacing: 8) {
          if let problem { Text(problem).font(.footnote).foregroundStyle(.orange) }
          if let rows {
            if rows.isEmpty {
              Text("No bot counts your moves yet. Turn on Health for one in X0 on your iPhone.")
                .font(.footnote).foregroundStyle(.secondary)
            }
            ForEach(rows.indices, id: \.self) { i in
              Card {
                Text(rows[i].name).font(.footnote.bold()).foregroundStyle(.orange)
                if let m = rows[i].moves {
                  Text("\(m.steps.formatted()) steps").font(.title3.bold())
                  if m.stepDays > 0 {
                    Text("over \(m.stepDays) days · about \((m.steps / m.stepDays).formatted()) a day")
                      .font(.caption2).foregroundStyle(.secondary)
                  }
                  Text(m.workouts == 1 ? "1 workout" : "\(m.workouts) workouts").font(.footnote)
                  if let day = m.lastDay {
                    Text("Last: \(day), \(m.lastMinutes) min").font(.caption2).foregroundStyle(.secondary)
                  }
                  if let sleep = m.sleepLast {
                    Text("Last night: \(Int(sleep) / 60) h \(Int(sleep) % 60) min").font(.caption2).foregroundStyle(.secondary)
                  }
                } else {
                  Text("Nothing counted yet").font(.caption2).foregroundStyle(.secondary)
                }
              }
            }
          } else if problem == nil {
            ProgressView().frame(maxWidth: .infinity)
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
