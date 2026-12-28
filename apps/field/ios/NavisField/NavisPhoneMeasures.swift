import CoreTelephony
import Foundation
import Network
import React
import UIKit

// The Mesures du téléphone on the iPhone, the counterpart of
// android/.../NavisPhoneMeasuresModule.kt with the same methods. Writes one row a minute, and
// one at each change of network, charge, Low Power Mode, foreground or Sortie en solo, into a
// queue on the phone (PhoneMeasureQueue.swift). src/lib/phone-measures is the only caller: it
// starts and stops the measure, and sends the rows when JavaScript runs. NavisPhoneMeasures.m
// exports it to React Native.
//
// What iOS does not give, left out of the row: the signal strength, the screen state and the
// reason of the last exit. The battery comes rounded to 5 % from iOS 17. When iOS suspends the
// app nothing runs, so there is no row, which is expected.
//
// No wake-up, no background mode and no permission are added: the minute timer stops while
// the app is suspended, and nothing here needs an Info.plist entry.
//
// Both clocks count from the first row of this launch, not from boot: Apple's reason 35F9.1
// (PrivacyInfo.xcprivacy) lets elapsed time between events in the app leave the phone, not
// the boot time. The server only compares two rows of the same launch, so nothing is lost.
// `uptimeMs` keeps counting while the phone sleeps, `awakeUptimeMs` does not.
@objc(NavisPhoneMeasures)
final class NavisPhoneMeasures: NSObject, RCTInvalidating {
  private let recorder = PhoneMeasuresRecorder.shared

  @objc static func requiresMainQueueSetup() -> Bool { false }

  @objc var methodQueue: DispatchQueue { recorder.queue }

  @objc(start:resolver:rejecter:)
  func start(
    _ config: NSDictionary,
    resolver resolve: RCTPromiseResolveBlock,
    rejecter reject: RCTPromiseRejectBlock
  ) {
    guard let operationId = config["operationId"] as? String else {
      resolve(false)
      return
    }
    // Absent from a start that does not know (the headless task on Android): keep what was set.
    let solo = (config["soloOutingActive"] as? NSNumber)?.boolValue
    recorder.start(
      operationId: operationId, appVersion: config["appVersion"] as? String, soloOutingActive: solo)
    resolve(true)
  }

  @objc(stop:rejecter:)
  func stop(_ resolve: RCTPromiseResolveBlock, rejecter reject: RCTPromiseRejectBlock) {
    recorder.end()
    resolve(nil)
  }

  @objc(setSoloOuting:resolver:rejecter:)
  func setSoloOuting(
    _ active: Bool, resolver resolve: RCTPromiseResolveBlock, rejecter reject: RCTPromiseRejectBlock
  ) {
    recorder.setSoloOuting(active)
    resolve(nil)
  }

  /// The oldest rows, at most `limit`: each its number and its JSON text.
  @objc(read:resolver:rejecter:)
  func read(
    _ limit: Double, resolver resolve: RCTPromiseResolveBlock, rejecter reject: RCTPromiseRejectBlock
  ) {
    resolve(recorder.read(limit: Int(limit)).map { ["seq": Double($0.seq), "json": $0.json] })
  }

  /// The server confirmed every row up to `seq`.
  @objc(confirm:resolver:rejecter:)
  func confirm(
    _ seq: Double, resolver resolve: RCTPromiseResolveBlock, rejecter reject: RCTPromiseRejectBlock
  ) {
    recorder.confirm(Int64(seq))
    resolve(nil)
  }

  /// Sign-out and local wipe: stop, and drop every row.
  @objc(clear:rejecter:)
  func clear(_ resolve: RCTPromiseResolveBlock, rejecter reject: RCTPromiseRejectBlock) {
    recorder.end()
    recorder.clear()
    resolve(nil)
  }

  // The recorder keeps running for the next instance; only the measure stops, as on Android.
  // On the worker, whatever thread React Native calls this from.
  func invalidate() {
    let recorder = recorder
    recorder.queue.async { recorder.end() }
  }
}

// The worker and the queue belong to the process, not to the module instance: after a React
// reload the new module must not open a second queue on the same file. Everything below runs
// on `queue` (the module's method queue), except the UIKit reads, which hop to the main
// thread and come back.
final class PhoneMeasuresRecorder {
  static let shared = PhoneMeasuresRecorder()

  private static let minuteSeconds = 60.0
  private static let foregroundSettleSeconds = 1.0
  private static let changeFields = [
    "transport", "networkType", "isCharging", "powerSaver", "appState", "soloOutingActive",
  ]
  // One per process: a new one after the app is killed and started again.
  private static let launchId = UUID().uuidString
  // Read at the first row (a static let is lazy), then kept for the whole launch.
  private static let launchContinuousNs = clock_gettime_nsec_np(CLOCK_MONOTONIC_RAW_APPROX)
  private static let launchAwakeNs = clock_gettime_nsec_np(CLOCK_UPTIME_RAW_APPROX)

  let queue = DispatchQueue(label: "faufil.phone-measures")

  private lazy var store = PhoneMeasureQueue(directory: Self.directory())
  private let telephony = CTTelephonyNetworkInfo()
  private var running = false
  private var operationId = ""
  private var appVersion: String?
  private var soloOutingActive = false
  private var lastChangeKey: String?
  private var timer: DispatchSourceTimer?
  private var pathMonitor: NWPathMonitor?
  private var path: NWPath?
  private var observers: [NSObjectProtocol] = []
  // What UIKit gives on the main thread only, read again before each row.
  private var device = DeviceState()
  // No row before UIKit was read once: a row without battery or foreground is not worth it.
  private var hasReadDevice = false

  private struct DeviceState {
    var batteryLevel: Int?
    var isCharging: Bool?
    var foreground: Bool?
  }

  private init() {}

  func start(operationId nextOperation: String, appVersion: String?, soloOutingActive: Bool?) {
    self.appVersion = appVersion
    if let soloOutingActive { self.soloOutingActive = soloOutingActive }
    if running && nextOperation == operationId { return }
    operationId = nextOperation
    if !running { begin() }
    refresh(force: true)
  }

  func setSoloOuting(_ active: Bool) {
    guard soloOutingActive != active else { return }
    soloOutingActive = active
    if running { write(force: false) }
  }

  func read(limit: Int) -> [PhoneMeasureQueue.Row] { store.read(limit: limit) }

  func confirm(_ seq: Int64) { store.confirm(seq) }

  func clear() { store.clear() }

  func end() {
    guard running else { return }
    running = false
    timer?.cancel()
    timer = nil
    pathMonitor?.cancel()
    pathMonitor = nil
    path = nil
    observers.forEach(NotificationCenter.default.removeObserver)
    observers = []
    // Battery monitoring stays on: the location SDK may read the battery too.
  }

  private func begin() {
    running = true
    lastChangeKey = nil
    hasReadDevice = false

    let monitor = NWPathMonitor()
    monitor.pathUpdateHandler = { [weak self] path in
      guard let self, self.running else { return }
      self.path = path
      self.write(force: false)
    }
    monitor.start(queue: queue)
    pathMonitor = monitor

    let center = NotificationCenter.default
    let onWorker: [Notification.Name] = [
      .CTServiceRadioAccessTechnologyDidChange, .NSProcessInfoPowerStateDidChange,
    ]
    for name in onWorker {
      observers.append(
        center.addObserver(forName: name, object: nil, queue: nil) { [weak self] _ in
          self?.queue.async { self?.write(force: false) }
        })
    }
    // A new level alone writes no row (not a change field): it only keeps the next one current.
    let battery: [Notification.Name] = [
      UIDevice.batteryStateDidChangeNotification, UIDevice.batteryLevelDidChangeNotification,
    ]
    for name in battery {
      observers.append(
        center.addObserver(forName: name, object: nil, queue: nil) { [weak self] _ in
          self?.queue.async { self?.refresh(force: false) }
        })
    }
    // The foreground changes once the app has settled: read it a moment later.
    let foreground: [Notification.Name] = [
      UIApplication.didEnterBackgroundNotification, UIApplication.didBecomeActiveNotification,
    ]
    for name in foreground {
      observers.append(
        center.addObserver(forName: name, object: nil, queue: nil) { [weak self] _ in
          self?.queue.asyncAfter(deadline: .now() + Self.foregroundSettleSeconds) {
            self?.refresh(force: false)
          }
        })
    }

    // DispatchTime does not count while the phone sleeps or the app is suspended: no wake-up.
    let source = DispatchSource.makeTimerSource(queue: queue)
    source.schedule(
      deadline: .now() + Self.minuteSeconds, repeating: Self.minuteSeconds, leeway: .seconds(5))
    source.setEventHandler { [weak self] in self?.refresh(force: true) }
    source.resume()
    timer = source
  }

  // Reads UIKit on the main thread, then writes on the worker.
  private func refresh(force: Bool) {
    guard running else { return }
    DispatchQueue.main.async { [weak self] in
      let state = Self.readDevice()
      self?.queue.async {
        guard let self else { return }
        self.device = state
        self.hasReadDevice = true
        self.write(force: force)
      }
    }
  }

  private static func readDevice() -> DeviceState {
    let current = UIDevice.current
    current.isBatteryMonitoringEnabled = true
    let level = current.batteryLevel
    let state = current.batteryState
    return DeviceState(
      batteryLevel: level >= 0 ? Int((level * 100).rounded()) : nil,
      isCharging: state == .unknown ? nil : state == .charging || state == .full,
      foreground: UIApplication.shared.applicationState != .background)
  }

  // `force`: the minute row and the first one. Otherwise a row is written only when
  // something it tracks changed, since the system repeats some of these events.
  private func write(force: Bool) {
    guard running, hasReadDevice else { return }
    let row = makeRow()
    let key = Self.changeFields.map { row[$0].map { "\($0)" } ?? "" }.joined(separator: "|")
    if !force && key == lastChangeKey { return }
    lastChangeKey = key
    let now = PhoneMeasureQueue.nowMs()
    store.append(capturedAtMs: now) { seq in
      var full = row
      full["seq"] = seq
      full["capturedAt"] = now
      guard let data = try? JSONSerialization.data(withJSONObject: full),
        let text = String(data: data, encoding: .utf8)
      else { return "{}" }
      return text
    }
  }

  private func makeRow() -> [String: Any] {
    var row: [String: Any] = [
      "operationId": operationId,
      "launchId": Self.launchId,
      "uptimeMs": Self.sinceLaunchMs(CLOCK_MONOTONIC_RAW_APPROX, Self.launchContinuousNs),
      "awakeUptimeMs": Self.sinceLaunchMs(CLOCK_UPTIME_RAW_APPROX, Self.launchAwakeNs),
      "osVersion": "iOS \(Self.osVersion)",
      "soloOutingActive": soloOutingActive,
      "powerSaver": ProcessInfo.processInfo.isLowPowerModeEnabled,
    ]
    if let transport = transport() { row["transport"] = transport }
    if let appVersion { row["appVersion"] = appVersion }
    if let type = radioTechnology() { row["networkType"] = type }
    if let level = device.batteryLevel { row["batteryLevel"] = level }
    if let charging = device.isCharging { row["isCharging"] = charging }
    if let foreground = device.foreground { row["appState"] = foreground ? "foreground" : "background" }
    return row
  }

  /// `wifi`, `cellular`, `ethernet`, `other` or `none`, for the network in use. Nil until the
  /// monitor gave its first path: a `none` there would read as a phone without network.
  private func transport() -> String? {
    guard let path else { return nil }
    guard path.status == .satisfied else { return "none" }
    if path.usesInterfaceType(.wifi) { return "wifi" }
    if path.usesInterfaceType(.cellular) { return "cellular" }
    if path.usesInterfaceType(.wiredEthernet) { return "ethernet" }
    return "other"
  }

  // The technology of the line that carries data, e.g. `CTRadioAccessTechnologyLTE`; never
  // the carrier, which is deliberately left out. src/lib/phone-measures/network.ts reads it.
  private func radioTechnology() -> String? {
    guard let technologies = telephony.serviceCurrentRadioAccessTechnology else { return nil }
    if let data = telephony.dataServiceIdentifier, let technology = technologies[data] {
      return technology
    }
    return technologies.count == 1 ? technologies.values.first : nil
  }

  private static func sinceLaunchMs(_ clock: clockid_t, _ launch: UInt64) -> Int64 {
    let now = clock_gettime_nsec_np(clock)
    return now > launch ? Int64((now - launch) / 1_000_000) : 0
  }

  private static let osVersion: String = {
    let version = ProcessInfo.processInfo.operatingSystemVersion
    return "\(version.majorVersion).\(version.minorVersion).\(version.patchVersion)"
  }()

  // Application Support, out of the backup: these rows are worth nothing on another phone.
  private static func directory() -> URL {
    let base =
      FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask).first
      ?? FileManager.default.temporaryDirectory
    var url = base.appendingPathComponent("phone-measures", isDirectory: true)
    try? FileManager.default.createDirectory(at: url, withIntermediateDirectories: true)
    var values = URLResourceValues()
    values.isExcludedFromBackup = true
    try? url.setResourceValues(values)
    return url
  }
}
