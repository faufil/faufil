package com.navisfield

import android.app.Activity
import android.app.Application
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.net.ConnectivityManager
import android.net.Network
import android.net.NetworkCapabilities
import android.os.Build
import android.os.Bundle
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
import com.facebook.react.uimanager.ViewManager
import com.navisfield.phonemeasures.PhoneMeasureQueue
import com.navisfield.phonemeasures.PhoneStateReader
import java.io.File
import java.util.UUID
import org.json.JSONObject

// The Mesures du téléphone on Android. Writes one row a minute, and one at
// each change of network, charge, power saver, screen, foreground or Sortie en solo, into a
// queue on the phone (phonemeasures/PhoneMeasureQueue.kt). src/lib/phone-measures is the
// only caller: it starts and stops the measure, and sends the rows when JavaScript runs.
//
// No wake-up is added, no alarm and no wake lock: the minute timer counts uptime, so it waits
// while the phone sleeps. A missed minute is expected; the next row carries both clocks since
// boot (`uptimeMs` with sleep, `awakeUptimeMs` without), which tell sleep from a stopped app.
//
// Everything runs on one HandlerThread, off the main thread and off the location SDK's
// threads. A failure here is caught and logged: it never reaches the tracking.
class NavisPhoneMeasuresModule(context: ReactApplicationContext) :
  ReactContextBaseJavaModule(context) {
  override fun getName() = "NavisPhoneMeasures"

  // The worker and the queue belong to the process, not to this instance: after a React
  // reload the new module must not open a second queue on the same file.
  private val handler = sharedHandler
  private val reader by lazy { PhoneStateReader(reactApplicationContext) }
  private val queue by lazy { sharedQueue(reactApplicationContext) }
  private val prefs by lazy {
    reactApplicationContext.getSharedPreferences("faufil-phone-measures", Context.MODE_PRIVATE)
  }

  // Touched on the worker thread only.
  private var running = false
  private var operationId = ""
  private var appVersion: String? = null
  private var soloOutingActive = false
  private var lastChangeKey: String? = null

  private val minute =
    object : Runnable {
      override fun run() {
        handler.removeCallbacks(this)
        if (!running) return
        write(force = true)
        handler.postDelayed(this, MINUTE_MS)
      }
    }

  private val changes =
    object : BroadcastReceiver() {
      override fun onReceive(context: Context?, intent: Intent?) {
        handler.post { write(force = false) }
      }
    }

  private val network =
    object : ConnectivityManager.NetworkCallback() {
      override fun onCapabilitiesChanged(network: Network, capabilities: NetworkCapabilities) {
        handler.post { write(force = false) }
      }

      override fun onLost(network: Network) {
        handler.post { write(force = false) }
      }
    }

  // The foreground changes once the activity has settled: read it a moment later.
  private val activities =
    object : Application.ActivityLifecycleCallbacks {
      override fun onActivityStarted(activity: Activity) = later()

      override fun onActivityStopped(activity: Activity) = later()

      override fun onActivityCreated(activity: Activity, state: Bundle?) {}

      override fun onActivityResumed(activity: Activity) {}

      override fun onActivityPaused(activity: Activity) {}

      override fun onActivitySaveInstanceState(activity: Activity, state: Bundle) {}

      override fun onActivityDestroyed(activity: Activity) {}

      private fun later() {
        handler.postDelayed({ write(force = false) }, FOREGROUND_SETTLE_MS)
      }
    }

  @ReactMethod
  fun start(config: ReadableMap, promise: Promise) =
    onWorker(promise) {
      val nextOperation = config.getString("operationId") ?: return@onWorker false
      appVersion = if (config.hasKey("appVersion")) config.getString("appVersion") else null
      // Absent from a start by the headless task, which does not know: keep what was set.
      if (config.hasKey("soloOutingActive")) soloOutingActive = config.getBoolean("soloOutingActive")
      if (running && nextOperation == operationId) return@onWorker true
      operationId = nextOperation
      if (!running) begin()
      write(force = true)
      true
    }

  @ReactMethod
  fun stop(promise: Promise) = onWorker(promise) { end() }

  @ReactMethod
  fun setSoloOuting(active: Boolean, promise: Promise) =
    onWorker(promise) {
      if (soloOutingActive == active) return@onWorker null
      soloOutingActive = active
      if (running) write(force = false)
      null
    }

  /** The oldest rows, at most `limit`: each its number and its JSON text. */
  @ReactMethod
  fun read(limit: Double, promise: Promise) =
    onWorker(promise) {
      Arguments.createArray().apply {
        queue.read(limit.toInt()).forEach { row ->
          pushMap(
            Arguments.createMap().apply {
              putDouble("seq", row.seq.toDouble())
              putString("json", row.json)
            }
          )
        }
      }
    }

  /** The server confirmed every row up to `seq`. */
  @ReactMethod
  fun confirm(seq: Double, promise: Promise) = onWorker(promise) { queue.confirm(seq.toLong()) }

  /** Sign-out and local wipe: stop, and drop every row. */
  @ReactMethod
  fun clear(promise: Promise) =
    onWorker(promise) {
      end()
      queue.clear()
    }

  private fun begin() {
    running = true
    lastChangeKey = null
    val context = reactApplicationContext
    val filter =
      IntentFilter().apply {
        addAction(Intent.ACTION_SCREEN_ON)
        addAction(Intent.ACTION_SCREEN_OFF)
        addAction(Intent.ACTION_POWER_CONNECTED)
        addAction(Intent.ACTION_POWER_DISCONNECTED)
        addAction(PowerManager.ACTION_POWER_SAVE_MODE_CHANGED)
      }
    // System broadcasts only: not exported to other apps.
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
      context.registerReceiver(changes, filter, null, handler, Context.RECEIVER_NOT_EXPORTED)
    } else {
      context.registerReceiver(changes, filter, null, handler)
    }
    guarded {
      val connectivity = context.getSystemService(ConnectivityManager::class.java)
      // The callback posts to the worker itself; the handler overload is Android 8 and later.
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
        connectivity.registerDefaultNetworkCallback(network, handler)
      } else {
        connectivity.registerDefaultNetworkCallback(network)
      }
    }
    (context.applicationContext as? Application)?.registerActivityLifecycleCallbacks(activities)
    writeLastExit()
    handler.postDelayed(minute, MINUTE_MS)
  }

  private fun end() {
    if (!running) return
    running = false
    handler.removeCallbacks(minute)
    val context = reactApplicationContext
    guarded { context.unregisterReceiver(changes) }
    guarded { context.getSystemService(ConnectivityManager::class.java).unregisterNetworkCallback(network) }
    (context.applicationContext as? Application)?.unregisterActivityLifecycleCallbacks(activities)
  }

  // Once per exit: the time of the last one written is kept on the phone.
  private fun writeLastExit() {
    guarded {
      val (reason, at) = reader.lastExit(prefs.getLong(LAST_EXIT_KEY, 0L)) ?: return@guarded
      prefs.edit().putLong(LAST_EXIT_KEY, at).apply()
      append(row().put("exitReason", reason))
    }
  }

  // `force`: the minute row and the first one. Otherwise a row is written only when
  // something it tracks changed, since the system repeats some of these events.
  private fun write(force: Boolean) {
    if (!running) return
    guarded {
      val row = row()
      val key = CHANGE_FIELDS.joinToString("|") { row.opt(it)?.toString() ?: "" }
      if (!force && key == lastChangeKey) return@guarded
      lastChangeKey = key
      append(row)
    }
  }

  private fun row(): JSONObject =
    JSONObject().apply {
      put("operationId", operationId)
      put("launchId", LAUNCH_ID)
      put("uptimeMs", SystemClock.elapsedRealtime())
      put("awakeUptimeMs", SystemClock.uptimeMillis())
      put("osVersion", "Android ${Build.VERSION.RELEASE}")
      appVersion?.let { put("appVersion", it) }
      put("soloOutingActive", soloOutingActive)
      reader.fill(this)
    }

  private fun append(row: JSONObject) {
    val now = System.currentTimeMillis()
    queue.append(now) { seq -> row.put("seq", seq).put("capturedAt", now).toString() }
  }

  private fun onWorker(promise: Promise, block: () -> Any?) {
    handler.post {
      // Throwable, not Exception: an Error left uncaught on this thread would kill the
      // process, location service included.
      try {
        promise.resolve(block().takeUnless { it == Unit })
      } catch (error: Throwable) {
        promise.reject("phone_measures", error)
      }
    }
  }

  private inline fun guarded(block: () -> Unit) {
    try {
      block()
    } catch (error: Throwable) {
      android.util.Log.w("NavisPhoneMeasures", "measure skipped", error)
    }
  }

  // The shared worker keeps running for the next instance.
  override fun invalidate() {
    handler.post { end() }
    super.invalidate()
  }

  private companion object {
    const val MINUTE_MS = 60_000L
    const val FOREGROUND_SETTLE_MS = 1_000L
    const val LAST_EXIT_KEY = "lastExitAt"
    val CHANGE_FIELDS =
      listOf(
        "transport",
        "networkType",
        "isCharging",
        "powerSaver",
        "screenOn",
        "appState",
        "soloOutingActive",
      )
    // One per process: a new one after the app is killed and started again.
    val LAUNCH_ID: String = UUID.randomUUID().toString()

    val sharedHandler: Handler by lazy {
      Handler(HandlerThread("NavisPhoneMeasures").apply { start() }.looper)
    }

    // Built on the worker only (a full queue takes a moment to load).
    private var queue: PhoneMeasureQueue? = null

    fun sharedQueue(context: Context): PhoneMeasureQueue =
      queue ?: PhoneMeasureQueue(File(context.filesDir, "phone-measures")).also { queue = it }
  }
}

class NavisPhoneMeasuresPackage : ReactPackage {
  override fun createNativeModules(reactContext: ReactApplicationContext): List<NativeModule> =
    listOf(NavisPhoneMeasuresModule(reactContext))

  override fun createViewManagers(
    reactContext: ReactApplicationContext
  ): List<ViewManager<*, *>> = emptyList()
}
