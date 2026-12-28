// Runs ios/NavisField/NavisMotionDetector.swift over every series in series/, with
// the values of src/lib/motion/motion-tuning.json. Started by run.sh; exits 1 on a mismatch.
// MotionDetectorCheck.kt does the same for Android, line for line.
import Foundation

func readTuning(_ path: String) -> MotionTuning {
  let text = try! String(contentsOfFile: path, encoding: .utf8)
  func value(_ key: String) -> Double {
    let pattern = try! NSRegularExpression(pattern: "\"\(key)\"\\s*:\\s*([0-9.]+)")
    guard let match = pattern.firstMatch(in: text, range: NSRange(text.startIndex..., in: text)),
      let range = Range(match.range(at: 1), in: text), let number = Double(text[range])
    else { fatalError("\(key) missing from \(path)") }
    return number
  }
  return MotionTuning(
    threshold: value("threshold"),
    maxStep: value("maxStep"),
    gravitySeconds: value("gravitySeconds"),
    confirmSeconds: value("confirmSeconds"),
    activeSamples: Int(value("activeSamples")),
    orientationDegrees: value("orientationDegrees"),
    stillAfterSeconds: value("stillAfterSeconds"),
    silenceSeconds: value("silenceSeconds"),
    reportSeconds: value("reportSeconds")
  )
}

struct Expected {
  let state: String
  let from: Double
  let to: Double
}

// Returns the problems found in one series, empty when it passes.
func check(_ path: String, _ tuning: MotionTuning) -> [String] {
  var end = 0.0
  var expected: [Expected] = []
  var samples: [[Double]] = []
  let text = try! String(contentsOfFile: path, encoding: .utf8)
  for line in text.split(separator: "\n") where !line.isEmpty {
    if line.hasPrefix("# end") {
      end = Double(line.split(separator: " ")[2])!
    } else if line.hasPrefix("# expect") {
      let parts = line.split(separator: " ")
      expected.append(Expected(state: String(parts[2]), from: Double(parts[3])!, to: Double(parts[4])!))
    } else {
      samples.append(line.split(separator: ",").map { Double($0)! })
    }
  }

  let detector = MotionDetector(tuning: tuning)
  detector.start(now: 0)
  var changes: [(Double, String)] = []
  var reports = 0
  var nextTick = 1.0
  func tickUntil(_ t: Double) {
    while nextTick <= t {
      let (changed, report) = detector.tick(now: nextTick)
      if changed { changes.append((nextTick, detector.state.rawValue)) }
      if report != nil { reports += 1 }
      nextTick += 1
    }
  }
  for s in samples {
    tickUntil(s[0] - 1e-9)
    if detector.onSample(t: s[0], x: s[1], y: s[2], z: s[3]) {
      changes.append((s[0], detector.state.rawValue))
    }
  }
  tickUntil(end)

  var problems: [String] = []
  if changes.count != expected.count {
    problems.append(
      "expected \(expected.map { $0.state }), got \(changes.map { "\($0.1)@\($0.0)" })")
  } else {
    for (want, got) in zip(expected, changes)
    where want.state != got.1 || got.0 < want.from || got.0 > want.to {
      problems.append("expected \(want.state) in [\(want.from), \(want.to)], got \(got.1)@\(got.0)")
    }
  }
  let wantReports = Int(end / tuning.reportSeconds)
  if reports != wantReports { problems.append("expected \(wantReports) diagnostic reports, got \(reports)") }
  return problems
}

let arguments = CommandLine.arguments
let tuning = readTuning(arguments[1])
let folder = arguments[2]
let files = try! FileManager.default.contentsOfDirectory(atPath: folder)
  .filter { $0.hasSuffix(".csv") }.sorted()
var failed = false
for name in files {
  let problems = check("\(folder)/\(name)", tuning)
  print("\(problems.isEmpty ? "ok  " : "FAIL") swift  \(name.replacingOccurrences(of: ".csv", with: ""))")
  for problem in problems { print("     \(problem)") }
  failed = failed || !problems.isEmpty
}
exit(failed ? 1 : 0)
