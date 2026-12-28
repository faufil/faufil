package com.navisfield

import android.app.NotificationManager
import android.content.Context
import com.facebook.react.ReactPackage
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.uimanager.ViewManager

// The one read notify-kit does not expose: whether the user granted this app
// "Do Not Disturb" access. A channel's `bypassDnd` cannot answer it, since Android never
// changes that property on a channel that already exists.
class NavisDndModule(context: ReactApplicationContext) : ReactContextBaseJavaModule(context) {
  override fun getName() = "NavisDnd"

  @ReactMethod
  fun isAccessGranted(promise: Promise) {
    val manager =
      reactApplicationContext.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
    promise.resolve(manager.isNotificationPolicyAccessGranted)
  }
}

class NavisDndPackage : ReactPackage {
  override fun createNativeModules(reactContext: ReactApplicationContext): List<NativeModule> =
    listOf(NavisDndModule(reactContext))

  override fun createViewManagers(
    reactContext: ReactApplicationContext
  ): List<ViewManager<*, *>> = emptyList()
}
