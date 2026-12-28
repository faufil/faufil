package com.navisfield

import android.app.NotificationChannel
import android.app.NotificationManager
import android.content.Context
import android.media.AudioAttributes
import android.os.Build
import android.provider.Settings
import com.facebook.react.ReactPackage
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.uimanager.ViewManager

// The Sortie en solo's alarm must ring like an alarm clock, in silent mode
// too. notify-kit puts every channel's sound on the notification stream, so this one channel is
// created here, on the alarm stream. notify-kit still posts to it and loops its sound.
//
// Android freezes a channel's sound and `bypassDnd` at creation: hence versioned ids, a second
// one being created once "Do Not Disturb" access is granted.
private const val CHANNEL_ID = "solo-alarm-v2"
private const val DND_CHANNEL_ID = "solo-alarm-v2-dnd"

class NavisAlarmChannelModule(context: ReactApplicationContext) :
  ReactContextBaseJavaModule(context) {
  override fun getName() = "NavisAlarmChannel"

  private val manager: NotificationManager
    get() =
      reactApplicationContext.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager

  // The channel `ensure` would use now. Null before Android 8, which has no channels.
  @ReactMethod
  fun channelId(promise: Promise) {
    promise.resolve(if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) currentId() else null)
  }

  @ReactMethod
  fun ensure(name: String, promise: Promise) {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) {
      promise.resolve(null)
      return
    }
    val id = currentId()
    val channel = NotificationChannel(id, name, NotificationManager.IMPORTANCE_HIGH)
    channel.setSound(
      Settings.System.DEFAULT_ALARM_ALERT_URI,
      AudioAttributes.Builder()
        .setUsage(AudioAttributes.USAGE_ALARM)
        .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
        .build(),
    )
    channel.enableVibration(true)
    channel.vibrationPattern = longArrayOf(300, 500, 300, 500)
    if (id == DND_CHANNEL_ID) channel.setBypassDnd(true)
    // On an existing channel Android only takes the new name (a language switch).
    manager.createNotificationChannel(channel)
    promise.resolve(id)
  }

  @androidx.annotation.RequiresApi(Build.VERSION_CODES.O)
  private fun currentId(): String =
    if (
      manager.isNotificationPolicyAccessGranted ||
        manager.getNotificationChannel(DND_CHANNEL_ID) != null
    ) {
      DND_CHANNEL_ID
    } else {
      CHANNEL_ID
    }
}

class NavisAlarmChannelPackage : ReactPackage {
  override fun createNativeModules(reactContext: ReactApplicationContext): List<NativeModule> =
    listOf(NavisAlarmChannelModule(reactContext))

  override fun createViewManagers(
    reactContext: ReactApplicationContext
  ): List<ViewManager<*, *>> = emptyList()
}
