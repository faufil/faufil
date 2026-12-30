// A non-empty build-time Sentry DSN, so monitoring's DSN gate is open by
// default under Jest. Suites for the DSN-less case delete it themselves.
process.env.NAVIS_SENTRY_DSN = 'https://key@example.invalid/1'

// The vendor's own NetInfo mock (see jest.config.js on why it is global).
jest.mock('@react-native-community/netinfo', () =>
	require('@react-native-community/netinfo/jest/netinfo-mock.js'),
)

// The vendor-shipped mock, same precedent as NetInfo above: the
// library's native module doesn't exist under Jest, and it ships its own mock
// rather than leaving callers to hand-roll one. It uses react-native's own
// Animated, so its reanimated peer dependency needs no mock.
jest.mock('react-native-keyboard-controller', () =>
	require('react-native-keyboard-controller/jest'),
)

// Native modules behind Message files. Neither ships a Jest mock; a suite that
// reaches a bubble only needs them importable (an empty cache, a viewer that resolves).
jest.mock('@dr.pogodin/react-native-fs', () => ({
	CachesDirectoryPath: '/cache',
	DocumentDirectoryPath: '/documents',
	MainBundlePath: '/bundle',
	TemporaryDirectoryPath: '/tmp',
	copyFile: jest.fn(async () => {}),
	exists: jest.fn(async () => false),
	mkdir: jest.fn(async () => {}),
	moveFile: jest.fn(async () => {}),
	unlink: jest.fn(async () => {}),
	downloadFile: jest.fn(() => ({ jobId: 1, promise: new Promise(() => {}) })),
	uploadFiles: jest.fn(() => ({ jobId: 1, promise: new Promise(() => {}) })),
}))
// The two pickers behind the composer's attach button.
jest.mock('react-native-image-picker', () => ({
	launchCamera: jest.fn(async () => ({ didCancel: true })),
	launchImageLibrary: jest.fn(async () => ({ didCancel: true })),
}))
jest.mock('@react-native-documents/picker', () => ({
	pick: jest.fn(async () => {
		throw Object.assign(new Error('cancelled'), { code: 'OPERATION_CANCELED' })
	}),
	keepLocalCopy: jest.fn(async () => []),
	types: { pdf: 'application/pdf' },
	errorCodes: { OPERATION_CANCELED: 'OPERATION_CANCELED' },
	isErrorWithCode: (error) => typeof error === 'object' && error !== null && 'code' in error,
}))
jest.mock('@react-native-documents/viewer', () => ({
	viewDocument: jest.fn(async () => null),
	errorCodes: { UNABLE_TO_OPEN_FILE_TYPE: 'UNABLE_TO_OPEN_FILE_TYPE' },
	isErrorWithCode: (error) => typeof error === 'object' && error !== null && 'code' in error,
}))

// BottomSheet itself now reads useSafeAreaInsets() (its own bottom
// padding, symmetric to useSafeAreaTopInset), so every one of its ~18
// consumers across the app renders through it without an explicit
// `<SafeAreaProvider>` in most component/screen tests. Same reasoning as the
// NetInfo mock above: global rather than per-file, since the dependency is
// now effectively transitive through a widely shared component rather than
// something only safe-area-aware screens opt into. The vendor's own jest
// mock defaults every inset to 0 (a test that needs a specific value, e.g.
// BottomSheet.test.tsx's own padding assertion, still overrides it locally
// with its own `jest.mock` of this same module — that per-file mock takes
// precedence over this one).
jest.mock(
	'react-native-safe-area-context',
	() => require('react-native-safe-area-context/jest/mock').default,
)

// The preset's `Modal` mock never calls `onDismiss`. On iOS the real one does, once
// `visible` goes back to false and UIKit has removed it: BottomSheet waits for that before
// its `onDismissed`. Without it, every sheet under Jest would wait out the fallback timer.
jest.mock('react-native/Libraries/Modal/Modal', () => {
	const { Platform } = require('react-native')
	const PresetModal = jest.requireActual('@react-native/jest-preset/jest/mocks/Modal').default
	class Modal extends PresetModal {
		componentDidUpdate(previous) {
			super.componentDidUpdate?.(previous)
			if (Platform.OS !== 'ios') return
			if (previous.visible !== false && this.props.visible === false) this.props.onDismiss?.()
		}
	}
	return { __esModule: true, default: Modal }
})
// The MeshCore beacon trial's Bluetooth module. Nothing resolves on its own: a test
// that needs a beacon drives these mocks itself.
jest.mock('react-native-ble-manager', () => {
	const subscription = () => ({ remove: jest.fn() })
	return {
		__esModule: true,
		BleState: {
			Unknown: 'unknown',
			Unsupported: 'unsupported',
			Unauthorized: 'unauthorized',
			On: 'on',
			Off: 'off',
			TurningOff: 'turning_off',
		},
		default: {
			start: jest.fn(async () => undefined),
			checkState: jest.fn(async () => 'on'),
			scan: jest.fn(async () => undefined),
			connect: jest.fn(async () => undefined),
			disconnect: jest.fn(async () => undefined),
			retrieveServices: jest.fn(async () => ({})),
			requestMTU: jest.fn(async () => 185),
			startNotification: jest.fn(async () => undefined),
			write: jest.fn(async () => undefined),
			enableBluetooth: jest.fn(async () => undefined),
			onDiscoverPeripheral: jest.fn(subscription),
			onStopScan: jest.fn(subscription),
			onDisconnectPeripheral: jest.fn(subscription),
			onDidUpdateState: jest.fn(subscription),
			onDidUpdateValueForCharacteristic: jest.fn(subscription),
		},
	}
})
