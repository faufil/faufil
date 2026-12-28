package com.navisfield

import android.os.Bundle
import androidx.core.splashscreen.SplashScreen.Companion.installSplashScreen
import com.facebook.react.ReactActivity
import com.facebook.react.ReactActivityDelegate
import com.facebook.react.defaults.DefaultNewArchitectureEntryPoint.fabricEnabled
import com.facebook.react.defaults.DefaultReactActivityDelegate

class MainActivity : ReactActivity() {

  // Hand the Android 12+ mandatory system splash (and its API 24+ backport) over
  // to androidx SplashScreen, themed white via Theme.App.SplashScreen. Must run before
  // super.onCreate(); it also swaps this activity to postSplashScreenTheme (AppTheme)
  // once the first frame is ready, so RN renders under the normal theme.
  //
  // FIELD-3: always pass null to super.onCreate(), never the incoming savedInstanceState.
  // react-native-screens owns its Fragments entirely from the React tree and explicitly
  // forbids Android's FragmentManager from restoring them from a saved Bundle: a restored
  // ScreenStackFragment has no matching Screen and throws IllegalStateException straight
  // from its constructor (see react-native-screens#17). This bundle is reachable whenever
  // Android kills the process in the background and later relaunches MainActivity with
  // saved state, most commonly by tapping the persistent mission notification,
  // which is this app's main re-entry path, not an edge case. Navigation state
  // lives entirely on the JS side (React Navigation); there is no Android fragment state
  // to restore, so discarding the bundle here is safe by construction.
  override fun onCreate(savedInstanceState: Bundle?) {
    installSplashScreen()
    super.onCreate(null)
  }

  /**
   * Returns the name of the main component registered from JavaScript. This is used to schedule
   * rendering of the component.
   */
  override fun getMainComponentName(): String = "NavisField"

  /**
   * Returns the instance of the [ReactActivityDelegate]. We use [DefaultReactActivityDelegate]
   * which allows you to enable New Architecture with a single boolean flags [fabricEnabled]
   */
  override fun createReactActivityDelegate(): ReactActivityDelegate =
      DefaultReactActivityDelegate(this, mainComponentName, fabricEnabled)
}
