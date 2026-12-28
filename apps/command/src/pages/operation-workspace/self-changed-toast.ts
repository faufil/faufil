import type { RealtimeEvent } from '@faufil/shared'

type SelfChangedEvent = Extract<RealtimeEvent, { type: 'assignment.selfChanged' }>

// The PC's no-action toast for a self-service switch. A
// first Asset has no origin, so it reads "Léa a rejoint VL-3".
export function selfChangedToast(event: SelfChangedEvent) {
	if (event.fromAssetName === null) {
		return {
			key: 'workspace.assignment.selfJoinedToast',
			values: { userName: event.userName, toAssetName: event.toAssetName },
		} as const
	}
	return {
		key: 'workspace.assignment.selfChangedToast',
		values: {
			userName: event.userName,
			fromAssetName: event.fromAssetName,
			toAssetName: event.toAssetName,
		},
	} as const
}
