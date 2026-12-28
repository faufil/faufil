package com.navisfield.phonemeasures

import android.app.ActivityManager
import android.app.ApplicationExitInfo
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.os.BatteryManager
import android.os.Build
import android.os.PowerManager
import android.telephony.TelephonyManager
import org.json.JSONObject

// Reads the state of the phone for one row. Only what the ADR lists: never
// the Wi-Fi name, the cell, the carrier or the phone number (§8). Every read is guarded: a
// value the system refuses is left out of the row, it never stops the row or the tracking.
//
// The network is written raw (`transport`, `networkType`); src/lib/phone-measures turns it
// into the wire value, where it is unit-tested.
class PhoneStateReader(private val context: Context) {
  private val connectivity = context.getSystemService(ConnectivityManager::class.java)
  private val telephony = context.getSystemService(TelephonyManager::class.java)
  private val power = context.getSystemService(PowerManager::class.java)
  private val battery = context.getSystemService(BatteryManager::class.java)

  fun fill(row: JSONObject) {
    guarded { row.put("transport", transport()) }
    guarded { networkType()?.let { row.put("networkType", it) } }
    guarded { signal()?.let { row.put("signal", it) } }
    guarded { batteryLevel()?.let { row.put("batteryLevel", it) } }
    guarded { row.put("isCharging", isCharging()) }
    guarded { row.put("powerSaver", power.isPowerSaveMode) }
    guarded { row.put("screenOn", power.isInteractive) }
    guarded { row.put("appState", if (isForeground()) "foreground" else "background") }
  }

  /** `wifi`, `cellular`, `ethernet`, `other` or `none`, for the network in use. */
  fun transport(): String {
    val network = connectivity.activeNetwork ?: return "none"
    val capabilities = connectivity.getNetworkCapabilities(network) ?: return "none"
    return when {
      capabilities.hasTransport(NetworkCapabilities.TRANSPORT_WIFI) -> "wifi"
      capabilities.hasTransport(NetworkCapabilities.TRANSPORT_CELLULAR) -> "cellular"
      capabilities.hasTransport(NetworkCapabilities.TRANSPORT_ETHERNET) -> "ethernet"
      else -> "other"
    }
  }

  // `READ_BASIC_PHONE_STATE` from Android 13, granted at install. Before, the call needs
  // `READ_PHONE_STATE`, which is not asked: it throws and the generation stays unknown.
  private fun networkType(): Int? =
    try {
      telephony?.dataNetworkType
    } catch (_: SecurityException) {
      null
    }

  // 0 to 4. Android 9 and later; no permission needed.
  private fun signal(): Int? {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.P) return null
    return telephony?.signalStrength?.level
  }

  private fun batteryLevel(): Int? =
    battery.getIntProperty(BatteryManager.BATTERY_PROPERTY_CAPACITY).takeIf { it in 0..100 }

  private fun isCharging(): Boolean {
    // The sticky broadcast answers without registering anything.
    val status =
      context
        .registerReceiver(null, IntentFilter(Intent.ACTION_BATTERY_CHANGED))
        ?.getIntExtra(BatteryManager.EXTRA_STATUS, -1)
    return status == BatteryManager.BATTERY_STATUS_CHARGING ||
      status == BatteryManager.BATTERY_STATUS_FULL
  }

  private fun isForeground(): Boolean {
    val info = ActivityManager.RunningAppProcessInfo()
    ActivityManager.getMyMemoryState(info)
    return info.importance <= ActivityManager.RunningAppProcessInfo.IMPORTANCE_FOREGROUND
  }

  /**
   * Why the previous run of the app ended, from Android 11. Null when it was already written
   * (`after`: the time of the last one written) or when the system keeps nothing.
   */
  fun lastExit(after: Long): Pair<String, Long>? {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.R) return null
    val manager = context.getSystemService(ActivityManager::class.java) ?: return null
    val exit = manager.getHistoricalProcessExitReasons(context.packageName, 0, 1).firstOrNull()
    if (exit == null || exit.timestamp <= after) return null
    return exitReason(exit.reason) to exit.timestamp
  }

  private fun exitReason(reason: Int): String =
    when (reason) {
      ApplicationExitInfo.REASON_ANR -> "anr"
      ApplicationExitInfo.REASON_CRASH -> "crash"
      ApplicationExitInfo.REASON_CRASH_NATIVE -> "crash-native"
      ApplicationExitInfo.REASON_DEPENDENCY_DIED -> "dependency-died"
      ApplicationExitInfo.REASON_EXCESSIVE_RESOURCE_USAGE -> "excessive-resource-usage"
      ApplicationExitInfo.REASON_EXIT_SELF -> "exit-self"
      ApplicationExitInfo.REASON_INITIALIZATION_FAILURE -> "initialization-failure"
      ApplicationExitInfo.REASON_LOW_MEMORY -> "low-memory"
      ApplicationExitInfo.REASON_OTHER -> "other"
      ApplicationExitInfo.REASON_PERMISSION_CHANGE -> "permission-change"
      ApplicationExitInfo.REASON_SIGNALED -> "signaled"
      ApplicationExitInfo.REASON_USER_REQUESTED -> "user-requested"
      ApplicationExitInfo.REASON_USER_STOPPED -> "user-stopped"
      else -> "unknown"
    }

  private inline fun guarded(read: () -> Unit) {
    try {
      read()
    } catch (_: Exception) {
      // Left out of the row.
    }
  }
}
