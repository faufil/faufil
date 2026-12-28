import { generateId } from '@faufil/domain'
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs'
import type { NativeStackScreenProps } from '@react-navigation/native-stack'
import { type MutableRefObject, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { BackHandler } from 'react-native'

import type { StatusRow } from '../lib/leave-operation'
import { leaveOperation, releaseMoyenOnLeave } from '../lib/leave-operation'
import { pauseAsset } from '../lib/pause-now'
import { isPauseQueued } from '../lib/pause-queued'
import { findResumeStatus } from '../lib/resume-and-send'
import { stopPositionTracking } from '../lib/stop-tracking'
import { popVisitedTab, pushVisitedTab, resolveBackDecision } from '../lib/tab-back-history'
import type { MainTabParamList, RootStackParamList } from '../navigation'
import type { FieldOutboxApi, SubmitOutcome } from './useFieldOutbox'
import { useNotificationNavigation } from './useNotificationNavigation'

type MainScreenNavigation = NativeStackScreenProps<RootStackParamList, 'Main'>['navigation']

export interface UseOperationDepartureParams {
	operationId: string
	navigation: MainScreenNavigation
	hasActiveAssignment: boolean
	statuses: ReadonlyArray<StatusRow> | undefined
	cutEmissionNow: () => void
	outbox: FieldOutboxApi
	ensureStatusList: () => Promise<ReadonlyArray<StatusRow>>
	// A tapped Alerte push: the Journal entry it carries, for the Alertes tab to open.
	onAlertNotification?: (logEntryId: string | null) => void
}

export interface OperationDeparture {
	tabNavigationRef: MutableRefObject<BottomTabNavigationProp<MainTabParamList> | null>
	// From the Tab.Navigator's `screenListeners.state`, after the caller's own bookkeeping.
	recordTabVisit: (name: keyof MainTabParamList) => void
	handleLeaveOperation: () => Promise<void>
	// The queued write's outcome, for « Plus » to say what « Moi » says; null when
	// nothing was submitted (no `unavailable` status).
	handlePauseNow: () => Promise<SubmitOutcome> | null
	// The pause waits in the outbox (offline): the server does not know it yet.
	pauseQueued: boolean
	handleResume: () => void
	// The leave confirmation opened by Back on the first tab.
	leaveConfirmOpen: boolean
	closeLeaveConfirm: () => void
	openNotification: ReturnType<typeof useNotificationNavigation>['open']
}

// Extracted from MainTabs.tsx — every way of leaving/pausing/resuming tracking
// from this screen: the Profile tab's exit doors and the
// back gesture, bundled together because the back gesture *is* one of
// these doors, not a separate concern — an earlier bug was two different code paths
// reaching the same screen with two different effects on the GPS.
export function useOperationDeparture(params: UseOperationDepartureParams): OperationDeparture {
	const {
		operationId,
		navigation,
		hasActiveAssignment,
		statuses,
		cutEmissionNow,
		outbox,
		ensureStatusList,
		onAlertNotification,
	} = params

	// Deliberate departure from the operation: the Profile tab's destructive
	// button, and Back on the first tab once its confirmation is accepted.
	// The back gesture used to bypass this function entirely and leave tracking running
	// behind a screen the user believed they'd left.
	//
	// Ordering now goes through `leaveOperation`
	// (leave-operation.ts, unit-tested there): stop tracking and navigate first, then
	// attempt the server-side release, fire-and-forget. It used to be the other way
	// around — `await releaseMoyenOnLeave(...)` before `stopPositionTracking` — and
	// `releaseMoyenOnLeave`'s `setUnavailable` was a plain `useMutation.mutateAsync`:
	// offline, with `onlineManager` wired, that mutation goes `isPaused` and
	// its promise never settles, so the stop was never reached even though this
	// function's own `finally` still navigated away. The release itself now goes
	// through the shared field write queue (`outbox.submit`) rather than a
	// `useMutation`, the same move `AssetScreen`'s status commands made for the
	// identical reason: a raw tRPC call either succeeds, fails, or is queued — it
	// never hangs the way a paused react-query mutation does.
	function handleLeaveOperation() {
		return leaveOperation({
			stopTracking: () => stopPositionTracking('leave-operation'),
			navigateToPicker: () => navigation.replace('OperationPicker'),
			// Best-effort and a no-op without an active Assignment. Never awaited by
			// `leaveOperation` — see its own comment.
			releaseMoyen: () =>
				releaseMoyenOnLeave({
					hasActiveAssignment,
					loadStatuses: ensureStatusList,
					setUnavailable: (statusId) =>
						outbox.submit({
							id: generateId(),
							kind: 'asset-set-status',
							operationId,
							statusId,
							pause: true,
							createdAt: Date.now(),
							status: 'pending',
							attempts: 0,
						}),
				}),
		})
	}

	// "Mettre le suivi en pause", the Profile tab's plain
	// pause exit door.
	function handlePauseNow(): Promise<SubmitOutcome> | null {
		const submitted: { outcome: Promise<SubmitOutcome> | null } = { outcome: null }
		pauseAsset({
			statuses,
			operationId,
			cutEmissionNow,
			submitStatus: (entry) => {
				submitted.outcome = outbox.submit(entry)
			},
		})
		return submitted.outcome
	}

	// "Reprendre le suivi" from the Profile tab: the same status write as
	// `StatusHeroCard`'s "Reprendre" (`available`: leaving a pause is an explicit
	// re-declaration, never a restore). A no-op without an `available` status, as in `AssetScreen`.
	function handleResume() {
		const resumeStatus = findResumeStatus(statuses)
		if (!resumeStatus) return
		void outbox.submit({
			id: generateId(),
			kind: 'asset-set-status',
			operationId,
			statusId: resumeStatus.id,
			createdAt: Date.now(),
			status: 'pending',
			attempts: 0,
		})
	}

	// Any Tab.Screen's own `navigation` object can navigate to a sibling tab — captured
	// from whichever renders first (Map, always mounted) rather than threading a ref
	// through every screen, purely so a notification press can imperatively jump to the
	// Messages tab, and so the back gesture below can step back to a previous tab.
	const tabNavigationRef = useRef<BottomTabNavigationProp<MainTabParamList> | null>(null)
	const {
		target: notificationTarget,
		logEntryId: notificationLogEntryId,
		clear: clearNotificationTarget,
		open: openNotification, // The app's own message, touched
	} = useNotificationNavigation()
	useEffect(() => {
		if (!notificationTarget) return
		if (notificationTarget === 'Alerts') onAlertNotification?.(notificationLogEntryId)
		tabNavigationRef.current?.navigate(notificationTarget)
		clearNotificationTarget()
	}, [notificationTarget, notificationLogEntryId, clearNotificationTarget, onAlertNotification])

	// Visit history for the back gesture. Seeded with the initial tab ('Map', the
	// first Tab.Screen) so Back from the very first tab already resolves to "leave"
	// (the confirmation) rather than "exit the app". `tabBackNavRef` marks a
	// programmatic back-navigation so `recordTabVisit` pops the history instead of
	// re-pushing the tab it just moved to.
	const tabHistoryRef = useRef<Array<keyof MainTabParamList>>(['Map'])
	const tabBackNavRef = useRef(false)

	function recordTabVisit(name: keyof MainTabParamList) {
		if (tabBackNavRef.current) {
			tabBackNavRef.current = false
		} else {
			tabHistoryRef.current = pushVisitedTab(tabHistoryRef.current, name)
		}
	}

	// On the first tab, Back asks before leaving: leaving stops the GPS
	// and releases the Moyen, so one press too many must not do it silently.
	const [leaveConfirmOpen, setLeaveConfirmOpen] = useState(false)

	// Android back (gesture or button). `Main` is alone in the stack (entered by
	// `replace`, or straight away on resume), so React Navigation would let Android close
	// the app. This steps back to the previous tab, or on the first one opens the leave
	// confirmation. Registered once and reading refs: `BackHandler` calls the last registered
	// first, and the sheets, search and Alerte detail (`useBackPress`) must stay ahead of it.
	// A layout effect, so it registers before a sheet already open on the first render too
	// (all layout effects run before any plain one). On iPhone `Main` has no back gesture.
	useLayoutEffect(() => {
		const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
			const decision = resolveBackDecision(tabHistoryRef.current)
			if (decision.type === 'tab') {
				tabHistoryRef.current = popVisitedTab(tabHistoryRef.current)
				tabBackNavRef.current = true
				tabNavigationRef.current?.navigate(decision.tab)
			} else {
				setLeaveConfirmOpen(true)
			}
			return true
		})
		return () => subscription.remove()
	}, [])

	return {
		openNotification,
		tabNavigationRef,
		recordTabVisit,
		handleLeaveOperation,
		handlePauseNow,
		pauseQueued: isPauseQueued(outbox.entries, statuses, operationId),
		handleResume,
		leaveConfirmOpen,
		closeLeaveConfirm: () => setLeaveConfirmOpen(false),
	}
}
