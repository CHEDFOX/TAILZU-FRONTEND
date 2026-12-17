import SwiftUI

// BLIP, AS THE DESKTOP'S ASK DRAWS HIM, on the wrist. A port of TAILZU-DESKTOP src/shared/blip.js `createBlip` (the figure that
// peeks over Ask's card): one great eye under a heavy lid and a single brow, a head too big on a neck too long, two
// antennae (one curled with a ball, one bent), noodle arms with their mitts on the card's edge. The skull, the neck and the
// arms are dots (an 8×8 ordered dither of their greys, as the desktop does); the eye, the brow, the mouth and the antennae
// are solid. His poses are the catalog's card poses (TAILZU-BACKEND shared/bots/blip.json "card"), eased toward as the
// desktop eases them; how he listens (waves into his antenna, his pupil and its amber ring swelling with the voice, his
// mouth with its syllables, the antenna springing on each one) and how he talks are the desktop's too.

/// What he is doing, from Talk.
enum BlipAct: Equatable { case waiting, listening, thinking, answering, oops }

/// A card pose (blip.json "card"): rise over the edge, head tilt, brow, lid, a hop, the neck's stretch.
struct BlipPose {
  var rise: Double, tilt: Double, brows: Double, lid: Double, hop: Double, neck: Double

  static let peek = BlipPose(rise: 1, tilt: 0.04, brows: 0.1, lid: 0.18, hop: 0, neck: 0)
  static let listening = BlipPose(rise: 1.06, tilt: -0.1, brows: 0.55, lid: 0.02, hop: 0, neck: 0)
  static let thinking = BlipPose(rise: 1, tilt: 0.16, brows: 0.85, lid: 0.3, hop: 0, neck: 0)
  static let done = BlipPose(rise: 1.1, tilt: 0.08, brows: 0.5, lid: 0.3, hop: 1, neck: 0)
  static let crane = BlipPose(rise: 1, tilt: -0.12, brows: 0.9, lid: 0, hop: 0, neck: 1)
  static let oops = BlipPose(rise: 0.9, tilt: -0.14, brows: -0.8, lid: 0.34, hop: 0, neck: 0)

  mutating func ease(to g: BlipPose, _ r: Double) {
    rise += (g.rise - rise) * r; tilt += (g.tilt - tilt) * r; brows += (g.brows - brows) * r
    lid += (g.lid - lid) * r; hop += (g.hop - hop) * r; neck += (g.neck - neck) * r
  }
}

struct BlipView: View {
  let act: BlipAct
  /// When `act` began: his moves inside it are timed from here.
  let since: Date
  /// The voice, 0 to 1, while listening.
  var level: Double = 0
  /// How long he talks once the answer lands, when X0's voice is not playing.
  var talkSeconds: Double = 0
  /// X0's voice is playing the answer: his mouth follows `level`, the voice's own.
  var speaking = false
  @State private var motion = BlipMotion()
  /// Reduce Motion: he holds still (no bob, sway, hop, turn, spring, wandering eye, blinking or ripples), as the desktop's
  /// Blip does; his poses and his mouth still change, so what he is doing still reads.
  @Environment(\.accessibilityReduceMotion) private var still

  var body: some View {
    TimelineView(.animation(minimumInterval: 1.0 / 30)) { tl in
      Canvas { ctx, size in
        motion.draw(ctx, size: size, t: tl.date.timeIntervalSinceReferenceDate, k: tl.date.timeIntervalSince(since),
                    act: act, level: level, talkSeconds: talkSeconds, speaking: speaking, still: still)
      }
    }
    .accessibilityHidden(true)
  }
}

private let TAU = Double.pi * 2
/// The neck at its longest, as a fraction of his height: a little shorter than the desktop's .42, so the watch's small
/// window can hold him bigger and still keep his antenna in it when he cranes.
private let NECK = 0.34
private let BAYER: [Double] = [0, 32, 8, 40, 2, 34, 10, 42, 48, 16, 56, 24, 50, 18, 58, 26, 12, 44, 4, 36, 14, 46, 6, 38, 60, 28, 52, 20, 62, 30, 54, 22,
  3, 35, 11, 43, 1, 33, 9, 41, 51, 19, 59, 27, 49, 17, 57, 25, 15, 47, 7, 39, 13, 45, 5, 37, 63, 31, 55, 23, 61, 29, 53, 21]
private let pale = Color(rgb: 0xF3E2C6)
private let ink = Color(rgb: 0x0F0D0B)
private let amber = Color(rgb: 0xE8A23C)
private let lidTone = Color(rgb: 0x3A332D)

private func clamp(_ v: Double, _ a: Double = 0, _ b: Double = 1) -> Double { max(a, min(b, v)) }
private func io(_ k: Double) -> Double { k < 0.5 ? 2 * k * k : 1 - pow(-2 * k + 2, 2) / 2 }

/// His state between frames: the pose as eased so far, how much of each listening behaviour is on, the antenna's spring.
final class BlipMotion {
  private var cur = BlipPose.peek
  private var last = 0.0
  private var waveK = 0.0, eyeK = 0.0, mouthK = 0.0, springK = 0.0, talkK = 0.0
  private var springX = 0.0, springV = 0.0, springSign = 1.0
  private var lastLevel = 0.0, loud = false, lastOnset = -1e9, slowBlinkAt = -1e9
  /// Each syllable's ring of amber dots, flowing out from his antenna's ball (the desktop's `ripple`): when, and how loud.
  private var ripples: [(t0: Double, s: Double)] = []

  func draw(_ context: GraphicsContext, size: CGSize, t: Double, k: Double, act: BlipAct, level: Double, talkSeconds: Double,
            speaking: Bool = false, still: Bool = false) {
    // ---- what the moment asks of him
    var goal = BlipPose.peek
    var waves = 0.0, eye = 0.0, mouth = 0.0, spring = 0.0
    var live = false, talking = false, voice = level, turn = 0.0, antLen = 1.0
    switch act {
    case .waiting:
      // A peek. Every nine seconds he cranes his long neck up for a look round, his head turning as he looks.
      let q = t.truncatingRemainder(dividingBy: 9)
      if !still && q > 6 && q < 7.6 { goal = .crane; turn = 0.14 * sin((q - 6) * 4.2) }
    case .listening:
      goal = .listening; waves = still ? 0 : 1; eye = 1; mouth = 1; spring = still ? 0 : 1; live = true
    case .thinking:
      // think: the sway (tilt .16 + .07 sin 1.6t), the antenna a little longer, and his neck stretching up and back
      // as he looks for it.
      goal = .thinking
      goal.tilt = still ? 0.16 : 0.16 + 0.07 * sin(t * 1.6)
      goal.neck = still ? 0 : 0.85 * max(0, sin(k * 1.4))
      antLen = 1.1; live = true
    case .answering:
      // It landed: the hop, and his head turns a full circle on his neck (send: spin tau·io(k)); then he talks
      // (talk: the mouth at |sin 11t|, quieter now and then), for as long as the answer is.
      goal = k < 1.2 ? .done : .peek
      if still { goal.hop = 0 }
      if k < 0.9 && !still { turn = TAU * io(clamp(k / 0.9)) }
      if speaking {
        // X0's voice is playing: his mouth is that voice.
        talking = true
        voice = level
        goal.tilt = still ? -0.05 : -0.05 + 0.05 * sin(t * 1.7); goal.brows = 0.55; goal.lid = 0.12
        live = true
      } else if k > 0.9 && k < 0.9 + talkSeconds {
        talking = true
        voice = abs(sin(t * 11)) * (sin(t * 2.7) > -0.6 ? 1 : 0.2)
        goal.tilt = -0.05 + 0.05 * sin(t * 1.7); goal.brows = 0.55; goal.lid = 0.12
        live = true
      }
    case .oops:
      // oops, and a shake of the head (nope: tilt .22 sin 18t, dying away).
      goal = .oops
      turn = still ? 0 : 0.22 * sin(k * 18) * exp(-k * 2)
    }

    // ---- easing, as the desktop's step()
    let dt = min(0.1, max(0, t - last)); last = t
    cur.ease(to: goal, 1 - pow(0.0009, dt))
    let ease = 1 - pow(0.004, dt)
    waveK += (waves - waveK) * ease; eyeK += (eye - eyeK) * ease; mouthK += (mouth - mouthK) * ease; springK += (spring - springK) * ease
    // A syllable (the voice jumping up) springs the antenna; a pause (it falling away) is a slow blink.
    if act == .listening {
      if level > lastLevel + 0.12 && level > 0.25 && t - lastOnset > 0.1 {
        lastOnset = t; springSign = -springSign; springV += springSign * (1.6 + 2.6 * level)
        ripples.append((t, 0.55 + 0.45 * level))
        if ripples.count > 5 { ripples.removeFirst() }
      }
      if level > 0.3 { loud = true } else if loud && level < 0.12 { loud = false; slowBlinkAt = t; springV += -springSign * 1.2 }
    }
    lastLevel = level
    ripples.removeAll { t - $0.t0 > 0.9 }
    let tt = talking ? voice : 0
    talkK += (tt - talkK) * (1 - exp(-(tt > talkK ? 45 : 16) * dt))
    let n = max(1, Int(ceil(dt / 0.008)))
    for _ in 0..<n {
      let h = dt / Double(n)
      springV += (-170 * springX - 7.5 * springV) * h
      springX += springV * h
    }

    // ---- the figure, in his own box: W wide, the card's edge at EDGE·H, room above for the neck and the antennae
    let H = Double(size.height) / 0.82
    let W = 1.3 * H, EDGE = 0.5
    let ox = (Double(size.width) - W) / 2, oy = 0.32 * H
    let cell = max(1.4, H / 60)
    let edgeY = oy + EDGE * H

    var g = context
    g.clip(to: Path(CGRect(x: 0, y: 0, width: size.width, height: CGFloat(edgeY))))
    g.translateBy(x: CGFloat(ox), y: CGFloat(oy))

    let p = cur
    let cx = W / 2
    let bob = still ? 0 : sin(t * TAU * 0.9) * 0.008 * H - p.hop * abs(sin(t * TAU * 1.6)) * 0.05 * H
    let lift = (1 - clamp(p.rise, 0, 1.2)) * 0.52 * H
    let dy = lift + bob + (talking ? talkK * 0.018 * H : 0)
    let sway = still ? 0 : sin(t * TAU * 0.45) * 0.02
    let neckLen = clamp(p.neck) * NECK * H
    let hx = cx, hy = 0.3 * H + dy - neckLen, R = 0.16 * H
    let angle = p.tilt + sway + turn
    let pivot = (hx, hy + R)

    var dots = Path()
    func dot(_ x: Double, _ y: Double) {
      let r = cell * 0.42
      dots.addEllipse(in: CGRect(x: x - r, y: y - r, width: 2 * r, height: 2 * r))
    }
    func lit(_ tone: Double, _ i: Int, _ j: Int) -> Bool {
      tone * 64 > BAYER[((j % 8 + 8) % 8) * 8 + ((i % 8 + 8) % 8)] + 0.5
    }
    /// A thick quad curve as dots: every grid cell it covers, lit by its tone.
    var seen = Set<Int>()
    func strokeDots(_ a: (Double, Double), _ c: (Double, Double), _ b: (Double, Double), width: Double, tone: Double) {
      let len = hypot(c.0 - a.0, c.1 - a.1) + hypot(b.0 - c.0, b.1 - c.1)
      let steps = max(2, Int(len / (cell * 0.5)))
      for s in 0...steps {
        let u = Double(s) / Double(steps), m = 1 - u
        let x = m * m * a.0 + 2 * m * u * c.0 + u * u * b.0
        let y = m * m * a.1 + 2 * m * u * c.1 + u * u * b.1
        var off = -width / 2
        while off <= width / 2 {
          for (ddx, ddy) in [(off, 0.0), (0.0, off)] {
            let i = Int((x + ddx) / cell), j = Int((y + ddy) / cell)
            let key = i &* 73_856_093 ^ j &* 19_349_663
            if seen.insert(key).inserted, lit(tone, i, j) { dot(Double(i) * cell, Double(j) * cell) }
          }
          off += cell
        }
      }
    }
    func discDots(_ x0: Double, _ y0: Double, _ r: Double, tone: Double) {
      var j = Int((y0 - r) / cell)
      while Double(j) * cell <= y0 + r {
        var i = Int((x0 - r) / cell)
        while Double(i) * cell <= x0 + r {
          let x = Double(i) * cell, y = Double(j) * cell
          if hypot(x - x0, y - y0) <= r, seen.insert(i &* 73_856_093 ^ j &* 19_349_663).inserted, lit(tone, i, j) { dot(x, y) }
          i += 1
        }
        j += 1
      }
    }

    // NOODLE ARMS, from shoulders behind the card to mitts resting on its edge.
    let shoulderY = 0.56 * H + dy * 0.3
    for s in [-1.0, 1.0] {
      let sx = cx + s * 0.11 * H
      let mx = cx + s * 0.2 * H
      let my = EDGE * H - 0.035 * H + dy * 0.15 + clamp((0.5 - p.rise) / 0.3) * 0.14 * H
      let c1 = ((sx + mx) / 2 + s * 0.07 * H, (shoulderY + my) / 2 + 0.02 * H)
      strokeDots((sx, shoulderY), c1, (mx, my), width: 0.075 * H, tone: 0.55)
      discDots(mx, my, 0.05 * H, tone: 0.86)
      for f in -1...1 { discDots(mx + Double(f) * 0.028 * H, my + 0.03 * H, 0.017 * H, tone: 0.9) }
    }
    // The neck, a little curved, too long.
    strokeDots((cx, 0.53 * H + dy), (cx + 0.035 * H + neckLen * 0.3, 0.49 * H + dy - neckLen * 0.5), (cx, 0.44 * H + dy - neckLen),
               width: 0.034 * H, tone: 0.72)
    g.fill(dots, with: .color(pale))

    // THE HEAD, tilted (and turned) from the base of the neck: the skull's dots, lit from the top left.
    var head = g
    head.translateBy(x: CGFloat(pivot.0), y: CGFloat(pivot.1))
    head.rotate(by: .radians(angle))
    head.translateBy(x: CGFloat(-pivot.0), y: CGFloat(-pivot.1))
    let ex = hx - 0.005 * H, ey = hy - 0.012 * H, er = 0.09 * H
    var skull = Path()
    let rx = R * 1.1, ry = R * 0.94
    var j = Int((hy - ry) / cell)
    while Double(j) * cell <= hy + ry {
      var i = Int((hx - rx) / cell)
      while Double(i) * cell <= hx + rx {
        let x = Double(i) * cell, y = Double(j) * cell
        let e = pow((x - hx) / rx, 2) + pow((y - hy) / ry, 2)
        if e <= 1 && hypot(x - ex, y - ey) > er + 0.012 * H {
          let d = hypot(x - (hx - 0.06 * H), y - (hy - 0.06 * H)) / (R * 1.3)
          let tone = d <= 0.55 ? 0.82 - (0.82 - 0.6) * d / 0.55 : 0.6 - (0.6 - 0.36) * clamp((d - 0.55) / 0.45)
          if lit(tone, i, j) {
            let r = cell * 0.42
            skull.addEllipse(in: CGRect(x: x - r, y: y - r, width: 2 * r, height: 2 * r))
          }
        }
        i += 1
      }
      j += 1
    }
    head.fill(skull, with: .color(pale))

    // ---- the face, solid
    // The antennae: the curled one with its ball (amber while live), the bent one at a knee. The spring swings the ball.
    let spr = springK * max(-1.4, min(1.4, springX))
    let wob = still ? 0 : sin(t * TAU * (live ? 2.6 : 1.6)) * 0.025 * H
    let kx = hx - 0.068 * H + wob + spr * 0.12 * H, ky = hy - R * (0.82 + 0.8 * antLen) + abs(spr) * 0.025 * H
    var stalks = Path()
    stalks.move(to: CGPoint(x: hx - 0.045 * H, y: hy - R * 0.82))
    stalks.addQuadCurve(to: CGPoint(x: kx, y: ky), control: CGPoint(x: hx - 0.115 * H + spr * 0.055 * H, y: hy - R * (0.82 + 0.52 * antLen)))
    stalks.move(to: CGPoint(x: hx + 0.05 * H, y: hy - R * 0.82))
    stalks.addLine(to: CGPoint(x: hx + 0.092 * H - spr * 0.012 * H, y: hy - R * 1.24))
    stalks.addLine(to: CGPoint(x: hx + 0.142 * H - spr * 0.03 * H, y: hy - R * 1.17 + abs(spr) * 0.01 * H))
    head.stroke(stalks, with: .color(pale), style: StrokeStyle(lineWidth: max(1.2, 0.016 * H), lineCap: .round, lineJoin: .round))
    // The ball: amber while live, a little fuller as the voice rises.
    let br = 0.03 * H * (1 + 0.25 * waveK * clamp(level))
    head.fill(Path(ellipseIn: CGRect(x: kx - br, y: ky - br, width: 2 * br, height: 2 * br)), with: .color(live ? amber : pale))
    // HEARING YOU: each syllable a ring of small amber dots, flowing out from the ball and fading as it goes; nothing
    // between words. Dots, like the rest of him.
    if waveK > 0.01 {
      for rp in ripples {
        let a = clamp((t - rp.t0) / 0.9)
        let ring = br * 1.8 + a * 0.3 * H
        let alpha = waveK * rp.s * pow(1 - a, 1.5)
        let count = 12
        let dr = max(0.6, cell * 0.38)
        var ringDots = Path()
        for d in 0..<count {
          let th = Double(d) / Double(count) * TAU + a * 0.6
          let x = kx + cos(th) * ring, y = ky + sin(th) * ring
          ringDots.addEllipse(in: CGRect(x: x - dr, y: y - dr, width: 2 * dr, height: 2 * dr))
        }
        head.fill(ringDots, with: .color(amber.opacity(alpha)))
      }
    }

    // THE EYE: an ink rim, the pale white, the pupil (swelling with the voice while he listens, an amber ring round it), its
    // glint, and the heavy lid coming down from the top.
    var lx = still ? 0 : 0.018 * H * sin(t * 0.9) + 0.006 * H * sin(t * 2.3)
    var ly = still ? 0 : 0.008 * H * cos(t * 1.3)
    if eyeK > 0.01 { lx += (0 - lx) * eyeK * 0.85; ly += (0.012 * H - ly) * eyeK * 0.85 }
    if act == .thinking { lx = 0.025 * H; ly = -0.028 * H }
    let blink = !still && (t * 1000 + 300).truncatingRemainder(dividingBy: 3700) < 120
    let sb = t - slowBlinkAt, slow = sb >= 0 && sb < 0.5 ? sin(Double.pi * sb / 0.5) : 0
    let lid = blink ? 1 : clamp(p.lid - eyeK * 0.3 * level + eyeK * slow)
    let rim = er + 0.016 * H
    head.fill(Path(ellipseIn: CGRect(x: ex - rim, y: ey - rim, width: 2 * rim, height: 2 * rim)), with: .color(ink))
    head.fill(Path(ellipseIn: CGRect(x: ex - er, y: ey - er, width: 2 * er, height: 2 * er)), with: .color(pale))
    let pr = 0.042 * H * (1 + 0.5 * eyeK * clamp(level))
    let px = ex + lx * 1.15, py = ey + ly * 1.15
    if eyeK > 0.01 {
      let ring = pr * 1.5 + 0.006 * H * clamp(level)
      head.stroke(Path(ellipseIn: CGRect(x: px - ring, y: py - ring, width: 2 * ring, height: 2 * ring)),
                  with: .color(amber.opacity(eyeK * (0.35 + 0.65 * clamp(level)))), lineWidth: max(1.2, 0.014 * H))
    }
    head.fill(Path(ellipseIn: CGRect(x: px - pr, y: py - pr, width: 2 * pr, height: 2 * pr)), with: .color(ink))
    let gr = pr * 0.3
    head.fill(Path(ellipseIn: CGRect(x: px - pr * 0.38 - gr, y: py - pr * 0.42 - gr, width: 2 * gr, height: 2 * gr)), with: .color(pale))
    if lid > 0.01 {
      var lidded = head
      lidded.clip(to: Path(ellipseIn: CGRect(x: ex - er, y: ey - er, width: 2 * er, height: 2 * er)))
      let ly0 = ey - er + 2 * er * lid
      lidded.fill(Path(CGRect(x: ex - er - 1, y: ey - er - 1, width: 2 * er + 2, height: ly0 - (ey - er) + 1)), with: .color(lidTone))
      var edge = Path(); edge.move(to: CGPoint(x: ex - er, y: ly0)); edge.addLine(to: CGPoint(x: ex + er, y: ly0))
      lidded.stroke(edge, with: .color(ink), lineWidth: max(1, 0.014 * H))
    }
    // The one brow: up when he is curious, down at the middle when he is sorry.
    let by = ey - er - 0.03 * H - p.brows * 0.022 * H
    var brow = Path()
    if p.brows < -0.2 {
      brow.move(to: CGPoint(x: ex - er * 0.95, y: by - 0.012 * H))
      brow.addQuadCurve(to: CGPoint(x: ex + er * 0.95, y: by - 0.012 * H), control: CGPoint(x: ex, y: by + 0.02 * H))
    } else {
      brow.move(to: CGPoint(x: ex - er * 0.95, y: by + 0.01 * H))
      brow.addQuadCurve(to: CGPoint(x: ex + er * 0.95, y: by + 0.01 * H), control: CGPoint(x: ex, y: by - 0.028 * H))
    }
    head.stroke(brow, with: .color(ink), style: StrokeStyle(lineWidth: max(1.4, 0.022 * H), lineCap: .round))
    // The mouth, small and off to one side: a grin when it is done, open with the voice while he listens, opening and
    // shutting as he talks, else his small smile.
    let mx = hx + 0.045 * H, my = hy + 0.108 * H
    if act == .answering && !talking && !speaking {
      var grin = Path()
      grin.addArc(center: CGPoint(x: mx, y: my - 0.004 * H), radius: 0.03 * H, startAngle: .zero, endAngle: .radians(Double.pi), clockwise: false)
      head.fill(grin, with: .color(ink))
    } else if mouthK > 0.5 && level > 0.1 {
      let h2 = 0.042 * H * (0.3 + 0.9 * clamp(level * 1.3))
      head.fill(Path(ellipseIn: CGRect(x: mx - 0.01 * H - 0.034 * H, y: my - 0.004 * H - h2, width: 0.068 * H, height: 2 * h2)), with: .color(ink))
    } else if talking && talkK > 0.15 {
      let h2 = 0.021 * H * (0.35 + 0.65 * talkK)
      head.fill(Path(ellipseIn: CGRect(x: mx - 0.017 * H, y: my - h2, width: 0.034 * H, height: 2 * h2)), with: .color(ink))
    } else {
      var smile = Path()
      smile.addArc(center: CGPoint(x: mx, y: my - 0.02 * H), radius: 0.03 * H, startAngle: .radians(Double.pi * 0.22), endAngle: .radians(Double.pi * 0.72), clockwise: false)
      head.stroke(smile, with: .color(ink), style: StrokeStyle(lineWidth: max(1.2, 0.016 * H), lineCap: .round))
    }

    // The card's edge he peeks over.
    var line = Path()
    line.move(to: CGPoint(x: 6, y: edgeY)); line.addLine(to: CGPoint(x: Double(size.width) - 6, y: edgeY))
    context.stroke(line, with: .color(X0.line), lineWidth: 1)
  }
}
