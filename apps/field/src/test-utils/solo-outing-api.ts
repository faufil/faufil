import type { SoloOutingApi } from '../hooks/useSoloOuting'

// The parts of a `SoloOutingApi` fake that most tests leave quiet: nothing waiting, nothing
// refused, no warning.
export function quietSoloApi(): Pick<
	SoloOutingApi,
	| 'noNetworkUntil'
	| 'checkInPending'
	| 'endQueued'
	| 'startFailure'
	| 'announceFailed'
	| 'remindersFailed'
	| 'notificationsDenied'
	| 'exactAlarmMissing'
	| 'extensionPendingUntil'
	| 'extensionRefused'
	| 'extend'
> {
	return {
		noNetworkUntil: null,
		checkInPending: false,
		endQueued: false,
		startFailure: null,
		announceFailed: null,
		remindersFailed: false,
		notificationsDenied: false,
		exactAlarmMissing: false,
		extensionPendingUntil: null,
		extensionRefused: false,
		extend: jest.fn(async () => undefined),
	}
}
