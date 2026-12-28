// The requestPermission rejection-path coverage, in its own file rather than
// appended to transistorsoft-provider.test.ts: nothing here touches `ready()`, so it
// doesn't need that suite's readiness mocks, and keeping it separate is what keeps
// transistorsoft-provider.test.ts under the file-size ratchet.

jest.mock('react-native-background-geolocation', () => ({
	__esModule: true,
	default: {
		DesiredAccuracy: { High: 0 },
		AuthorizationStatus: { Always: 3, WhenInUse: 2, Denied: 0 },
		LocationFilterPolicy: { PassThrough: 0, Adjust: 1, Conservative: 2 },
		LogLevel: { Verbose: 5 },
		logger: { info: jest.fn(), getLog: jest.fn().mockResolvedValue('') },
		ready: jest.fn().mockResolvedValue({ enabled: true }),
		getCurrentPosition: jest.fn(),
		requestPermission: jest.fn(),
		getProviderState: jest.fn(),
		onLocation: jest.fn(),
		onHeartbeat: jest.fn(),
		onMotionChange: jest.fn(() => ({ remove: jest.fn() })),
		onConnectivityChange: jest.fn(() => ({ remove: jest.fn() })),
		onHttp: jest.fn(() => ({ remove: jest.fn() })),
		start: jest.fn(),
		stop: jest.fn(),
	},
}))

jest.mock('../device-event', () => ({ reportDeviceEvent: jest.fn() }))
// See transistorsoft-provider.test.ts's own comment on this same mock.
jest.mock('../liaison-store', () => ({
	recordRequestSucceeded: jest.fn(),
	recordRequestFailed: jest.fn(),
}))
jest.mock('../mission-context', () => ({
	loadMissionContext: jest.fn().mockResolvedValue(null),
}))
// See transistorsoft-provider.test.ts's own comment on this same mock.
jest.mock('../last-report', () => ({ persistLastReportedAt: jest.fn() }))

import BackgroundGeolocation from 'react-native-background-geolocation'
import { transistorsoftProvider } from './transistorsoft-provider'

// A real device run showed the native side REJECTS on a refusal
// (`Error: Permission request failed with status: 2`) rather than resolving a
// 'denied' status the way `getProviderState()` does. An earlier version of this
// suite only ever exercised `mockResolvedValue('denied')` — a shape that does not
// occur in reality — which is exactly what let the unhandled-rejection bug ship.
describe('transistorsoftProvider.requestPermission', () => {
	beforeEach(() => {
		jest.clearAllMocks()
	})

	it('resolves "granted" for Always', async () => {
		;(BackgroundGeolocation.requestPermission as jest.Mock).mockResolvedValue(
			BackgroundGeolocation.AuthorizationStatus.Always,
		)

		await expect(transistorsoftProvider.requestPermission()).resolves.toBe('granted')
	})

	it('resolves "granted" for WhenInUse', async () => {
		;(BackgroundGeolocation.requestPermission as jest.Mock).mockResolvedValue(
			BackgroundGeolocation.AuthorizationStatus.WhenInUse,
		)

		await expect(transistorsoftProvider.requestPermission()).resolves.toBe('granted')
	})

	it('resolves "denied" (never throws) when the native call REJECTS on a refusal', async () => {
		const warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => {})
		;(BackgroundGeolocation.requestPermission as jest.Mock).mockRejectedValue(
			new Error('Permission request failed with status: 2'),
		)

		await expect(transistorsoftProvider.requestPermission()).resolves.toBe('denied')
		expect(warnSpy).toHaveBeenCalledWith(
			'[transistorsoftProvider] requestPermission rejected',
			expect.any(Error),
		)
		warnSpy.mockRestore()
	})
})
