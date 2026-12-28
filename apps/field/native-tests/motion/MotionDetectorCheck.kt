// Runs android/.../motion/MotionDetector.kt over every series in series/, with the
// values of src/lib/motion/motion-tuning.json. Started by run.sh; exits 1 on a mismatch.
// MotionDetectorCheck.swift does the same for the iPhone, line for line.
import com.navisfield.motion.MotionDetector
import com.navisfield.motion.MotionTuning
import java.io.File
import kotlin.system.exitProcess

fun readTuning(file: File): MotionTuning {
  val text = file.readText()
  fun value(key: String): Double =
    Regex("\"$key\"\\s*:\\s*([0-9.]+)").find(text)?.groupValues?.get(1)?.toDouble()
      ?: error("$key missing from ${file.name}")
  return MotionTuning(
    threshold = value("threshold"),
    maxStep = value("maxStep"),
    gravitySeconds = value("gravitySeconds"),
    confirmSeconds = value("confirmSeconds"),
    activeSamples = value("activeSamples").toInt(),
    orientationDegrees = value("orientationDegrees"),
    stillAfterSeconds = value("stillAfterSeconds"),
    silenceSeconds = value("silenceSeconds"),
    reportSeconds = value("reportSeconds"),
  )
}

data class Expected(val state: String, val from: Double, val to: Double)

// Returns the problems found in one series, empty when it passes.
fun check(file: File, tuning: MotionTuning): List<String> {
  var end = 0.0
  val expected = mutableListOf<Expected>()
  val samples = mutableListOf<DoubleArray>()
  file.readLines().filter { it.isNotBlank() }.forEach { line ->
    val parts = line.removePrefix("# ").split(if (line.startsWith("#")) " " else ",")
    when {
      line.startsWith("# end") -> end = parts[1].toDouble()
      line.startsWith("# expect") -> expected += Expected(parts[1], parts[2].toDouble(), parts[3].toDouble())
      else -> samples += parts.map { it.toDouble() }.toDoubleArray()
    }
  }

  val detector = MotionDetector(tuning)
  detector.start(0.0)
  val changes = mutableListOf<Pair<Double, String>>()
  var reports = 0
  var nextTick = 1.0
  fun tickUntil(t: Double) {
    while (nextTick <= t) {
      val (changed, report) = detector.tick(nextTick)
      if (changed) changes += nextTick to detector.state.wire
      if (report != null) reports++
      nextTick += 1.0
    }
  }
  for (s in samples) {
    tickUntil(s[0] - 1e-9)
    if (detector.onSample(s[0], s[1], s[2], s[3])) changes += s[0] to detector.state.wire
  }
  tickUntil(end)

  val problems = mutableListOf<String>()
  if (changes.size != expected.size) {
    problems += "expected ${expected.map { it.state }}, got ${changes.map { "${it.second}@${it.first}" }}"
  } else {
    expected.zip(changes).forEach { (want, got) ->
      if (want.state != got.second || got.first < want.from || got.first > want.to) {
        problems += "expected ${want.state} in [${want.from}, ${want.to}], got ${got.second}@${got.first}"
      }
    }
  }
  val wantReports = (end / tuning.reportSeconds).toInt()
  if (reports != wantReports) problems += "expected $wantReports diagnostic reports, got $reports"
  return problems
}

fun main(args: Array<String>) {
  val tuning = readTuning(File(args[0]))
  val files = File(args[1]).listFiles { f -> f.name.endsWith(".csv") }!!.sortedBy { it.name }
  var failed = false
  for (file in files) {
    val problems = check(file, tuning)
    println("${if (problems.isEmpty()) "ok  " else "FAIL"} kotlin ${file.nameWithoutExtension}")
    problems.forEach { println("     $it") }
    failed = failed || problems.isNotEmpty()
  }
  if (failed) exitProcess(1)
}
