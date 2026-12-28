import { useEffect, useState } from 'react'

import {
	loadDisclosureAcknowledged,
	persistDisclosureAcknowledged,
} from '../lib/disclosure-acknowledgement'
import {
	getNotificationPermissionStatus,
	requestNotificationPermission,
} from '../lib/notifications'
import {
	type DisclosureSequenceState,
	resolveNextDisclosure,
} from '../lib/permission-disclosure-sequence'

export interface PermissionDisclosureFlow {
	// `null` while resolveNextDisclosure has nothing left to show for the crew right now
	// (already acknowledged/granted, or no Assignment held yet — see
	// permission-disclosure-sequence.ts's own doc comment for the exact rule).
	activeDisclosure: 'location' | 'notifications' | null
	// The one field of the underlying disclosure state a caller needs outside this hook
	// (gating when tracking/the mission notification are allowed to start) — `false`
	// while the AsyncStorage/provider reads below are still in flight, same as the
	// pre-extraction `disclosureState?.locationAcknowledged` read.
	locationAcknowledged: boolean
	// The OS notification permission, re-read after the disclosure's request: push
	// registers an address only once it is granted.
	notificationsGranted: boolean
	acknowledgeLocation: () => void
	acknowledgeNotifications: () => void
	deferNotifications: () => void
}

// Extracted from MainTabs.tsx — the wiring around the pure sequence already
// described (and unit-tested) in permission-disclosure-sequence.ts: the
// generalized explain-then-ask disclosures (position, notifications).
export function usePermissionDisclosureFlow(assignmentHeld: boolean): PermissionDisclosureFlow {
	// The three facts `resolveNextDisclosure` needs travel together (always loaded
	// together below, always read together in the sequence call), so they live in one
	// object rather than three separate booleans — `null` means "still checking" (the
	// AsyncStorage/provider reads are in flight), which is what keeps the sequence below
	// from ever running on a stale "not acknowledged" assumption.
	const [disclosureState, setDisclosureState] = useState<Omit<
		DisclosureSequenceState,
		'assignmentHeld'
	> | null>(null)
	useEffect(() => {
		void Promise.all([
			loadDisclosureAcknowledged('location'),
			loadDisclosureAcknowledged('notifications'),
			getNotificationPermissionStatus(),
		]).then(([locationAcknowledged, notificationsAcknowledged, notificationsStatus]) => {
			setDisclosureState({
				locationAcknowledged,
				notificationsAcknowledged,
				notificationsGranted: notificationsStatus === 'granted',
			})
		})
	}, [])

	// Acknowledging a disclosure only ever patches the loaded state — both call sites below
	// fire from a screen that only renders once `disclosureState` is already non-null (see
	// `activeDisclosure` below), so `current` here is never actually `null` at call time;
	// the guard just keeps the updater itself honestly typed rather than asserting it away.
	function patchDisclosure(patch: Partial<Omit<DisclosureSequenceState, 'assignmentHeld'>>) {
		setDisclosureState((current) => (current ? { ...current, ...patch } : current))
	}

	// "Plus tard" on the notifications disclosure persists nothing (a real
	// acknowledgment goes through `persistDisclosureAcknowledged` instead); this is a
	// purely local, this-mount-only override on top of the pure sequence below. It resets
	// to `false` on the next mount, which is what makes the disclosure "come back at the
	// next passage" rather than being remembered as dismissed.
	const [notificationsDisclosureDeferred, setNotificationsDisclosureDeferred] = useState(false)

	const rawNextDisclosure = disclosureState
		? resolveNextDisclosure({ assignmentHeld, ...disclosureState })
		: null
	const activeDisclosure =
		rawNextDisclosure === 'notifications' && notificationsDisclosureDeferred
			? null
			: rawNextDisclosure

	return {
		activeDisclosure,
		locationAcknowledged: disclosureState?.locationAcknowledged ?? false,
		notificationsGranted: disclosureState?.notificationsGranted ?? false,
		acknowledgeLocation: () => {
			patchDisclosure({ locationAcknowledged: true })
			void persistDisclosureAcknowledged('location')
		},
		acknowledgeNotifications: () => {
			patchDisclosure({ notificationsAcknowledged: true })
			void persistDisclosureAcknowledged('notifications')
			// The single point this now fires from, replacing the three
			// concurrent calls useMessageNotifications/useMissionNotification/
			// usePoiArrivalNotification used to each make on their own mount.
			void requestNotificationPermission()
				.then(getNotificationPermissionStatus)
				.then((status) => patchDisclosure({ notificationsGranted: status === 'granted' }))
		},
		deferNotifications: () => setNotificationsDisclosureDeferred(true),
	}
}
