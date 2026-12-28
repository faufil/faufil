import { useSafeAreaInsets } from 'react-native-safe-area-context'

// Symmetric counterpart to useSafeAreaTopInset for BottomSheet's own
// bottom padding. Unlike its sibling, this one doesn't need an
// Android StatusBar.currentHeight-style floor: that workaround exists
// because this app never hides the status bar, so a near-zero *top* inset
// under edge-to-edge is always a misreport — there's no equivalent "this
// reading is definitely wrong" invariant for the bottom inset. Zero is a
// legitimate value there (a device with no home indicator/gesture bar, e.g.
// an older iPhone with a physical home button, or Android on 3-button
// navigation), so the real reading from react-native-safe-area-context is
// trusted as-is, on both platforms.
export function useSafeAreaBottomInset(): number {
	const insets = useSafeAreaInsets()
	return insets.bottom
}
