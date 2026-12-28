package com.navisfield.motion

import kotlin.math.acos
import kotlin.math.max
import kotlin.math.min
import kotlin.math.sqrt

// Does the phone move at all? The calculation behind NavisMotionModule,
// with no Android import so native-tests/motion runs it on a plain JVM. Its twin is
// ios/NavisField/NavisMotionDetector.swift: same rules, same tests, same series.
//
// Every value comes from src/lib/motion/motion-tuning.json, through `start()` in JavaScript.
// Times are seconds on a monotonic clock (the sensor's own timestamps), never JS timers.
data class MotionTuning(
  val threshold: Double,
  val maxStep: Double,
  val gravitySeconds: Double,
  val confirmSeconds: Double,
  val activeSamples: Int,
  val orientationDegrees: Double,
  val stillAfterSeconds: Double,
  val silenceSeconds: Double,
  val reportSeconds: Double,
)

enum class MotionState(val wire: String) {
  STILL("still"),
  MOVING("moving"),
  UNAVAILABLE("unavailable"),
}

// One line of the diagnostic log: the largest variation over the period, and how many
// samples came in (a hole in the measure shows as a low count).
data class MotionReport(
  val state: MotionState,
  val maxVariation: Double,
  val samples: Int,
  val secondsSinceMovement: Double?,
)

class MotionDetector(private val tuning: MotionTuning) {
  var state = MotionState.MOVING
    private set

  // Start of the stretch actually measured: `start()`, or the first sample after a hole.
  // Stillness is only ever counted from here, so a hole never reads as stillness.
  private var since = 0.0
  private var lastMovement = 0.0
  private var lastSampleAt: Double? = null
  private var gravity: DoubleArray? = null
  private var anchor: DoubleArray? = null
  private val active = ArrayDeque<Double>()
  private var reportStart = 0.0
  private var reportMax = 0.0
  private var reportSamples = 0

  fun start(now: Double) {
    since = now
    lastMovement = now
    lastSampleAt = null
    gravity = null
    anchor = null
    active.clear()
    reportStart = now
    reportMax = 0.0
    reportSamples = 0
    state = MotionState.MOVING
  }

  // One accelerometer sample, in m/s² with gravity. Returns whether the state changed.
  fun onSample(t: Double, x: Double, y: Double, z: Double): Boolean {
    val previous = lastSampleAt
    if (previous != null && t <= previous) return false
    if (state == MotionState.UNAVAILABLE || (previous != null && t - previous > tuning.silenceSeconds)) {
      restartStretch(t)
    }
    lastSampleAt = t
    reportSamples++
    val g = gravity
    if (g == null || previous == null) {
      gravity = doubleArrayOf(x, y, z)
      anchor = doubleArrayOf(x, y, z)
      return update(t)
    }
    val dx = x - g[0]
    val dy = y - g[1]
    val dz = z - g[2]
    val deviation = sqrt(dx * dx + dy * dy + dz * dz)
    reportMax = max(reportMax, deviation)
    // The gravity estimate follows slowly, and a shock moves it by `maxStep` at most.
    val dt = min(t - previous, 1.0)
    val alpha = dt / (tuning.gravitySeconds + dt)
    val scale = if (deviation > tuning.maxStep) tuning.maxStep / deviation else 1.0
    g[0] += alpha * dx * scale
    g[1] += alpha * dy * scale
    g[2] += alpha * dz * scale

    if (deviation > tuning.threshold) active.addLast(t)
    while (active.isNotEmpty() && active.first() < t - tuning.confirmSeconds) active.removeFirst()
    val shaken = active.size >= tuning.activeSamples
    val turned = angleDegrees(g, anchor!!) > tuning.orientationDegrees
    if (shaken || turned) {
      lastMovement = t
      anchor = g.copyOf()
    }
    return update(t)
  }

  // Called on a timer: notices silence and the passing minute. Returns whether the state
  // changed, and the diagnostic report when one is due.
  fun tick(now: Double): Pair<Boolean, MotionReport?> {
    val changed = update(now)
    if (now - reportStart < tuning.reportSeconds) return Pair(changed, null)
    val report = MotionReport(state, reportMax, reportSamples, secondsSinceMovement(now))
    reportStart = now
    reportMax = 0.0
    reportSamples = 0
    return Pair(changed, report)
  }

  // Re-reads the state at `now` without waiting for the next sample or tick, for a read.
  fun refresh(now: Double): Boolean = update(now)

  fun secondsSinceMovement(now: Double): Double? =
    if (state == MotionState.UNAVAILABLE) null else max(0.0, now - max(lastMovement, since))

  private fun restartStretch(t: Double) {
    since = t
    lastMovement = t
    gravity = null
    anchor = null
    active.clear()
  }

  private fun update(now: Double): Boolean {
    val next = evaluate(now)
    if (next == state) return false
    state = next
    return true
  }

  // A hole shorter than `silenceSeconds` still counts as measured: it absorbs the batches
  // Android hands over every few seconds, screen off.
  private fun evaluate(now: Double): MotionState {
    val heardAt = lastSampleAt ?: since
    if (now - heardAt > tuning.silenceSeconds) return MotionState.UNAVAILABLE
    return if (now - max(lastMovement, since) >= tuning.stillAfterSeconds) MotionState.STILL
    else MotionState.MOVING
  }

  private fun angleDegrees(a: DoubleArray, b: DoubleArray): Double {
    val na = sqrt(a[0] * a[0] + a[1] * a[1] + a[2] * a[2])
    val nb = sqrt(b[0] * b[0] + b[1] * b[1] + b[2] * b[2])
    if (na == 0.0 || nb == 0.0) return 0.0
    val cos = (a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) / (na * nb)
    return Math.toDegrees(acos(cos.coerceIn(-1.0, 1.0)))
  }
}
