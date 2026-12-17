import SwiftUI

// X0'S LOOK ON THE WRIST: the same palette, marks and pills as the iPhone's X0 widget and Bots at work Live Activity
// (TAILZU-FRONTEND app/targets/widgets: TailzuWidgets.swift X0Palette / BotInk / X0Pill, X0Parts.swift). The watch is
// always dark, so it takes the widget's black ground (the Dynamic Island's palette). Ink first: a bot's colour shows only
// where it means that bot (its face, its working dot, its stage bar), and the one filled pill is the answer the bot suggests.

enum X0 {
  static let ground = Color(rgb: 0x000000)
  static let ink = Color(rgb: 0xFFFFFF)
  /// Secondary words: who, when, a label.
  static let meta = Color(rgb: 0xB8B8B8)
  /// A stage still to come, idle things.
  static let dim = Color(rgb: 0xA2A2A2)
  /// Hairlines, an empty track.
  static let line = Color(rgb: 0x4B4B4B)
  /// A card's ground, the Ask bar's.
  static let surface = Color(rgb: 0x171717)
  /// A secondary pill's border.
  static let outline = Color(rgb: 0x5A5A5A)
  static let hollow = Color(rgb: 0x696969)
}

extension Color {
  init(rgb: UInt32) {
    self.init(.sRGB, red: Double((rgb >> 16) & 0xFF) / 255, green: Double((rgb >> 8) & 0xFF) / 255, blue: Double(rgb & 0xFF) / 255, opacity: 1)
  }
}

/// A bot's colour as the widget draws it on a dark ground (BotInk.tint): the server's colour, else the built-in bot's own, lifted
/// 28% towards white and stepped lighter until it holds 4.5:1 on the card grey, because words are set in it.
enum BotInk {
  private static let inks: [String: UInt32] = [
    "keybot": 0xA9573A, "code": 0x4F7A3A, "plan": 0x8F6A1F, "travel": 0x3E6E8E,
    "moss": 0x4F7A3A, "clay": 0xA9573A, "ochre": 0x8F6A1F, "sea": 0x3E6E8E,
    "pine": 0x2F5D50, "plum": 0x6E4A6B, "sand": 0x7A6440, "stone": 0x5F6B6E,
  ]

  /// `palette`: a person's bot's colour by name (moss, clay, …), when there is no hex.
  static func tint(_ key: String, hex: String?, palette: String? = nil) -> Color {
    guard let v = hex.flatMap(rgbOf) ?? inks[key.lowercased()] ?? palette.flatMap({ inks[$0.lowercased()] }) else { return X0.ink }
    func c(_ shift: UInt32) -> Double {
      let x = Double((v >> shift) & 0xFF) / 255
      return x + (1 - x) * 0.28
    }
    var mix = (c(16), c(8), c(0))
    let g = Double(0x17) / 255
    var steps = 0
    while contrast(mix, (g, g, g)) < 4.5 && steps < 20 {
      mix = (mix.0 + (1 - mix.0) * 0.08, mix.1 + (1 - mix.1) * 0.08, mix.2 + (1 - mix.2) * 0.08)
      steps += 1
    }
    return Color(.sRGB, red: mix.0, green: mix.1, blue: mix.2, opacity: 1)
  }

  private static func rgbOf(_ hex: String) -> UInt32? {
    var s = hex.trimmingCharacters(in: .whitespaces)
    if s.hasPrefix("#") { s.removeFirst() }
    guard s.count == 6 else { return nil }
    return UInt32(s, radix: 16)
  }

  private static func contrast(_ a: (Double, Double, Double), _ b: (Double, Double, Double)) -> Double {
    func lum(_ c: (Double, Double, Double)) -> Double {
      func ch(_ x: Double) -> Double { x <= 0.03928 ? x / 12.92 : pow((x + 0.055) / 1.055, 2.4) }
      return 0.2126 * ch(c.0) + 0.7152 * ch(c.1) + 0.0722 * ch(c.2)
    }
    let (x, y) = (lum(a), lum(b))
    return (max(x, y) + 0.05) / (min(x, y) + 0.05)
  }
}

/// A bot's face: the head the app ships for a built-in bot (Assets: Face-code, Face-plan, …), else the server's picture, else a
/// disc in the bot's colour with its initial.
struct BotFace: View {
  let face: String?
  let faceUrl: String?
  let name: String
  let color: Color
  var size: CGFloat = 26

  var body: some View {
    Group {
      if let face, !face.isEmpty, UIImage(named: "Face-\(face)") != nil {
        Image("Face-\(face)").resizable().interpolation(.medium).aspectRatio(contentMode: .fit)
      } else if let faceUrl, let url = URL(string: faceUrl), url.scheme == "https" {
        AsyncImage(url: url) { img in
          img.resizable().aspectRatio(contentMode: .fit)
        } placeholder: {
          disc
        }
      } else {
        disc
      }
    }
    .frame(width: size, height: size)
    .accessibilityHidden(true)
  }

  private var disc: some View {
    Circle().fill(color).overlay {
      Text(String(name.prefix(1)).uppercased())
        .font(.system(size: size * 0.46, weight: .bold))
        .foregroundStyle(X0.ground)
    }
  }
}

/// "● NEEDS YOU · CODE BOT".
struct NeedsLabel: View {
  let needsYou: String
  let botName: String
  var body: some View {
    HStack(spacing: 5) {
      Circle().fill(X0.ink).frame(width: 6, height: 6)
      Text(botName.isEmpty ? needsYou.uppercased() : needsYou.uppercased() + " · " + botName.uppercased())
        .x0Font(11, .bold)
        .tracking(0.5)
        .foregroundStyle(X0.ink)
        .lineLimit(1)
        .minimumScaleFactor(0.8)
    }
  }
}

/// Working: the bot's colour, with its halo.
struct WorkingDot: View {
  let color: Color
  var size: CGFloat = 6
  var body: some View {
    Circle().fill(color).frame(width: size, height: size)
      .background { Circle().fill(color.opacity(0.2)).frame(width: size * 1.9, height: size * 1.9) }
  }
}

/// Finished: a filled circle with a check.
struct CheckCircle: View {
  var fill: Color = X0.ink
  var size: CGFloat = 20
  var body: some View {
    Image(systemName: "checkmark")
      .font(.system(size: size * 0.45, weight: .bold))
      .foregroundStyle(X0.ground)
      .frame(width: size, height: size)
      .background { Circle().fill(fill) }
  }
}

/// The goal gradient: one segment per stage in the bot's colour, the done ones filled, the current one striped, the rest the track.
struct StageBar: View {
  let stage: Int
  let of: Int
  let color: Color
  private var count: Int { max(1, min(8, of)) }

  var body: some View {
    HStack(spacing: 3) {
      ForEach(1...count, id: \.self) { n in
        if n < stage {
          Capsule().fill(color).frame(height: 5)
        } else if n == stage {
          Capsule().fill(color.opacity(0.6)).overlay { Stripes().fill(color) }.clipShape(Capsule()).frame(height: 5)
        } else {
          Capsule().fill(X0.line).frame(height: 5)
        }
      }
    }
    .accessibilityElement(children: .ignore)
    .accessibilityLabel("Step \(stage) of \(of)")
  }
}

/// Diagonal stripes for the stage being worked on.
struct Stripes: Shape {
  func path(in rect: CGRect) -> Path {
    var p = Path()
    let step: CGFloat = 4
    var x = -rect.height
    while x < rect.width {
      p.move(to: CGPoint(x: x, y: rect.height))
      p.addLine(to: CGPoint(x: x + rect.height, y: 0))
      p.addLine(to: CGPoint(x: x + rect.height + step / 2, y: 0))
      p.addLine(to: CGPoint(x: x + step / 2, y: rect.height))
      p.closeSubpath()
      x += step
    }
    return p
  }
}

/// The widget's pill as a button: the suggested answer filled in ink, the others outlined.
struct X0PillStyle: ButtonStyle {
  var primary = false
  func makeBody(configuration: Configuration) -> some View {
    configuration.label
      .x0Font(15, .semibold)
      .tracking(-0.1)
      .foregroundStyle(primary ? X0.ground : X0.ink)
      .lineLimit(1)
      .minimumScaleFactor(0.8)
      .padding(.horizontal, 12)
      .frame(maxWidth: .infinity)
      .frame(height: 40)
      .background {
        if primary { Capsule().fill(X0.ink) } else { Capsule().strokeBorder(X0.outline, lineWidth: 1) }
      }
      .contentShape(Capsule())
      .opacity(configuration.isPressed ? 0.6 : 1)
  }
}

/// A card on the black ground.
struct Card<Content: View>: View {
  @ViewBuilder var content: Content
  var body: some View {
    VStack(alignment: .leading, spacing: 6) { content }
      .frame(maxWidth: .infinity, alignment: .leading)
      .padding(10)
      .background(RoundedRectangle(cornerRadius: 14).fill(X0.surface))
  }
}

/// X0's type at the size the widget sets it, grown or shrunk with the person's text size (Settings › Display & Brightness
/// › Text Size, and Accessibility's larger sizes), as SwiftUI's own text styles are.
private struct X0Font: ViewModifier {
  @ScaledMetric private var size: CGFloat
  private let weight: Font.Weight

  init(size: CGFloat, weight: Font.Weight) {
    _size = ScaledMetric(wrappedValue: size, relativeTo: .body)
    self.weight = weight
  }

  func body(content: Content) -> some View {
    content.font(.system(size: size, weight: weight))
  }
}

extension View {
  func x0Font(_ size: CGFloat, _ weight: Font.Weight = .regular) -> some View {
    modifier(X0Font(size: size, weight: weight))
  }
}
