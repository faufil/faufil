import Foundation

// The Mesures du téléphone waiting on the iPhone until the server confirms
// them. The same queue as android/.../phonemeasures/PhoneMeasureQueue.kt, same file format
// and same rules: written natively, so rows exist while JavaScript is frozen; JavaScript only
// reads a batch, sends it, and confirms it.
//
// Foundation only: native-tests/phone-measures runs it on a laptop. One file, one line per
// row, oldest first: `seq<TAB>capturedAtMs<TAB>json`. A write appends; the file is rewritten
// only to drop rows (confirmed, too old, too many). The next sequence number lives in its own
// small file and survives `clear()`, so a number is never reused.
//
// Not thread-safe: the module calls it from its single serial queue only.
final class PhoneMeasureQueue {
  static let maxRowsDefault = 10_000
  static let maxAgeMsDefault: Int64 = 3 * 24 * 60 * 60 * 1000
  private static let countMargin = 500
  private static let ageMarginMs: Int64 = 60 * 60 * 1000

  struct Row: Equatable {
    let seq: Int64
    let capturedAtMs: Int64
    let json: String
  }

  private let rowsFile: URL
  private let seqFile: URL
  private let maxRows: Int
  private let maxAgeMs: Int64
  private var rows: [Row] = []
  private var nextSeq: Int64 = 0

  init(directory: URL, maxRows: Int = maxRowsDefault, maxAgeMs: Int64 = maxAgeMsDefault) {
    self.maxRows = maxRows
    self.maxAgeMs = maxAgeMs
    rowsFile = directory.appendingPathComponent("rows.tsv")
    seqFile = directory.appendingPathComponent("seq")
    try? FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
    if let text = try? String(contentsOf: seqFile, encoding: .utf8),
      let value = Int64(text.trimmingCharacters(in: .whitespacesAndNewlines))
    {
      nextSeq = value
    }
    if let text = try? String(contentsOf: rowsFile, encoding: .utf8) {
      var broken = false
      for line in text.split(separator: "\n", omittingEmptySubsequences: true) {
        if let row = Self.parse(line) { rows.append(row) } else { broken = true }
      }
      // A line cut short by a kill would glue itself to the next append: write it out clean.
      if broken || !(text.isEmpty || text.hasSuffix("\n")) { rewrite() }
    }
    if let last = rows.last, last.seq >= nextSeq { nextSeq = last.seq + 1 }
  }

  var size: Int { rows.count }

  /// Adds a row and returns its sequence number. `build` receives that number.
  @discardableResult
  func append(capturedAtMs: Int64, build: (Int64) -> String) -> Int64 {
    let seq = nextSeq
    nextSeq += 1
    try? String(nextSeq).write(to: seqFile, atomically: true, encoding: .utf8)
    // One line per row: a line break inside the JSON would split it in two.
    let row = Row(
      seq: seq, capturedAtMs: capturedAtMs,
      json: build(seq).replacingOccurrences(of: "\n", with: " "))
    rows.append(row)
    appendLine(Self.format(row))
    prune(nowMs: capturedAtMs)
    return seq
  }

  /// The oldest rows first, at most `limit`. Rows past 3 days go first, measure running or not.
  func read(limit: Int, nowMs: Int64 = PhoneMeasureQueue.nowMs()) -> [Row] {
    prune(nowMs: nowMs)
    return Array(rows.prefix(max(0, limit)))
  }

  /// The server kept every row up to `seq`: forget them.
  func confirm(_ seq: Int64) {
    guard rows.contains(where: { $0.seq <= seq }) else { return }
    rows.removeAll { $0.seq <= seq }
    rewrite()
  }

  /// Sign-out and local wipe: every row goes. The sequence number keeps counting.
  func clear() {
    rows.removeAll()
    try? FileManager.default.removeItem(at: rowsFile)
  }

  static func nowMs() -> Int64 { Int64((Date().timeIntervalSince1970 * 1000).rounded()) }

  // Oldest first, and with some margin, so that a full queue is not rewritten every minute.
  private func prune(nowMs: Int64) {
    var changed = false
    if let oldest = rows.first, oldest.capturedAtMs < nowMs - maxAgeMs {
      let cutoff = nowMs - maxAgeMs + Self.ageMarginMs
      rows.removeAll { $0.capturedAtMs < cutoff }
      changed = true
    }
    if rows.count > maxRows {
      let keep = maxRows - min(Self.countMargin, maxRows / 10)
      rows.removeFirst(rows.count - keep)
      changed = true
    }
    if changed { rewrite() }
  }

  private func appendLine(_ line: String) {
    let data = Data(line.utf8)
    // The throwing calls: the old seekToEndOfFile/write raise an Objective-C exception on a
    // full disk, which `try?` does not catch and which would end the app, tracking included.
    guard let handle = try? FileHandle(forWritingTo: rowsFile) else {
      try? data.write(to: rowsFile)
      return
    }
    defer { try? handle.close() }
    _ = try? handle.seekToEnd()
    try? handle.write(contentsOf: data)
  }

  private func rewrite() {
    let text = rows.map(Self.format).joined()
    // Atomic: written to a side file, then moved over the old one.
    try? Data(text.utf8).write(to: rowsFile, options: .atomic)
  }

  private static func format(_ row: Row) -> String {
    "\(row.seq)\t\(row.capturedAtMs)\t\(row.json)\n"
  }

  private static func parse(_ line: Substring) -> Row? {
    let parts = line.split(separator: "\t", maxSplits: 2, omittingEmptySubsequences: false)
    guard parts.count == 3, let seq = Int64(parts[0]), let capturedAt = Int64(parts[1]) else {
      return nil
    }
    return Row(seq: seq, capturedAtMs: capturedAt, json: String(parts[2]))
  }
}
