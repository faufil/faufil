package com.navisfield.phonemeasures

import java.io.File

// The Mesures du téléphone waiting on the phone until the server confirms
// them. Written natively, so lines exist even while JavaScript is frozen; JavaScript only
// reads a batch, sends it, and confirms it.
//
// Plain Kotlin and java.io, no Android: native-tests/phone-measures runs it on a laptop.
// One file, one line per row, oldest first: `seq<TAB>capturedAtMs<TAB>json`. A write appends;
// the file is rewritten only to drop rows (confirmed, too old, too many). The next sequence
// number lives in its own small file and survives `clear()`, so a number is never reused.
//
// Not thread-safe: the module calls it from its single worker thread only.
class PhoneMeasureQueue(
  directory: File,
  private val maxRows: Int = MAX_ROWS,
  private val maxAgeMs: Long = MAX_AGE_MS,
) {
  private val rowsFile = File(directory, "rows.tsv")
  private val seqFile = File(directory, "seq")
  private val rows = ArrayDeque<Row>()
  private var nextSeq = 0L

  data class Row(val seq: Long, val capturedAtMs: Long, val json: String)

  init {
    directory.mkdirs()
    nextSeq = seqFile.takeIf { it.exists() }?.readText()?.trim()?.toLongOrNull() ?: 0L
    if (rowsFile.exists()) {
      var broken = false
      rowsFile.forEachLine { line -> parse(line)?.let { rows.addLast(it) } ?: run { broken = true } }
      // A line cut short by a kill would glue itself to the next append: write it out clean.
      if (broken || !rowsFile.readText().endsWith('\n')) rewrite()
    }
    rows.lastOrNull()?.let { if (it.seq >= nextSeq) nextSeq = it.seq + 1 }
  }

  val size: Int
    get() = rows.size

  /** Adds a row and returns its sequence number. `build` receives that number. */
  fun append(capturedAtMs: Long, build: (seq: Long) -> String): Long {
    val seq = nextSeq++
    seqFile.writeText(nextSeq.toString())
    // One line per row: a line break inside the JSON would split it in two.
    val row = Row(seq, capturedAtMs, build(seq).replace('\n', ' '))
    rows.addLast(row)
    rowsFile.appendText(format(row))
    prune(capturedAtMs)
    return seq
  }

  /** The oldest rows first, at most `limit`. Rows past 3 days go first, measure running or not. */
  fun read(limit: Int, nowMs: Long = System.currentTimeMillis()): List<Row> {
    prune(nowMs)
    return rows.take(limit)
  }

  /** The server kept every row up to `seq`: forget them. */
  fun confirm(seq: Long) {
    if (rows.none { it.seq <= seq }) return
    rows.removeAll { it.seq <= seq }
    rewrite()
  }

  /** Sign-out and local wipe: every row goes. The sequence number keeps counting. */
  fun clear() {
    rows.clear()
    rowsFile.delete()
  }

  // Oldest first, and with some margin, so that a full queue is not rewritten every minute.
  private fun prune(nowMs: Long) {
    var changed = false
    val oldest = rows.firstOrNull()
    if (oldest != null && oldest.capturedAtMs < nowMs - maxAgeMs) {
      val cutoff = nowMs - maxAgeMs + AGE_MARGIN_MS
      rows.removeAll { it.capturedAtMs < cutoff }
      changed = true
    }
    if (rows.size > maxRows) {
      val keep = maxRows - minOf(COUNT_MARGIN, maxRows / 10)
      while (rows.size > keep) rows.removeFirst()
      changed = true
    }
    if (changed) rewrite()
  }

  private fun rewrite() {
    val temporary = File(rowsFile.parentFile, "rows.tsv.tmp")
    temporary.bufferedWriter().use { writer -> rows.forEach { writer.write(format(it)) } }
    if (!temporary.renameTo(rowsFile)) {
      rowsFile.delete()
      temporary.renameTo(rowsFile)
    }
  }

  private fun format(row: Row) = "${row.seq}\t${row.capturedAtMs}\t${row.json}\n"

  private fun parse(line: String): Row? {
    val parts = line.split('\t', limit = 3)
    if (parts.size != 3) return null
    val seq = parts[0].toLongOrNull() ?: return null
    val capturedAt = parts[1].toLongOrNull() ?: return null
    return Row(seq, capturedAt, parts[2])
  }

  companion object {
    const val MAX_ROWS = 10_000
    const val MAX_AGE_MS = 3L * 24 * 60 * 60 * 1000
    private const val COUNT_MARGIN = 500
    private const val AGE_MARGIN_MS = 60L * 60 * 1000
  }
}
