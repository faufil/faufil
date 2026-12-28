import { useCallback, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { AppState } from 'react-native'

import {
	type ReminderPermissions,
	checkReminderPermissions,
	logPendingTriggers,
} from '../lib/notifications/reminder-health'
import { nativeAlarmChannelId } from '../lib/notifications/solo-alarm-channel'
import { planReminders } from '../lib/notifications/solo-reminder-plan'
import type { ReminderPlan } from '../lib/solo-outing-schedule'

// The alarm's channel (Android) changes once "Do Not Disturb" access is granted.
interface Permissions extends ReminderPermissions {
	alarmChannelId?: string | null
}

export interface SoloReminders extends Permissions {
	// The deadline is behind us and nobody answered.
	overdue: boolean
	// The OS refused at least one trigger: the screen must say the phone may stay silent.
	remindersFailed: boolean
}

interface Props {
	operationId: string
	outingId: string | null
	plan: ReminderPlan | null
	endPending: boolean
	notificationsGranted: boolean
}

const NO_PROBLEM: Permissions = {
	notificationsDenied: false,
	exactAlarmMissing: false,
	alarmChannelId: null,
}

// Keeps the Sortie's local triggers in step with its plan, and watches whether the
// phone is able to ring them.
export function useSoloReminders({
	operationId,
	outingId,
	plan,
	endPending,
	notificationsGranted,
}: Props): SoloReminders {
	const { t } = useTranslation()
	const [permissions, setPermissions] = useState(NO_PROBLEM)
	const [remindersFailed, setRemindersFailed] = useState(false)

	const readPermissions = useCallback(async () => {
		const next = {
			...(await checkReminderPermissions(false)),
			alarmChannelId: await nativeAlarmChannelId(),
		}
		// Unchanged values keep the object: a re-read must not re-plan anything.
		setPermissions((current) =>
			current.notificationsDenied === next.notificationsDenied &&
			current.exactAlarmMissing === next.exactAlarmMissing &&
			current.alarmChannelId === next.alarmChannelId
				? current
				: next,
		)
	}, [])

	// Granted on system screens: read again on the way back. Never asked here.
	useEffect(() => {
		if (outingId === null) return
		void readPermissions()
		const subscription = AppState.addEventListener('change', (state) => {
			if (state === 'active') void readPermissions()
			if (state === 'background') void logPendingTriggers('going to background')
		})
		return () => subscription.remove()
	}, [outingId, readPermissions])

	const deadlineMs = plan?.reminderAt.getTime() ?? null
	const [overdue, setOverdue] = useState(false)
	useEffect(() => {
		const delay = deadlineMs === null ? null : deadlineMs - Date.now()
		setOverdue(delay !== null && delay <= 0)
		if (delay === null || delay <= 0) return
		const timer = setTimeout(() => setOverdue(true), delay)
		return () => clearTimeout(timer)
	}, [deadlineMs])

	// Runs one after the other, so an outdated run never writes over a newer one.
	const queue = useRef<Promise<void>>(Promise.resolve())

	// Re-planned whenever the deadline moves or a permission changes (the explanation screen's
	// grant included). Stable ids make scheduling again a replacement: never cancel first.
	// biome-ignore lint/correctness/useExhaustiveDependencies: a permission re-plans once granted
	useEffect(() => {
		if (outingId === null || plan === null) return
		let cancelled = false
		const run = () =>
			planReminders({
				plan,
				operationId,
				outingId,
				endPending,
				t,
				isCancelled: () => cancelled,
				onResults: (results) => setRemindersFailed(results.includes(false)),
			})
		queue.current = queue.current.then(run).catch((error) => {
			console.warn('[solo-outing] scheduling failed', error)
			setRemindersFailed(true)
		})
		return () => {
			cancelled = true
		}
	}, [operationId, outingId, plan, endPending, permissions, notificationsGranted, t])

	return { ...permissions, overdue, remindersFailed }
}
