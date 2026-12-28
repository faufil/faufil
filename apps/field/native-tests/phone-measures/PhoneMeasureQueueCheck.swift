// Checks ios/NavisField/PhoneMeasureQueue.swift on a laptop, with the same cases as
// PhoneMeasureQueueCheck.kt: the two caps, the confirmation, and the reload after the app is
// killed. Started by run.sh; exits 1 on a failure.
import Foundation

let minute: Int64 = 60_000
let day: Int64 = 24 * 60 * minute

// The test rows sit near the epoch: reading at this "now" keeps them all.
let early: Int64 = 0

var failures: [String] = []

func expect(_ name: String, _ condition: Bool, _ detail: @autoclosure () -> String = "") {
  if condition {
    print("ok   \(name)")
  } else {
    print("FAIL \(name) \(detail())")
    failures.append(name)
  }
}

func dir() -> URL {
  let url = FileManager.default.temporaryDirectory
    .appendingPathComponent("phone-measures-\(UUID().uuidString)")
  try! FileManager.default.createDirectory(at: url, withIntermediateDirectories: true)
  return url
}

func json(_ seq: Int64) -> String { "{\"seq\":\(seq)}" }

do {
  let queue = PhoneMeasureQueue(directory: dir(), maxRows: 100)
  let seqs = (0..<250).map { queue.append(capturedAtMs: Int64($0) * minute, build: json) }
  expect("numbers follow each other", seqs == Array(0..<250))
  expect("never more than maxRows rows", queue.size <= 100, "size=\(queue.size)")
  let first = queue.read(limit: 1, nowMs: early).first?.seq ?? -1
  expect("the oldest rows go first", first > 150, "first=\(first)")
  expect("the newest row stays", queue.read(limit: 1000, nowMs: early).last?.seq == 249)
}

do {
  let queue = PhoneMeasureQueue(directory: dir())
  let start = 10 * day
  queue.append(capturedAtMs: start, build: json)
  queue.append(capturedAtMs: start + minute, build: json)
  queue.append(capturedAtMs: start + 3 * day + 2 * minute, build: json)
  let left = queue.read(limit: 10, nowMs: start + 3 * day + 2 * minute).map(\.seq)
  expect("rows older than 3 days go", left == [2], "left=\(left)")
  // Measure stopped, nothing appended: a read alone still drops what is past 3 days.
  let later = queue.read(limit: 10, nowMs: start + 6 * day + 3 * minute)
  expect("a read drops rows past 3 days too", later.isEmpty, "left=\(later.map(\.seq))")
}

do {
  let directory = dir()
  let queue = PhoneMeasureQueue(directory: directory)
  for i in 0..<10 { queue.append(capturedAtMs: Int64(i) * minute, build: json) }
  queue.confirm(6)
  expect(
    "a confirmation drops every row up to it",
    queue.read(limit: 10, nowMs: early).map(\.seq) == [7, 8, 9])
  queue.confirm(3)
  expect("an old confirmation changes nothing", queue.size == 3)

  // The app is killed, then started again: the rows and the numbering survive.
  let reloaded = PhoneMeasureQueue(directory: directory)
  expect(
    "unconfirmed rows survive a restart",
    reloaded.read(limit: 10, nowMs: early).map(\.seq) == [7, 8, 9])
  expect("the json survives a restart", reloaded.read(limit: 1, nowMs: early).first?.json == json(7))
  expect(
    "numbering goes on after a restart",
    reloaded.append(capturedAtMs: 11 * minute, build: json) == 10)
}

do {
  let directory = dir()
  let queue = PhoneMeasureQueue(directory: directory)
  for i in 0..<5 { queue.append(capturedAtMs: Int64(i) * minute, build: json) }
  // Nothing confirmed (no network): the same rows are read again, none lost.
  let first = queue.read(limit: 3, nowMs: early).map(\.seq)
  let second = queue.read(limit: 3, nowMs: early).map(\.seq)
  expect("an unconfirmed batch is read again", first == second && first == [0, 1, 2])
  queue.clear()
  expect(
    "clear drops every row",
    queue.size == 0 && PhoneMeasureQueue(directory: directory).size == 0)
  expect("clear never reuses a number", queue.append(capturedAtMs: 0, build: json) == 5)
}

do {
  let directory = dir()
  try! "3\t100\t{\"a\":1}\nbroken\n4\t200\t{\"b\":2}\n5\t30".write(
    to: directory.appendingPathComponent("rows.tsv"), atomically: true, encoding: .utf8)
  let queue = PhoneMeasureQueue(directory: directory)
  expect("a broken line is skipped", queue.read(limit: 10, nowMs: early).map(\.seq) == [3, 4])
  expect("numbering starts after the last row read", queue.append(capturedAtMs: 300, build: json) == 5)
  expect(
    "a row written after a cut line reads back",
    PhoneMeasureQueue(directory: directory).read(limit: 10, nowMs: early).map(\.seq) == [3, 4, 5])
  queue.append(capturedAtMs: 400) { _ in "{\n}" }
  expect(
    "a line break in the json stays on one line",
    PhoneMeasureQueue(directory: directory).read(limit: 10, nowMs: early).last?.json == "{ }")
}

if !failures.isEmpty { exit(1) }
