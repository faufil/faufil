import { useQuery } from '@tanstack/react-query'
import { useCallback, useEffect, useState } from 'react'
import { Platform } from 'react-native'

import { loadActiveOperationId } from '../lib/active-operation'
import { locationProvider } from '../lib/location'
import { getNotificationPermissionStatus } from '../lib/notifications'
import type { NotificationPermissionStatus } from '../lib/notifications/types'
import {
	NOT_A_TRIAL,
	type TrialGuard,
	loadTrialGuard,
	saveTrialGuard,
	showsTrialIndicator,
} from '../lib/trial-guard-store'
import { useTRPC } from '../lib/trpc'
import { useAppStateActive } from './useAppStateActive'

// The Operation is a trial, and what this phone's role does with its position. The
// server's answer over the last one kept on the phone. `null` until the phone's copy is
// read, so a gate already passed never flashes. A server that leaves `trial` out means "not a
// trial".
export function useTrialStatus(operationId: string): {
	status: TrialGuard | null
	update: (patch: Partial<TrialGuard>) => void
} {
	const trpc = useTRPC()
	const { data: memberships } = useQuery(trpc.operationMember.listMine.queryOptions())
	const membership = memberships?.find((item) => item.operation.id === operationId)
	const fromServer = membership
		? { trial: membership.trial ?? false, sharesPosition: membership.role !== 'OBSERVER' }
		: null

	const [stored, setStored] = useState<TrialGuard | null>(null)
	useEffect(() => {
		let cancelled = false
		setPatches({})
		setStored(null) // never another Operation's copy
		// No copy yet, but this phone already tracks this Operation (it was entered before
		// this version): the entry is behind it, so cut notifications only bring the banner.
		void Promise.all([loadTrialGuard(operationId), loadActiveOperationId()]).then(
			([guard, activeOperationId]) => {
				if (cancelled) return
				setStored(
					guard ?? { ...NOT_A_TRIAL, notificationsGatePassed: activeOperationId === operationId },
				)
			},
		)
		return () => {
			cancelled = true
		}
	}, [operationId])

	// What this session learned, kept apart so a late read of the phone's copy cannot undo it.
	const [patches, setPatches] = useState<Partial<TrialGuard>>({})
	const update = useCallback(
		(patch: Partial<TrialGuard>) => {
			void saveTrialGuard(operationId, patch)
			setPatches((current) => ({ ...current, ...patch }))
		},
		[operationId],
	)
	const trial = fromServer?.trial
	const sharesPosition = fromServer?.sharesPosition
	useEffect(() => {
		if (trial !== undefined && sharesPosition !== undefined) update({ trial, sharesPosition })
	}, [trial, sharesPosition, update])

	const status = stored ? { ...stored, ...patches, ...fromServer } : null
	return { status, update }
}

export interface TrialProtections {
	// Android, entering the Operation: notifications must be allowed first.
	notificationsRequired: boolean
	// Android, notifications switched off after entering: tracking goes on, a banner asks.
	notificationsOff: boolean
	// Tracking waits while entry is held, including while the permission is still being read.
	holdTracking: boolean
	recheckNotifications: () => void
}

// What a trial Operation adds on this phone. iOS shows its location mark while the
// position is shared; Android holds the entry until notifications are allowed, since the
// Operation's notification is what shows the tracking there. Nothing changes
// outside a trial.
export function useTrialProtections(operationId: string): TrialProtections {
	const { status, update } = useTrialStatus(operationId)
	const known = status !== null
	const watched = showsTrialIndicator(status)
	useEffect(() => {
		if (known) void locationProvider.setTrialIndicator(watched)
	}, [known, watched])

	const appActive = useAppStateActive()
	const [permission, setPermission] = useState<NotificationPermissionStatus | null>(null)
	const recheckNotifications = useCallback(() => {
		void getNotificationPermissionStatus().then(setPermission)
	}, [])
	useEffect(() => {
		if (appActive) recheckNotifications()
	}, [appActive, recheckNotifications])

	const androidWatched = watched && Platform.OS === 'android'
	const needsNotifications = androidWatched && permission !== null
	const granted = permission === 'granted'
	const gatePassed = status?.notificationsGatePassed ?? false
	useEffect(() => {
		if (needsNotifications && granted && !gatePassed) update({ notificationsGatePassed: true })
	}, [needsNotifications, granted, gatePassed, update])

	return {
		notificationsRequired: needsNotifications && !granted && !gatePassed,
		notificationsOff: needsNotifications && !granted && gatePassed,
		holdTracking: androidWatched && !granted && !gatePassed,
		recheckNotifications,
	}
}
