package com.navisfield

import android.app.NotificationChannel
import android.app.NotificationManager
import android.content.ContentResolver
import android.content.Context
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Typeface
import android.media.AudioAttributes
import android.net.Uri
import android.os.Build
import com.facebook.react.ReactPackage
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReadableArray
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.uimanager.ViewManager
import java.io.File
import java.io.FileOutputStream

// What notify-kit can't do for the notification families.
//
// `ensureAlarmChannel`: the SOS and Urgent channels ring on the alarm stream, in silent mode too,
// with their own sound (res/raw, generate-notification-assets.mjs). notify-kit puts
// every channel on the notification stream. Which id to use (with or without "Do Not Disturb"
// access, Android freezing `bypassDnd` at creation) is decided in JS, critical-family-channel.ts.
//
// `initialsBadge`: the Message badge with its author's initials, drawn on the phone and cached as
// a PNG that notify-kit loads as the large icon. Never downloaded.
class NavisNotificationModule(context: ReactApplicationContext) :
  ReactContextBaseJavaModule(context) {
  override fun getName() = "NavisNotification"

  private val manager: NotificationManager
    get() =
      reactApplicationContext.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager

  // Resolves false before Android 8, which has no channels.
  @ReactMethod
  fun ensureAlarmChannel(
    id: String,
    name: String,
    sound: String,
    vibration: ReadableArray,
    bypassDnd: Boolean,
    switchedOff: Boolean,
    promise: Promise,
  ) {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) {
      promise.resolve(false)
      return
    }
    // IMPORTANCE_NONE: the new copy of a channel the person had switched off starts switched off.
    val importance = if (switchedOff) NotificationManager.IMPORTANCE_NONE else NotificationManager.IMPORTANCE_HIGH
    val channel = NotificationChannel(id, name, importance)
    val soundUri =
      Uri.parse(
        "${ContentResolver.SCHEME_ANDROID_RESOURCE}://${reactApplicationContext.packageName}/raw/$sound"
      )
    channel.setSound(
      soundUri,
      AudioAttributes.Builder()
        .setUsage(AudioAttributes.USAGE_ALARM)
        .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
        .build(),
    )
    channel.enableVibration(true)
    channel.vibrationPattern = LongArray(vibration.size()) { vibration.getDouble(it).toLong() }
    if (bypassDnd) channel.setBypassDnd(true)
    // On an existing channel Android only takes the new name (a language switch).
    manager.createNotificationChannel(channel)
    promise.resolve(true)
  }

  // A `file://` URI to a round badge, `background` and `text` as #rrggbb.
  @ReactMethod
  fun initialsBadge(initials: String, background: String, text: String, promise: Promise) {
    try {
      val dir = File(reactApplicationContext.cacheDir, "notification-badges").apply { mkdirs() }
      val key = "${initials}-${background}-${text}".replace(Regex("[^A-Za-z0-9-]"), "_")
      val file = File(dir, "$key.png")
      if (!file.exists()) {
        FileOutputStream(file).use { drawBadge(initials, background, text).compress(Bitmap.CompressFormat.PNG, 100, it) }
      }
      promise.resolve(Uri.fromFile(file).toString())
    } catch (error: Exception) {
      promise.reject("badge", error)
    }
  }

  private fun drawBadge(initials: String, background: String, text: String): Bitmap {
    val size = BADGE_PX.toFloat()
    val bitmap = Bitmap.createBitmap(BADGE_PX, BADGE_PX, Bitmap.Config.ARGB_8888)
    val canvas = Canvas(bitmap)
    val circle = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = Color.parseColor(background) }
    canvas.drawCircle(size / 2, size / 2, size / 2, circle)
    val letters =
      Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = Color.parseColor(text)
        textSize = size * 0.38f
        typeface = Typeface.DEFAULT_BOLD
        textAlign = Paint.Align.CENTER
      }
    val baseline = size / 2 - (letters.descent() + letters.ascent()) / 2
    canvas.drawText(initials, size / 2, baseline, letters)
    return bitmap
  }

  private companion object {
    const val BADGE_PX = 192
  }
}

class NavisNotificationPackage : ReactPackage {
  override fun createNativeModules(reactContext: ReactApplicationContext): List<NativeModule> =
    listOf(NavisNotificationModule(reactContext))

  override fun createViewManagers(
    reactContext: ReactApplicationContext
  ): List<ViewManager<*, *>> = emptyList()
}
