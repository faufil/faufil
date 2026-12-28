package com.navisfield

import android.content.Context
import android.hardware.Sensor
import android.hardware.SensorEvent
import android.hardware.SensorEventListener
import android.hardware.SensorManager
import android.os.Handler
import android.os.HandlerThread
import android.os.PowerManager
import android.os.SystemClock
import com.facebook.react.ReactPackage
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.bridge.ReadableMap
import com.facebook.react.bridge.WritableMap
import com.facebook.react.modules.core.DeviceEventManagerModule
import com.facebook.react.uimanager.ViewManager
import com.navisfield.motion.MotionDetector
import com.navisfield.motion.MotionReport
import com.navisfield.motion.MotionState
import com.navisfield.motion.MotionTuning
import kotlin.math.abs

// Reads the accelerometer during a Sortie en solo and says whether the
// phone moves (motion/MotionDetector.kt). src/lib/motion/index.ts is the only caller.
//
// Screen off, a plain accelerometer stops with the processor. Two ways out, in this order:
// - the "wake-up" accelerometer, with hardware batching: the sensor fills its own buffer and
//   wakes the processor at most every BATCH_LATENCY_US to hand it over. Cheapest.
// - otherwise, the plain one and a partial wake lock held for as long as the measure runs.
// `start()` resolves with the mode it took, and JavaScript writes it in the diagnostic log.
//
// Everything (calls, sensor, timer, detector) runs on one HandlerThread, off the main thread
// and off the location SDK's own threads.
class NavisMotionModule(context: ReactApplicationContext) : ReactContextBaseJavaModule(context),
  SensorEventListener {
  override fun getName() = "NavisMotion"

  // One worker for the module's whole life: start, stop, samples and timer all run on it, in
  // the order JavaScript called them, so a stop followed at once by a start cannot mix two
  // sessions. Every field below is touched on this thread only.
  private val worker by lazy { HandlerThread("NavisMotion").apply { start() } }
  private val handler by lazy { Handler(worker.looper) }
  private var detector: MotionDetector? = null
  private var wakeLock: PowerManager.WakeLock? = null
  private var mode = "off"
  // Sensor timestamps are elapsedRealtimeNanos on almost every phone; this corrects the few
  // that count from elsewhere, so the samples and the timer share one clock.
  private var clockOffset = 0.0

  private var lastTickAt = 0.0

  // `postDelayed` counts uptime, which stops in deep sleep: with the wake-up sensor the
  // processor only wakes for each batch. So each batch also runs the tick when one is due,
  // and the minute line keeps coming screen off.
  private val tick = object : Runnable {
    override fun run() {
      handler.removeCallbacks(this)
      val current = detector ?: return
      lastTickAt = now()
      val (changed, report) = current.tick(lastTickAt)
      if (changed) emitState(current)
      if (report != null) emitReport(report)
      wakeLock?.acquire(WAKE_LOCK_RENEW_MS)
      handler.postDelayed(this, TICK_MS)
    }
  }

  @ReactMethod
  fun start(config: ReadableMap, promise: Promise) {
    handler.post {
      try {
        promise.resolve(begin(config))
      } catch (error: Exception) {
        promise.reject("motion_start", error)
      }
    }
  }

  private fun begin(config: ReadableMap): String {
    if (detector != null) return mode
    val tuning = readTuning(config)
    val periodUs = (1_000_000 / config.getDouble("sampleHz")).toInt()
    val manager = sensorManager() ?: return "unavailable"
    val wakeUp = manager.getDefaultSensor(Sensor.TYPE_ACCELEROMETER, true)
    val sensor = wakeUp ?: manager.getDefaultSensor(Sensor.TYPE_ACCELEROMETER) ?: return "unavailable"
    detector = MotionDetector(tuning).also { it.start(now()) }
    lastTickAt = now()
    if (wakeUp != null) {
      mode = "wakeup"
      manager.registerListener(this, wakeUp, periodUs, BATCH_LATENCY_US, handler)
    } else {
      mode = "wakelock"
      val power = reactApplicationContext.getSystemService(Context.POWER_SERVICE) as PowerManager
      wakeLock =
        power.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "faufil:motion").apply {
          setReferenceCounted(false)
          acquire(WAKE_LOCK_RENEW_MS)
        }
      manager.registerListener(this, sensor, periodUs, handler)
    }
    handler.postDelayed(tick, TICK_MS)
    return mode
  }

  @ReactMethod
  fun stop(promise: Promise) {
    handler.post {
      end()
      promise.resolve(null)
    }
  }

  private fun end() {
    if (detector == null) return
    sensorManager()?.unregisterListener(this)
    handler.removeCallbacks(tick)
    wakeLock?.let { if (it.isHeld) it.release() }
    wakeLock = null
    detector = null
    mode = "off"
  }

  @ReactMethod
  fun getState(promise: Promise) {
    handler.post {
      val current = detector
      if (current == null) {
        promise.resolve(unavailableMap())
        return@post
      }
      if (current.refresh(now())) emitState(current)
      promise.resolve(stateMap(current))
    }
  }

  // Required by NativeEventEmitter.
  @ReactMethod fun addListener(@Suppress("UNUSED_PARAMETER") eventName: String) {}

  @ReactMethod fun removeListeners(@Suppress("UNUSED_PARAMETER") count: Double) {}

  override fun onSensorChanged(event: SensorEvent) {
    val current = detector ?: return
    val nowSeconds = now()
    var t = event.timestamp / 1e9 + clockOffset
    if (abs(nowSeconds - t) > CLOCK_DRIFT_SECONDS) {
      clockOffset += nowSeconds - t
      t = nowSeconds
    }
    if (current.onSample(t, event.values[0].toDouble(), event.values[1].toDouble(), event.values[2].toDouble())) {
      emitState(current)
    }
    if (nowSeconds - lastTickAt >= TICK_MS / 1000.0) tick.run()
  }

  override fun onAccuracyChanged(sensor: Sensor?, accuracy: Int) {}

  override fun invalidate() {
    handler.post {
      end()
      worker.quitSafely()
    }
    super.invalidate()
  }

  private fun sensorManager() =
    reactApplicationContext.getSystemService(Context.SENSOR_SERVICE) as SensorManager?

  private fun now() = SystemClock.elapsedRealtimeNanos() / 1e9

  private fun stateMap(current: MotionDetector): WritableMap =
    Arguments.createMap().apply {
      putString("state", current.state.wire)
      current.secondsSinceMovement(now())?.let { putDouble("secondsSinceMovement", it) }
    }

  private fun unavailableMap(): WritableMap =
    Arguments.createMap().apply { putString("state", MotionState.UNAVAILABLE.wire) }

  private fun emitState(current: MotionDetector) = emit("NavisMotionState", stateMap(current))

  private fun emitReport(report: MotionReport) =
    emit(
      "NavisMotionReport",
      Arguments.createMap().apply {
        putString("state", report.state.wire)
        putDouble("maxVariation", report.maxVariation)
        putInt("samples", report.samples)
        putString("mode", mode)
        report.secondsSinceMovement?.let { putDouble("secondsSinceMovement", it) }
      },
    )

  private fun emit(name: String, body: WritableMap) {
    if (!reactApplicationContext.hasActiveReactInstance()) return
    reactApplicationContext
      .getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
      .emit(name, body)
  }

  private fun readTuning(config: ReadableMap) =
    MotionTuning(
      threshold = config.getDouble("threshold"),
      maxStep = config.getDouble("maxStep"),
      gravitySeconds = config.getDouble("gravitySeconds"),
      confirmSeconds = config.getDouble("confirmSeconds"),
      activeSamples = config.getDouble("activeSamples").toInt(),
      orientationDegrees = config.getDouble("orientationDegrees"),
      stillAfterSeconds = config.getDouble("stillAfterSeconds"),
      silenceSeconds = config.getDouble("silenceSeconds"),
      reportSeconds = config.getDouble("reportSeconds"),
    )

  private companion object {
    const val TICK_MS = 2_000L
    // Well under `silenceSeconds`, or a batch would read as a hole in the measure.
    const val BATCH_LATENCY_US = 5_000_000
    const val WAKE_LOCK_RENEW_MS = 10 * 60 * 1000L
    const val CLOCK_DRIFT_SECONDS = 60.0
  }
}

class NavisMotionPackage : ReactPackage {
  override fun createNativeModules(reactContext: ReactApplicationContext): List<NativeModule> =
    listOf(NavisMotionModule(reactContext))

  override fun createViewManagers(
    reactContext: ReactApplicationContext
  ): List<ViewManager<*, *>> = emptyList()
}
