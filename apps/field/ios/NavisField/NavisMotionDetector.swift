import Foundation

// Does the phone move at all? The calculation behind NavisMotion.swift,
// Foundation only so native-tests/motion compiles it with swiftc. Its twin is
// android/.../motion/MotionDetector.kt: same rules, same tests, same series.
//
// Every value comes from src/lib/motion/motion-tuning.json, through `start()` in JavaScript.
// Times are seconds on a monotonic clock (the samples' own timestamps), never JS timers.
struct MotionTuning {
  let threshold: Double
  let maxStep: Double
  let gravitySeconds: Double
  let confirmSeconds: Double
  let activeSamples: Int
  let orientationDegrees: Double
  let stillAfterSeconds: Double
  let silenceSeconds: Double
  let reportSeconds: Double
}

enum MotionState: String {
  case still
  case moving
  case unavailable
}

// One line of the diagnostic log: the largest variation over the period, and how many
// samples came in (a hole in the measure shows as a low count).
struct MotionReport {
  let state: MotionState
  let maxVariation: Double
  let samples: Int
  let secondsSinceMovement: Double?
}

final class MotionDetector {
  private let tuning: MotionTuning
  private(set) var state: MotionState = .moving

  // Start of the stretch actually measured: `start()`, or the first sample after a hole.
  // Stillness is only ever counted from here, so a hole never reads as stillness.
  private var since = 0.0
  private var lastMovement = 0.0
  private var lastSampleAt: Double?
  private var gravity: [Double]?
  private var anchor: [Double]?
  private var active: [Double] = []
  private var reportStart = 0.0
  private var reportMax = 0.0
  private var reportSamples = 0

  init(tuning: MotionTuning) {
    self.tuning = tuning
  }

  func start(now: Double) {
    since = now
    lastMovement = now
    lastSampleAt = nil
    gravity = nil
    anchor = nil
    active.removeAll()
    reportStart = now
    reportMax = 0
    reportSamples = 0
    state = .moving
  }

  // One accelerometer sample, in m/s² with gravity. Returns whether the state changed.
  @discardableResult
  func onSample(t: Double, x: Double, y: Double, z: Double) -> Bool {
    let previous = lastSampleAt
    if let previous, t <= previous { return false }
    if state == .unavailable || (previous.map { t - $0 > tuning.silenceSeconds } ?? false) {
      restartStretch(t)
    }
    lastSampleAt = t
    reportSamples += 1
    guard var g = gravity, let previous else {
      gravity = [x, y, z]
      anchor = [x, y, z]
      return update(t)
    }
    let dx = x - g[0]
    let dy = y - g[1]
    let dz = z - g[2]
    let deviation = (dx * dx + dy * dy + dz * dz).squareRoot()
    reportMax = max(reportMax, deviation)
    // The gravity estimate follows slowly, and a shock moves it by `maxStep` at most.
    let dt = min(t - previous, 1.0)
    let alpha = dt / (tuning.gravitySeconds + dt)
    let scale = deviation > tuning.maxStep ? tuning.maxStep / deviation : 1.0
    g[0] += alpha * dx * scale
    g[1] += alpha * dy * scale
    g[2] += alpha * dz * scale
    gravity = g

    if deviation > tuning.threshold { active.append(t) }
    active.removeAll { $0 < t - tuning.confirmSeconds }
    let shaken = active.count >= tuning.activeSamples
    let turned = angleDegrees(g, anchor ?? g) > tuning.orientationDegrees
    if shaken || turned {
      lastMovement = t
      anchor = g
    }
    return update(t)
  }

  // Called on a timer: notices silence and the passing minute. Returns whether the state
  // changed, and the diagnostic report when one is due.
  func tick(now: Double) -> (changed: Bool, report: MotionReport?) {
    let changed = update(now)
    if now - reportStart < tuning.reportSeconds { return (changed, nil) }
    let report = MotionReport(
      state: state,
      maxVariation: reportMax,
      samples: reportSamples,
      secondsSinceMovement: secondsSinceMovement(now: now)
    )
    reportStart = now
    reportMax = 0
    reportSamples = 0
    return (changed, report)
  }

  // Re-reads the state at `now` without waiting for the next sample or tick, for a read.
  @discardableResult
  func refresh(now: Double) -> Bool { update(now) }

  func secondsSinceMovement(now: Double) -> Double? {
    state == .unavailable ? nil : max(0, now - max(lastMovement, since))
  }

  private func restartStretch(_ t: Double) {
    since = t
    lastMovement = t
    gravity = nil
    anchor = nil
    active.removeAll()
  }

  private func update(_ now: Double) -> Bool {
    let next = evaluate(now)
    if next == state { return false }
    state = next
    return true
  }

  // A hole shorter than `silenceSeconds` still counts as measured: it absorbs the batches
  // Android hands over every few seconds, screen off.
  private func evaluate(_ now: Double) -> MotionState {
    let heardAt = lastSampleAt ?? since
    if now - heardAt > tuning.silenceSeconds { return .unavailable }
    return now - max(lastMovement, since) >= tuning.stillAfterSeconds ? .still : .moving
  }

  private func angleDegrees(_ a: [Double], _ b: [Double]) -> Double {
    let na = (a[0] * a[0] + a[1] * a[1] + a[2] * a[2]).squareRoot()
    let nb = (b[0] * b[0] + b[1] * b[1] + b[2] * b[2]).squareRoot()
    if na == 0 || nb == 0 { return 0 }
    let cos = (a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) / (na * nb)
    return acos(min(1, max(-1, cos))) * 180 / Double.pi
  }
}
