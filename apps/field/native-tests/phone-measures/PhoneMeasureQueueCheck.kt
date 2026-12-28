// Checks android/.../phonemeasures/PhoneMeasureQueue.kt on a laptop: the two caps,
// the confirmation, and the reload after the app is killed. Started by run.sh; exits 1 on a
// failure.
import com.navisfield.phonemeasures.PhoneMeasureQueue
import java.io.File
import java.nio.file.Files
import kotlin.system.exitProcess

const val MINUTE = 60_000L
const val DAY = 24 * 60 * MINUTE

// The test rows sit near the epoch: reading at this "now" keeps them all.
const val EARLY = 0L

val failures = mutableListOf<String>()

fun expect(name: String, condition: Boolean, detail: () -> String = { "" }) {
  if (condition) println("ok   $name") else {
    println("FAIL $name ${detail()}")
    failures.add(name)
  }
}

fun dir(): File = Files.createTempDirectory("phone-measures").toFile()

fun json(seq: Long) = "{\"seq\":$seq}"

fun main() {
  run {
    val queue = PhoneMeasureQueue(dir(), maxRows = 100)
    val seqs = (0 until 250).map { queue.append(it * MINUTE, ::json) }
    expect("numbers follow each other", seqs == (0L until 250L).toList())
    expect("never more than maxRows rows", queue.size <= 100) { "size=${queue.size}" }
    expect("the oldest rows go first", queue.read(1, EARLY).first().seq > 150) {
      "first=${queue.read(1, EARLY).first().seq}"
    }
    expect("the newest row stays", queue.read(1000, EARLY).last().seq == 249L)
  }

  run {
    val queue = PhoneMeasureQueue(dir())
    val start = 10 * DAY
    queue.append(start, ::json)
    queue.append(start + MINUTE, ::json)
    queue.append(start + 3 * DAY + 2 * MINUTE, ::json)
    val left = queue.read(10, start + 3 * DAY + 2 * MINUTE).map { it.seq }
    expect("rows older than 3 days go", left == listOf(2L)) { "left=$left" }
    // Measure stopped, nothing appended: a read alone still drops what is past 3 days.
    val later = queue.read(10, start + 6 * DAY + 3 * MINUTE)
    expect("a read drops rows past 3 days too", later.isEmpty()) { "left=${later.map { it.seq }}" }
  }

  run {
    val directory = dir()
    val queue = PhoneMeasureQueue(directory)
    repeat(10) { queue.append(it * MINUTE, ::json) }
    queue.confirm(6)
    expect("a confirmation drops every row up to it", queue.read(10, EARLY).map { it.seq } == listOf(7L, 8L, 9L))
    queue.confirm(3)
    expect("an old confirmation changes nothing", queue.size == 3)

    // The app is killed, then started again: the rows and the numbering survive.
    val reloaded = PhoneMeasureQueue(directory)
    expect("unconfirmed rows survive a restart", reloaded.read(10, EARLY).map { it.seq } == listOf(7L, 8L, 9L))
    expect("the json survives a restart", reloaded.read(1, EARLY).first().json == json(7))
    expect("numbering goes on after a restart", reloaded.append(11 * MINUTE, ::json) == 10L)
  }

  run {
    val directory = dir()
    val queue = PhoneMeasureQueue(directory)
    repeat(5) { queue.append(it * MINUTE, ::json) }
    // Nothing confirmed (no network): the same rows are read again, none lost.
    val first = queue.read(3, EARLY).map { it.seq }
    val second = queue.read(3, EARLY).map { it.seq }
    expect("an unconfirmed batch is read again", first == second && first == listOf(0L, 1L, 2L))
    queue.clear()
    expect("clear drops every row", queue.size == 0 && PhoneMeasureQueue(directory).size == 0)
    expect("clear never reuses a number", queue.append(0, ::json) == 5L)
  }

  run {
    val directory = dir()
    File(directory, "rows.tsv").writeText("3\t100\t{\"a\":1}\nbroken\n4\t200\t{\"b\":2}\n5\t30")
    val queue = PhoneMeasureQueue(directory)
    expect("a broken line is skipped", queue.read(10, EARLY).map { it.seq } == listOf(3L, 4L))
    expect("numbering starts after the last row read", queue.append(300, ::json) == 5L)
    expect("a row written after a cut line reads back", PhoneMeasureQueue(directory).read(10, EARLY).map { it.seq } == listOf(3L, 4L, 5L))
    val line = queue.read(10, EARLY).last().json
    expect("a line break in the json stays on one line", queue.append(400) { "{\n}" }.let {
      PhoneMeasureQueue(directory).read(10, EARLY).last().json == "{ }"
    }) { line }
  }

  if (failures.isNotEmpty()) exitProcess(1)
}
