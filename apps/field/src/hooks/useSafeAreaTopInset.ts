import { Platform, StatusBar } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

// A real device reported the header/banner spacing (every screen that
// pads by `insets.top`) reading almost flush with the physical screen edge,
// despite `useSafeAreaInsets()` being the right mechanism in principle
// (device-real, not a fixed constant). This app never hides the status bar
// or goes fullscreen anywhere (no `StatusBar` API call exists in this repo
// outside this file) — so on Android, `insets.top` can never legitimately
// read lower than the device's own status bar height while that bar is
// showing; a value that low is a misreport, not a genuine "no
// safe area needed" state the way iOS's bottom home-indicator inset can
// legitimately be 0. `StatusBar.currentHeight` is a second, independent,
// device-reported signal (read through its own native module, not through
// react-native-safe-area-context's event pipeline at all, and itself
// cutout-aware — Android bumps this resource's value on cutout devices) —
// used here only as a floor, so a device where the real inset is already
// correct and larger keeps using that larger, more precise value.
// iOS is untouched: `StatusBar.currentHeight` doesn't exist there, and its
// own safe-area mechanism isn't affected by this Android-only report.
export function useSafeAreaTopInset(): number {
	const insets = useSafeAreaInsets()
	if (Platform.OS !== 'android') return insets.top
	return Math.max(insets.top, StatusBar.currentHeight ?? 0)
}
