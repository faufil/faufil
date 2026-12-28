import CoreMotion
import Foundation
import React

// Reads the accelerometer during a Sortie en solo and says whether the
// phone moves (NavisMotionDetector.swift). src/lib/motion/index.ts is the only caller;
// NavisMotion.m exports it to React Native.
//
// iOS keeps delivering CoreMotion updates in the background as long as the app runs, which
// the Sortie's location settings ensure. No Info.plist entry: raw accelerometer data
// needs no permission, unlike CMMotionActivityManager.
//
// Everything (exported methods, samples, timer, detector) runs on one serial queue, off the
// main thread and off the location SDK.
@objc(NavisMotion)
final class NavisMotion: RCTEventEmitter {
  private static let tickSeconds = 2.0
  private static let clockDriftSeconds = 60.0
  private static let gravity = 9.80665

  private let queue = DispatchQueue(label: "faufil.motion")
  private let manager = CMMotionManager()
  private lazy var samples: OperationQueue = {
    let operations = OperationQueue()
    operations.maxConcurrentOperationCount = 1
    operations.underlyingQueue = queue
    return operations
  }()
  private var detector: MotionDetector?
  private var timer: DispatchSourceTimer?
  private var hasListeners = false
  // CoreMotion timestamps count from boot like systemUptime; this corrects any drift so
  // the samples and the timer share one clock.
  private var clockOffset = 0.0

  override static func requiresMainQueueSetup() -> Bool { false }

  override var methodQueue: DispatchQueue! { queue }

  override func supportedEvents() -> [String]! { ["NavisMotionState", "NavisMotionReport"] }

  override func startObserving() { hasListeners = true }

  override func stopObserving() { hasListeners = false }

  @objc(start:resolver:rejecter:)
  func start(
    _ config: NSDictionary,
    resolver resolve: RCTPromiseResolveBlock,
    rejecter reject: RCTPromiseRejectBlock
  ) {
    if detector != nil {
      resolve("coremotion")
      return
    }
    guard let tuning = Self.readTuning(config), let hz = (config["sampleHz"] as? NSNumber)?.doubleValue
    else {
      reject("motion_config", "incomplete motion tuning", nil)
      return
    }
    guard manager.isAccelerometerAvailable else {
      resolve("unavailable")
      return
    }
    let current = MotionDetector(tuning: tuning)
    current.start(now: now())
    detector = current
    manager.accelerometerUpdateInterval = 1 / hz
    manager.startAccelerometerUpdates(to: samples) { [weak self] data, _ in
      guard let self, let data else { return }
      self.onSample(data)
    }
    let source = DispatchSource.makeTimerSource(queue: queue)
    source.schedule(deadline: .now() + Self.tickSeconds, repeating: Self.tickSeconds)
    source.setEventHandler { [weak self] in self?.tick() }
    source.resume()
    timer = source
    resolve("coremotion")
  }

  @objc(stop:rejecter:)
  func stop(_ resolve: RCTPromiseResolveBlock, rejecter _: RCTPromiseRejectBlock) {
    shutdown()
    resolve(nil)
  }

  @objc(getState:rejecter:)
  func getState(_ resolve: RCTPromiseResolveBlock, rejecter _: RCTPromiseRejectBlock) {
    guard let current = detector else {
      resolve(["state": MotionState.unavailable.rawValue])
      return
    }
    if current.refresh(now: now()) { emit("NavisMotionState", stateBody(current)) }
    resolve(stateBody(current))
  }

  override func invalidate() {
    queue.async { [weak self] in self?.shutdown() }
    super.invalidate()
  }

  private func shutdown() {
    guard detector != nil else { return }
    manager.stopAccelerometerUpdates()
    timer?.cancel()
    timer = nil
    detector = nil
  }

  private func onSample(_ data: CMAccelerometerData) {
    guard let current = detector else { return }
    let nowSeconds = now()
    var t = data.timestamp + clockOffset
    if abs(nowSeconds - t) > Self.clockDriftSeconds {
      clockOffset += nowSeconds - t
      t = nowSeconds
    }
    // CoreMotion counts in g; the detector and its tuning count in m/s², as on Android.
    let a = data.acceleration
    if current.onSample(t: t, x: a.x * Self.gravity, y: a.y * Self.gravity, z: a.z * Self.gravity) {
      emit("NavisMotionState", stateBody(current))
    }
  }

  private func tick() {
    guard let current = detector else { return }
    let (changed, report) = current.tick(now: now())
    if changed { emit("NavisMotionState", stateBody(current)) }
    guard let report else { return }
    var body: [String: Any] = [
      "state": report.state.rawValue,
      "maxVariation": report.maxVariation,
      "samples": report.samples,
      "mode": "coremotion",
    ]
    if let seconds = report.secondsSinceMovement { body["secondsSinceMovement"] = seconds }
    emit("NavisMotionReport", body)
  }

  private func stateBody(_ current: MotionDetector) -> [String: Any] {
    var body: [String: Any] = ["state": current.state.rawValue]
    if let seconds = current.secondsSinceMovement(now: now()) { body["secondsSinceMovement"] = seconds }
    return body
  }

  private func emit(_ name: String, _ body: [String: Any]) {
    if hasListeners { sendEvent(withName: name, body: body) }
  }

  private func now() -> Double { ProcessInfo.processInfo.systemUptime }

  private static func readTuning(_ config: NSDictionary) -> MotionTuning? {
    func value(_ key: String) -> Double? { (config[key] as? NSNumber)?.doubleValue }
    guard let threshold = value("threshold"), let maxStep = value("maxStep"),
      let gravitySeconds = value("gravitySeconds"), let confirmSeconds = value("confirmSeconds"),
      let activeSamples = value("activeSamples"), let orientationDegrees = value("orientationDegrees"),
      let stillAfterSeconds = value("stillAfterSeconds"), let silenceSeconds = value("silenceSeconds"),
      let reportSeconds = value("reportSeconds")
    else { return nil }
    return MotionTuning(
      threshold: threshold,
      maxStep: maxStep,
      gravitySeconds: gravitySeconds,
      confirmSeconds: confirmSeconds,
      activeSamples: Int(activeSamples),
      orientationDegrees: orientationDegrees,
      stillAfterSeconds: stillAfterSeconds,
      silenceSeconds: silenceSeconds,
      reportSeconds: reportSeconds
    )
  }
}
