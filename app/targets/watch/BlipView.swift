import CoreGraphics
import SwiftUI

// BLIP, AS THE DESKTOP'S ASK HAS HIM NOW: the whole of him, standing on the floor (TAILZU-DESKTOP src/agent/guide/body.js and
// src/shared/blip.js walkerFigure / walkerDots / createPerformer). He is drawn in greys into a buffer one cell per dot, an
// 8×8 ordered dither decides which cells are lit, and each lit cell is a round pale dot; his antenna's ball glows amber.
//
// While a conversation is on he is never just standing there. Each part of it has its moves (body.js BODY_MOVES), a few
// seconds of each, then another; he grows on a spring (biggest while he listens), and now and then, in any part of it, his
// neck goes up far too long for a look round (the periscope). The moves are the catalog's (TAILZU-BACKEND
// shared/bots/blip.json v4), the ones this flow uses, written out here with the catalog's own numbers.

/// What he is doing, from Talk.
enum BlipAct: Equatable { case waiting, listening, thinking, answering, oops }

struct BlipView: View {
  let act: BlipAct
  /// When `act` began.
  let since: Date
  /// The voice, 0 to 1: theirs while he listens, X0's while he speaks.
  var level: Double = 0
  /// X0's voice is playing the answer.
  var speaking = false
  @State private var rig = BlipRig()
  /// Reduce Motion: every move is a still of itself, no hops, no flips, no walking, no quirks (as the desktop's).
  @Environment(\.accessibilityReduceMotion) private var still

  var body: some View {
    TimelineView(.animation(minimumInterval: 1.0 / 30)) { tl in
      Canvas { ctx, size in
        rig.frame(ctx, size: size, now: tl.date.timeIntervalSinceReferenceDate, act: act, since: since.timeIntervalSinceReferenceDate,
                  level: level, speaking: speaking, still: still)
      }
    }
    .accessibilityHidden(true)
  }
}

// MARK: - A pose (blip.js gesturePose: the catalog's fields, lengths in parts of his height)

struct BPose {
  var ra = (0.28, 0.2), la = (0.22, 0.16), look = (0.6, -0.1)
  var legs = [(th: 0.0, lift: 0.0), (th: 0.0, lift: 0.0)]
  var tilt = -0.03, brows = 0.45, headLift = 0.0, antSpin = 0.0, antLen = 1.0, lid = 0.18
  var sqx = 1.0, sqy = 1.0, spin = 0.0, hop = 0.0, bob = 0.0, glow = 0.0, mouthOpen = 0.0, antWob = 0.0
  var thumb = 0.0, sit = 0.0
  var mouth = "smile", eye = "", noBlink = false

  /// blip.js blendPose: the numbers eased, the rest from whichever is nearer.
  static func blend(_ a: BPose, _ b: BPose, _ k: Double) -> BPose {
    if k >= 1 { return b }
    var o = k < 0.5 ? a : b
    func l(_ x: Double, _ y: Double) -> Double { x + (y - x) * k }
    o.ra = (l(a.ra.0, b.ra.0), l(a.ra.1, b.ra.1)); o.la = (l(a.la.0, b.la.0), l(a.la.1, b.la.1)); o.look = (l(a.look.0, b.look.0), l(a.look.1, b.look.1))
    o.legs = [0, 1].map { (th: l(a.legs[$0].th, b.legs[$0].th), lift: l(a.legs[$0].lift, b.legs[$0].lift)) }
    o.tilt = l(a.tilt, b.tilt); o.brows = l(a.brows, b.brows); o.headLift = l(a.headLift, b.headLift); o.antSpin = l(a.antSpin, b.antSpin)
    o.antLen = l(a.antLen, b.antLen); o.lid = l(a.lid, b.lid); o.sqx = l(a.sqx, b.sqx); o.sqy = l(a.sqy, b.sqy); o.spin = l(a.spin, b.spin)
    o.hop = l(a.hop, b.hop); o.bob = l(a.bob, b.bob); o.glow = l(a.glow, b.glow); o.mouthOpen = l(a.mouthOpen, b.mouthOpen)
    o.antWob = l(a.antWob, b.antWob); o.thumb = l(a.thumb, b.thumb); o.sit = l(a.sit, b.sit)
    return o
  }
}

private func cl(_ x: Double) -> Double { max(0, min(1, x)) }
private func io(_ k: Double) -> Double { k < 0.5 ? 2 * k * k : 1 - pow(-2 * k + 2, 2) / 2 }
private func lerp(_ a: Double, _ b: Double, _ k: Double) -> Double { a + (b - a) * k }

// MARK: - The moves (blip.json v4, as written there: t seconds into the move, v the voice)

enum BlipMoves {
  /// The ones that end, and how long they take; the rest loop.
  static let length: [String: Double] = ["done": 1.4, "oops": 1.1, "periscope": 3.2, "jelly": 1.6, "stretch": 2.2, "dance": 2.4]

  static func pose(_ name: String, _ t: Double, _ v: Double) -> BPose {
    var p = BPose()
    switch name {
    case "look":
      let sw = sin(t * 2.2)
      p.headLift = 0.2; p.tilt = 0.14 + 0.05 * sw; p.spin = 0.1; p.eye = "wide"; p.lid = 0; p.brows = 1
      p.look = (0.3 + 0.6 * sw, 0.5); p.antLen = 1.3; p.antSpin = 0.5; p.ra = (0.2, -0.3); p.la = (0.2, -0.3); p.glow = 0.6
    case "listen":
      p.headLift = 0.1 + 0.02 * v; p.tilt = -0.18 + 0.05 * sin(t * 3) - 0.04 * max(0, v - 0.5)
      p.ra = (2.45, 1.15); p.la = (0.25, 0.18); p.brows = 0.85; p.eye = "wide"; p.lid = 0; p.look = (-0.5, -0.2)
      p.glow = 0.35 + 0.65 * v; p.antWob = 0.025 * v * sin(t * 40); p.mouth = "o"; p.mouthOpen = 0.2 + 0.3 * v
    case "listenLean":
      p.headLift = 0.14 + 0.03 * v; p.tilt = -0.24 + 0.04 * sin(t * 2.5); p.ra = (2.45, 1.15); p.la = (0.5, -0.2)
      p.brows = 0.9; p.eye = "wide"; p.lid = 0; p.look = (-0.7, -0.1); p.glow = 0.4 + 0.6 * v; p.antWob = 0.03 * v * sin(t * 40)
      p.mouth = "smile"; p.sqy = 1 + 0.02 * v; p.legs = [(th: 0.12, lift: 0), (th: -0.05, lift: 0.02)]
    case "monk":
      let k = io(cl(t / 0.6)), f = cl((t - 0.6) / 0.8)
      p.sit = k; p.ra = (lerp(0.28, 0.75, k), lerp(0.2, -1.18, k)); p.la = (lerp(0.22, 0.75, k), lerp(0.16, -1.18, k))
      p.lid = lerp(0.18, 1, k); p.noBlink = true; p.brows = 0.2; p.mouth = "smile"
      p.hop = f * (0.06 + 0.025 * sin(t * 1.5)); p.glow = f * (0.35 + 0.3 * sin(t * 1.5)); p.antSpin = 0.12 * sin(t * 0.9); p.tilt = 0.03 * sin(t * 0.7)
    case "ponder":
      p.ra = (1.9, 2.75); p.la = (1.2, -1.9); p.tilt = 0.2 + 0.05 * sin(t); p.look = (0.3 * sin(t * 0.8), -1); p.lid = 0.25
      p.brows = 0.95; p.antSpin = t * 1.6; p.antLen = 1.15; p.glow = 0.3 + 0.3 * abs(sin(t * 2))
    case "pace":
      let a = sin(t * 6)
      p.legs = [(th: sin(t * 6) * 0.4, lift: max(0, cos(t * 6)) * 0.04), (th: -sin(t * 6) * 0.4, lift: max(0, -cos(t * 6)) * 0.04)]
      p.ra = (1.9, 2.75); p.la = (0.3, 0.2); p.look = (0.7, -0.7); p.brows = 0.9; p.lid = 0.3; p.tilt = 0.12 + 0.04 * sin(t * 1.3)
      p.antSpin = t * 1.8; p.antLen = 1.1; p.glow = 0.3 + 0.25 * sin(t * 3); p.bob = 0.008 * abs(a)
    case "walkTalk":
      let a = sin(t * 9)
      p.legs = [(th: sin(t * 9) * 0.5, lift: max(0, cos(t * 9)) * 0.05), (th: -sin(t * 9) * 0.5, lift: max(0, -cos(t * 9)) * 0.05)]
      p.ra = (1.3 + 0.35 * sin(t * 3.1), -0.7 + 0.5 * sin(t * 4.3)); p.la = (0.45 - 0.3 * a, 0.25); p.mouth = "o"; p.mouthOpen = 0.15 + 0.85 * v
      p.brows = 0.55 + 0.2 * sin(t * 2); p.look = (1, -0.1); p.tilt = -0.04 + 0.04 * sin(t * 2.2); p.bob = 0.012 * abs(a); p.glow = 0.2 + 0.3 * v
    case "explain":
      let a = sin(t * 2.4), b = sin(t * 3.3 + 1)
      p.ra = (1.0 + 0.45 * a, -0.4 + 0.4 * b); p.la = (1.0 - 0.35 * b, -0.4 + 0.3 * a); p.mouth = "o"; p.mouthOpen = 0.15 + 0.85 * v
      p.brows = 0.6 + 0.25 * a; p.tilt = 0.06 * sin(t * 1.7); p.look = (0.3 * sin(t * 0.9), -0.2); p.bob = 0.006 * abs(b); p.glow = 0.2 + 0.3 * v
    case "done":
      if t < 0.45 {
        let k = sin(Double.pi * cl(t / 0.45))
        p.ra = (2.2, -0.3); p.la = (2.2, -0.3); p.hop = 0.14 * k; p.mouth = "grin"; p.eye = "wide"; p.lid = 0
      } else {
        p.ra = (0.62, 1.92); p.thumb = 1; p.la = (0.2, 0.16); p.mouth = "grin"; p.lid = 0.3; p.brows = 0.7; p.tilt = -0.06
      }
    case "oops":
      let k = io(cl(t / 0.3))
      p.ra = (lerp(0.3, 1.6, k), lerp(0.2, -1.3, k)); p.la = (lerp(0.3, 1.6, k), lerp(0.2, -1.3, k))
      p.tilt = 0.2 * k + (t > 0.3 && t < 1 ? sin(t * 22) * 0.07 : 0); p.brows = -0.8; p.mouth = "flat"; p.lid = 0.34
    case "periscope":
      let k = io(cl(t / 0.7)) * io(cl((3.2 - t) / 0.6)), s = sin(t * 2.2)
      p.headLift = 1.25 * k; p.look = (0.9 * s * k, -0.3 * k); p.eye = "wide"; p.lid = 0; p.brows = 0.4 + 0.5 * k; p.antLen = 1 + 0.3 * k
      p.antSpin = 0.3 * s * k; p.tilt = 0.12 * s * k; p.ra = (0.35, 0.25); p.la = (0.3, 0.2); p.mouth = "o"; p.mouthOpen = 0.3 * k; p.sqy = 1 + 0.03 * k
    case "jelly":
      let w = sin(t * 22) * exp(-t * 1.5)
      p.sqx = 1 + 0.14 * w; p.sqy = 1 - 0.14 * w; p.tilt = 0.1 * w; p.antSpin = 0.8 * w; p.ra = (0.5 + 0.5 * w, 0.2); p.la = (0.5 - 0.5 * w, 0.2)
      p.mouth = "grin"; p.lid = 0.2
    case "stretch":
      let k = sin(Double.pi * cl(t / 2.1))
      p.ra = (lerp(0.3, 2.9, k), lerp(0.2, -0.2, k)); p.la = (lerp(0.3, 2.9, k), lerp(0.2, -0.2, k)); p.sqy = 1 + 0.1 * k; p.sqx = 1 - 0.05 * k
      p.mouth = "o"; p.mouthOpen = k; p.lid = 0.7 * k; p.headLift = 0.06 * k; p.tilt = -0.08 * k
    case "dance":
      let b = sin(t * 12), s = sin(t * 6)
      p.legs = [(th: 0.3 * s, lift: max(0, b) * 0.06), (th: 0.3 * s, lift: max(0, -b) * 0.06)]
      p.ra = (2.2 + 0.5 * b, 0.3); p.la = (0.6 - 0.4 * b, -0.8); p.spin = 0.12 * s; p.tilt = 0.15 * s; p.hop = 0.04 * abs(b)
      p.mouth = "grin"; p.lid = 0.25; p.antSpin = 0.8 * s; p.sqy = 1 - 0.03 * abs(b)
    default: // rest
      p.ra = (0.28, 0.2); p.la = (0.22, 0.16); p.look = (0.7 * sin(t * 0.5), -0.1); p.lid = 0.18; p.bob = 0.006 * sin(t * 2); p.brows = 0.4
    }
    return p
  }
}

// MARK: - The choreography (body.js stepBody, the parts this watch has)

final class BlipRig {
  private static let moves: [String: [String]] = [
    "listening": ["listen", "listenLean"], "thinking": ["monk", "pace", "ponder"], "speaking": ["walkTalk", "explain", "walkTalk"],
    "waiting": ["rest", "look"], "done": ["done"], "oops": ["oops"],
  ]
  private static let quirks = ["jelly", "stretch", "dance"]
  /// The moves that walk him along the floor, and how fast (parts of his height a second).
  private static let walks: [String: Double] = ["walkTalk": 0.75, "pace": 0.45]
  /// His height for each part (body.js: called 112, thinking 116, speaking 122, listening 130, the biggest).
  private static let size: [String: Double] = ["waiting": 112, "done": 112, "oops": 112, "thinking": 116, "speaking": 122, "listening": 130]

  // the move playing, and the one it is blending out of (createPerformer)
  private var cur = (name: "rest", at: -1e9, then: String?.none)
  private var prev: (name: String, frozen: Double, switched: Double)?
  // the choreography (BODY)
  private var kind = "", base = "rest", baseUntil = 0.0, quirkAt = 0.0, neckAt = 0.0
  private var H = 0.0, V = 0.0, x = 0.0, walkTo: Double?, face = 1.0, faceK = 1.0
  private var last = 0.0
  private let figure = BlipFigure()

  private func play(_ name: String, now: Double, then: String? = nil) {
    if cur.name == name { cur.then = then; return }
    prev = (cur.name, max(0, now - cur.at), now)
    cur = (name, now, then)
  }

  func frame(_ ctx: GraphicsContext, size: CGSize, now: Double, act: BlipAct, since: Double, level: Double, speaking: Bool, still: Bool) {
    let dt = last == 0 ? 0 : min(0.1, max(0, now - last)); last = now
    // What part of the conversation it is.
    let k: String
    switch act {
    case .listening: k = "listening"
    case .thinking: k = "thinking"
    case .oops: k = now - since < 2.5 ? "oops" : "waiting"
    case .answering: k = speaking ? "speaking" : (now - since < 1.6 ? "done" : "waiting")
    case .waiting: k = "waiting"
    }
    let fresh = k != kind
    if fresh || now > baseUntil {
      let list = BlipRig.moves[k] ?? ["rest"]
      let pool = list.count > 1 && !fresh ? list.filter { $0 != base } : list
      let next = pool.randomElement() ?? "rest"
      if fresh || next != base { base = next; walkTo = nil; play(next, now: now) }
      baseUntil = now + 4.5 + Double.random(in: 0..<3)
      if fresh { quirkAt = now + 2.5 }
      kind = k
    }
    // Waiting, now and then something odd, then back.
    if k == "waiting" && !still && now > quirkAt && cur.name == base {
      play(BlipRig.quirks.randomElement() ?? "jelly", now: now, then: base)
      quirkAt = now + 4 + Double.random(in: 0..<4)
    }
    // Now and then, in any part of it, his neck: up and up, a look round from up there, and back down.
    if neckAt == 0 { neckAt = now + 6 + Double.random(in: 0..<4) }
    if !still && now > neckAt && cur.name == base && ["listening", "thinking", "speaking", "waiting"].contains(k) {
      play("periscope", now: now, then: base)
      quirkAt = max(quirkAt, now + 4)
      neckAt = now + 10 + Double.random(in: 0..<8)
    }
    if let then = cur.then, let len = BlipMoves.length[cur.name], now - cur.at >= len { play(then, now: now) }

    // His size, on a soft spring (body.js bodyGrowK 60, damped a little under critical). The biggest leaves room over him
    // for the periscope.
    let biggest = Double(size.height) * 0.46
    let to = biggest * (BlipRig.size[k] ?? 112) / 130
    if H == 0 || still { H = to; V = 0 } else {
      let gk = 60.0, gc = 2 * sqrt(gk) * 0.75
      let n = max(1, Int(ceil(dt * 60)))
      for _ in 0..<n { let h = dt / Double(n); V += ((to - H) * gk - V * gc) * h; H += V * h }
    }
    // Walking along the floor while the move is one that walks: to a spot, then another, turning at each.
    let room = max(0, Double(size.width) / 2 - H * 0.5 - 4)
    if let speed = BlipRig.walks[base], !still, room > 10 {
      if walkTo == nil || abs((walkTo ?? 0) - x) < 2 {
        var nx = x
        for _ in 0..<6 where abs(nx - x) < room * 0.6 { nx = Double.random(in: -1...1) * room }
        walkTo = nx
      }
      let d = (walkTo ?? x) - x, step = (d < 0 ? -1 : 1) * min(abs(d), speed * H * dt)
      x += step
      if step != 0 { face = step < 0 ? -1 : 1 }
    } else {
      if abs(x) > room { x += ((x < 0 ? -room : room) - x) * (1 - exp(-dt * 3)) }
      face = x > 6 ? -1 : 1
    }
    faceK += (face - faceK) * (still ? 1 : 1 - exp(-dt * 10))

    // The pose this frame, blended out of the last move over 220 ms.
    let len = BlipMoves.length[cur.name]
    let lt = still ? min(0.6, (len ?? 1) * 0.5) : now - cur.at
    var p = BlipMoves.pose(cur.name, lt, level)
    if let pr = prev, !still, now - pr.switched < 0.22 {
      p = BPose.blend(BlipMoves.pose(pr.name, pr.frozen, level), p, io((now - pr.switched) / 0.22))
    }
    if still { p.hop = 0; p.spin = 0 }

    let feet = CGPoint(x: Double(size.width) / 2 + x, y: Double(size.height) - 4)
    figure.draw(ctx, feet: feet, H: H, pose: p, t: now - cur.at, face: faceK, still: still)
  }
}

// MARK: - The figure (blip.js walkerFigure, drawn in greys, then walkerDots' dither)

private let BAYER: [Double] = [0, 32, 8, 40, 2, 34, 10, 42, 48, 16, 56, 24, 50, 18, 58, 26, 12, 44, 4, 36, 14, 46, 6, 38, 60, 28, 52, 20, 62, 30, 54, 22,
  3, 35, 11, 43, 1, 33, 9, 41, 51, 19, 59, 27, 49, 17, 57, 25, 15, 47, 7, 39, 13, 45, 5, 37, 63, 31, 55, 23, 61, 29, 53, 21]
private let TAU = Double.pi * 2

final class BlipFigure {
  private var buf: CGContext?
  private var bw = 0, bh = 0

  private func fill(_ g: CGContext, _ l: Double) { g.setFillColor(gray: CGFloat(max(0, min(1, l))), alpha: 1) }
  private func stroke(_ g: CGContext, _ l: Double) { g.setStrokeColor(gray: CGFloat(max(0, min(1, l))), alpha: 1) }
  private func circle(_ g: CGContext, _ x: Double, _ y: Double, _ r: Double) { g.fillEllipse(in: CGRect(x: x - r, y: y - r, width: 2 * r, height: 2 * r)) }
  private func line(_ g: CGContext, _ pts: [(Double, Double)]) {
    g.beginPath(); g.move(to: CGPoint(x: pts[0].0, y: pts[0].1))
    for p in pts.dropFirst() { g.addLine(to: CGPoint(x: p.0, y: p.1)) }
    g.strokePath()
  }

  func draw(_ ctx: GraphicsContext, feet: CGPoint, H: Double, pose p: BPose, t: Double, face: Double, still: Bool) {
    guard H > 4 else { return }
    let W = H * 0.84, cell = max(1.3, H / 60)
    let PX = H * 0.22, PY = H * (0.2 + max(0, p.headLift)), TOP = 0.14 * H + PY
    let w = Int(ceil((W + PX * 2) / cell)), h = Int(ceil((H + TOP + 0.04 * H) / cell)) + 1
    if buf == nil || w != bw || h != bh {
      bw = w; bh = h
      buf = CGContext(data: nil, width: w, height: h, bitsPerComponent: 8, bytesPerRow: w * 4, space: CGColorSpaceCreateDeviceRGB(),
                      bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)
    }
    guard let g = buf else { return }
    g.saveGState()
    g.clear(CGRect(x: 0, y: 0, width: w, height: h))
    // The canvas's own way round: y down, one unit a point of his box. Row 0 of the buffer is then his top.
    g.translateBy(x: 0, y: CGFloat(h)); g.scaleBy(x: 1, y: -1)
    g.scaleBy(x: CGFloat(1 / cell), y: CGFloat(1 / cell))
    g.translateBy(x: CGFloat(PX), y: CGFloat(TOP))
    // Facing: 1 right, -1 left, and a squeeze through zero when he turns.
    let sx = abs(face) < 0.06 ? (face < 0 ? -0.06 : 0.06) : face
    if sx != 1 { g.translateBy(x: CGFloat(W / 2), y: 0); g.scaleBy(x: CGFloat(sx), y: 1); g.translateBy(x: CGFloat(-W / 2), y: 0) }
    let ball = body(g, W: W, H: H, st: p, t: still ? 0.3 : t)
    g.restoreGState()

    // The dots: a cell lit when its grey beats the dither's threshold there.
    let lift = p.hop * H
    let ox = Double(feet.x) - W / 2 - PX, oy = Double(feet.y) - lift - H - TOP
    var dots = Path()
    if let data = g.data {
      let px = data.bindMemory(to: UInt8.self, capacity: w * h * 4)
      let r = cell * 0.46
      for y in 0..<h {
        for x in 0..<w {
          let i = (y * w + x) * 4
          if px[i + 3] < 90 { continue }
          let lum = (Double(px[i]) * 0.3 + Double(px[i + 1]) * 0.59 + Double(px[i + 2]) * 0.11) / 255
          if lum > (BAYER[(y & 7) * 8 + (x & 7)] + 0.5) / 64 {
            let cx = ox + Double(x) * cell + cell / 2, cy = oy + Double(y) * cell + cell / 2
            dots.addEllipse(in: CGRect(x: cx - r, y: cy - r, width: 2 * r, height: 2 * r))
          }
        }
      }
    }
    ctx.fill(dots, with: .color(Color(rgb: 0xF3E2C6)))
    // His antenna's glow: amber, its heart lightened a third of the way to white.
    if p.glow > 0.02 {
      let bx = Double(feet.x) + (ball.x - W / 2) * sx, by = Double(feet.y) - lift - H + ball.y
      let rr = H * 0.05 * 2.4
      let amber = Color(rgb: 0xE8A23C), heart = Color(rgb: 0xF0C383)
      ctx.fill(Path(ellipseIn: CGRect(x: bx - rr, y: by - rr, width: 2 * rr, height: 2 * rr)),
               with: .radialGradient(Gradient(stops: [
                 .init(color: heart.opacity(0.55 * p.glow), location: 0),
                 .init(color: amber.opacity(0.22 * p.glow), location: 0.3),
                 .init(color: amber.opacity(0), location: 1),
               ]), center: CGPoint(x: bx, y: by), startRadius: 0, endRadius: rr))
    }
  }

  /// walkerFigure: his feet on the bottom of a box W wide and H tall. Returns where the antenna's ball ended up.
  private func body(_ g: CGContext, W: Double, H: Double, st: BPose, t: Double) -> (x: Double, y: Double) {
    let sit = cl(st.sit)
    let cx = W / 2, bob = st.bob * H, drop = sit * 0.19 * H
    g.saveGState()
    if st.sqx != 1 || st.sqy != 1 {
      g.translateBy(x: CGFloat(cx), y: CGFloat(H)); g.scaleBy(x: CGFloat(st.sqx), y: CGFloat(st.sqy)); g.translateBy(x: CGFloat(-cx), y: CGFloat(-H))
    }
    if st.spin != 0 { g.translateBy(x: CGFloat(cx), y: CGFloat(0.5 * H)); g.rotate(by: CGFloat(st.spin)); g.translateBy(x: CGFloat(-cx), y: CGFloat(-0.5 * H)) }
    let headLift = st.headLift * H
    g.setLineJoin(.round)

    // LEGS: standing (striped stockings, shoes), or folded like a monk's.
    for (i, s) in [-1.0, 1.0].enumerated() {
      let L = st.legs[i], hx = cx + s * 0.06 * H, hy = 0.72 * H + drop, len = 0.21 * H
      let lift = L.lift * H
      if sit > 0.02 {
        let sx2 = hx + sin(L.th) * len * (1 - sit), sy2 = hy + cos(L.th) * len * (1 - sit)
        let kx = lerp(sx2, hx + s * 0.21 * H, sit), ky = lerp(sy2, hy + 0.06 * H, sit)
        let fx = lerp(hx + sin(L.th) * len, cx - s * 0.05 * H, sit), fy = lerp(hy + cos(L.th) * len - lift, hy + 0.07 * H, sit)
        stroke(g, 0.34); g.setLineWidth(CGFloat(0.038 * H)); g.setLineCap(.round)
        line(g, [(hx, hy), (kx, ky), (fx, fy)])
        g.setLineCap(.butt); g.setLineWidth(CGFloat(0.04 * H))
        for b in 0..<4 {
          stroke(g, b % 2 == 1 ? 0.88 : 0.16)
          let f0 = 0.3 + Double(b) * 0.15, f1 = f0 + 0.15
          line(g, [(lerp(kx, fx, f0), lerp(ky, fy, f0)), (lerp(kx, fx, f1), lerp(ky, fy, f1))])
        }
        g.saveGState(); g.translateBy(x: CGFloat(fx - s * 0.03 * H), y: CGFloat(fy + 0.012 * H)); g.rotate(by: CGFloat(s * 0.25))
        fill(g, 0.14); g.fillEllipse(in: CGRect(x: -0.08 * H, y: -0.032 * H, width: 0.16 * H, height: 0.064 * H))
        g.restoreGState()
        continue
      }
      let ax = hx + sin(L.th) * len + s * 0.012 * H, ay = hy + cos(L.th) * len - lift
      stroke(g, 0.34); g.setLineWidth(CGFloat(0.034 * H)); g.setLineCap(.round)
      line(g, [(hx, hy), (ax, ay)])
      g.setLineCap(.butt); g.setLineWidth(CGFloat(0.038 * H))
      for b in 0..<4 {
        let f0 = 0.5 + Double(b) * 0.105, f1 = f0 + 0.105
        stroke(g, b % 2 == 1 ? 0.88 : 0.16)
        line(g, [(lerp(hx, ax, f0), lerp(hy, ay, f0)), (lerp(hx, ax, f1), lerp(hy, ay, f1))])
      }
      g.saveGState(); g.translateBy(x: CGFloat(ax + s * 0.038 * H), y: CGFloat(ay + 0.026 * H)); g.rotate(by: CGFloat(-lift / H * 2.2 * s))
      fill(g, 0.14); g.fillEllipse(in: CGRect(x: -0.105 * H, y: -0.04 * H, width: 0.21 * H, height: 0.08 * H))
      fill(g, 0.42); g.fillEllipse(in: CGRect(x: s * 0.005 * H - 0.065 * H, y: -0.016 * H - 0.013 * H, width: 0.13 * H, height: 0.026 * H))
      g.restoreGState()
    }
    g.setLineCap(.round)

    // THE BODY: a striped bell.
    let top = 0.52 * H + bob + drop, bot = 0.75 * H + drop
    g.saveGState()
    g.beginPath()
    g.move(to: CGPoint(x: cx - 0.085 * H, y: top))
    g.addQuadCurve(to: CGPoint(x: cx - 0.17 * H, y: bot), control: CGPoint(x: cx - 0.2 * H, y: bot))
    g.addLine(to: CGPoint(x: cx + 0.17 * H, y: bot))
    g.addQuadCurve(to: CGPoint(x: cx + 0.085 * H, y: top), control: CGPoint(x: cx + 0.2 * H, y: bot))
    g.closePath(); g.clip()
    for i in 0..<7 { fill(g, i % 2 == 1 ? 0.66 : 0.38); g.fill(CGRect(x: cx - 0.22 * H, y: top + Double(i) * 0.035 * H, width: 0.44 * H, height: 0.035 * H)) }
    g.restoreGState()

    // NOODLE ARMS: shoulder, elbow, mitt (the near one with a thumb up when it is done).
    func arm(_ sx: Double, _ sy: Double, _ s: Double, _ a1: Double, _ a2: Double) -> (Double, Double) {
      let L1 = 0.2 * H, L2 = 0.18 * H
      let ex = sx + s * sin(a1) * L1, ey = sy + cos(a1) * L1
      let a = a1 + a2, hx = ex + s * sin(a) * L2, hy = ey + cos(a) * L2
      stroke(g, 0.5); g.setLineWidth(CGFloat(0.085 * H)); g.setLineCap(.round)
      line(g, [(sx, sy), (ex, ey), (hx, hy)])
      stroke(g, 0.68); g.setLineWidth(CGFloat(0.028 * H))
      line(g, [(sx - s * 0.012 * H, sy - 0.02 * H), (ex - s * 0.012 * H, ey - 0.02 * H)])
      let px = hx + s * sin(a) * 0.035 * H, py = hy + cos(a) * 0.035 * H
      fill(g, 0.84); circle(g, px, py, 0.052 * H)
      return (px, py)
    }
    let hand = arm(cx + 0.1 * H, top + 0.035 * H, 1, st.ra.0, st.ra.1)
    if st.thumb > 0.02 {
      stroke(g, 0.84); g.setLineWidth(CGFloat(0.032 * H))
      line(g, [(hand.0, hand.1 - 0.02 * H), (hand.0 - 0.006 * H, hand.1 - 0.02 * H - 0.055 * H * st.thumb)])
    }
    _ = arm(cx - 0.1 * H, top + 0.035 * H, -1, st.la.0, st.la.1)

    // THE NECK, too long, and longer when he looks round.
    stroke(g, 0.72); g.setLineWidth(CGFloat(0.028 * H))
    g.beginPath()
    g.move(to: CGPoint(x: cx, y: top + 0.01 * H))
    g.addQuadCurve(to: CGPoint(x: cx, y: 0.44 * H + bob + drop - headLift),
                   control: CGPoint(x: cx + 0.035 * H + headLift * 0.25, y: 0.49 * H + bob + drop - headLift * 0.5))
    g.strokePath()

    // THE HEAD, tilted from the base of the neck.
    let hx = cx, hy = 0.3 * H + bob + drop - headLift, R = 0.16 * H, rot = st.tilt
    g.saveGState()
    g.translateBy(x: CGFloat(hx), y: CGFloat(hy + R)); g.rotate(by: CGFloat(rot)); g.translateBy(x: CGFloat(-hx), y: CGFloat(-(hy + R)))
    // The antennae: one curled with a ball, one bent at a knee.
    let wob = sin(t * TAU * 1.6) * 0.025 * H + st.antWob * H
    stroke(g, 0.55); g.setLineWidth(CGFloat(0.012 * H))
    let aL = st.antLen, ac = cos(st.antSpin), asn = sin(st.antSpin)
    func aT(_ dx: Double, _ dy: Double) -> (Double, Double) { (hx - 0.05 * H + (dx * ac - dy * asn) * aL, hy - R * 0.9 + (dx * asn + dy * ac) * aL) }
    let c1 = aT(-0.06 * H, -R * 0.45), b1 = aT(-0.015 * H + wob, -R * 0.65)
    g.beginPath()
    g.move(to: CGPoint(x: hx - 0.05 * H, y: hy - R * 0.9)); g.addQuadCurve(to: CGPoint(x: b1.0, y: b1.1), control: CGPoint(x: c1.0, y: c1.1))
    g.strokePath()
    fill(g, 0.96); circle(g, b1.0, b1.1, 0.024 * H)
    line(g, [(hx + 0.055 * H, hy - R * 0.88), (hx + 0.09 * H, hy - R * 1.22), (hx + 0.135 * H, hy - R * 1.16)])
    // The skull, lit from the top left.
    g.saveGState()
    g.addEllipse(in: CGRect(x: hx - R * 1.1, y: hy - R * 0.94, width: R * 2.2, height: R * 1.88)); g.clip()
    if let grad = CGGradient(colorSpace: CGColorSpaceCreateDeviceGray(), colorComponents: [0.93, 1, 0.75, 1, 0.46, 1], locations: [0, 0.6, 1], count: 3) {
      g.drawRadialGradient(grad, startCenter: CGPoint(x: hx - 0.06 * H, y: hy - 0.06 * H), startRadius: 0,
                           endCenter: CGPoint(x: hx, y: hy), endRadius: CGFloat(R * 1.3), options: [.drawsAfterEndLocation])
    }
    g.restoreGState()
    fill(g, 0.5)
    for s in [-1.0, 1.0] { g.fill(CGRect(x: hx + s * R * 1.1 - 0.012 * H, y: hy - 0.015 * H, width: 0.024 * H, height: 0.03 * H)) }
    // The one great eye, its blink every 3.1 s, the heavy lid as far down as it is.
    let blink = st.lid > 0.94 || (!st.noBlink && (t * 1000 + 300).truncatingRemainder(dividingBy: 3100) < 130)
    let ex = hx - 0.005 * H, ey = hy - 0.012 * H, er = 0.082 * H
    fill(g, 0.1); circle(g, ex, ey, er + 0.011 * H)
    if !blink {
      fill(g, 0.99); circle(g, ex, ey, er)
      let lx = st.look.0 * 0.034 * H, ly = 0.004 * H + st.look.1 * 0.026 * H
      let pr = st.eye == "wide" ? 0.05 * H : st.eye == "tiny" ? 0.02 * H : 0.036 * H
      fill(g, 0.05); circle(g, ex + lx, ey + ly, pr)
      fill(g, 0.99); circle(g, ex + lx - 0.011 * H, ey + ly - 0.012 * H, 0.009 * H)
      if st.lid > 0.01 {
        g.saveGState()
        g.addEllipse(in: CGRect(x: ex - er - 0.002 * H, y: ey - er - 0.002 * H, width: 2 * er + 0.004 * H, height: 2 * er + 0.004 * H)); g.clip()
        fill(g, 0.62); g.fill(CGRect(x: ex - er - 1, y: ey - er - 1, width: er * 2 + 2, height: er * 2 * st.lid + 1))
        g.restoreGState()
      }
    } else {
      fill(g, 0.62); circle(g, ex, ey, er)
      stroke(g, 0.1); g.setLineWidth(CGFloat(0.013 * H))
      line(g, [(ex - er * 0.8, ey + 0.01 * H), (ex + er * 0.8, ey + 0.01 * H)])
    }
    // The one brow.
    stroke(g, 0.1); g.setLineWidth(CGFloat(0.017 * H)); g.setLineCap(.round)
    g.beginPath()
    g.addArc(center: CGPoint(x: ex, y: ey - 0.016 * H - st.brows * 0.018 * H), radius: CGFloat(er * 1.2),
             startAngle: CGFloat(Double.pi * 1.22), endAngle: CGFloat(Double.pi * 1.78), clockwise: false)
    g.strokePath()
    fill(g, 0.3)
    for (dx, dy) in [(0.075, 0.055), (0.095, 0.07), (0.07, 0.08)] { circle(g, hx + dx * H, hy + dy * H, 0.006 * H) }
    // The mouth.
    let mx = hx + 0.035 * H, my = hy + 0.105 * H
    switch st.mouth {
    case "o":
      let k = st.mouthOpen, rx = 0.022 * H + 0.008 * H * k, ry = 0.012 * H + 0.03 * H * k
      fill(g, 0.08); g.fillEllipse(in: CGRect(x: mx - 0.005 * H - rx, y: my - 0.004 * H - ry, width: 2 * rx, height: 2 * ry))
    case "flat":
      stroke(g, 0.1); g.setLineWidth(CGFloat(0.014 * H))
      line(g, [(mx - 0.035 * H, my - 0.004 * H), (mx + 0.03 * H, my - 0.01 * H)])
    case "grin":
      // the lower half of an ellipse, tipped a little, with a tooth
      g.saveGState(); g.translateBy(x: CGFloat(mx), y: CGFloat(my)); g.rotate(by: -0.15); g.scaleBy(x: CGFloat(0.05 * H), y: CGFloat(0.03 * H))
      g.beginPath(); g.move(to: CGPoint(x: 1, y: 0)); g.addArc(center: .zero, radius: 1, startAngle: 0, endAngle: .pi, clockwise: false); g.closePath()
      fill(g, 0.08); g.fillPath()
      g.restoreGState()
      fill(g, 0.97); g.fill(CGRect(x: mx - 0.012 * H, y: my - 0.002 * H, width: 0.02 * H, height: 0.014 * H))
    default:
      stroke(g, 0.1); g.setLineWidth(CGFloat(0.014 * H))
      g.beginPath()
      g.addArc(center: CGPoint(x: mx, y: my - 0.022 * H), radius: CGFloat(0.04 * H), startAngle: CGFloat(Double.pi * 0.2), endAngle: CGFloat(Double.pi * 0.75), clockwise: false)
      g.strokePath()
      fill(g, 0.97); g.fill(CGRect(x: mx - 0.004 * H, y: my + 0.012 * H, width: 0.014 * H, height: 0.012 * H))
    }
    g.restoreGState()
    // Where the ball is in his box once the head's tilt, the spin and the squash have moved it.
    let bx = b1.0 - hx, by = b1.1 - (hy + R), c = cos(rot), sn = sin(rot)
    var px = hx + bx * c - by * sn, py = hy + R + bx * sn + by * c
    if st.spin != 0 {
      let dx = px - cx, dy = py - 0.5 * H, cs = cos(st.spin), ss = sin(st.spin)
      px = cx + dx * cs - dy * ss; py = 0.5 * H + dx * ss + dy * cs
    }
    px = cx + (px - cx) * st.sqx; py = H + (py - H) * st.sqy
    g.restoreGState()
    return (px, py)
  }
}
