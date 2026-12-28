import { useQuery } from '@tanstack/react-query'
import { useEffect, useState } from 'react'

import { loadActiveOperationId, loadActiveOperationName } from '../lib/active-operation'
import {
	type ActiveOperationStatus,
	resolveActiveOperationStatus,
} from '../lib/active-operation-status'
import { loadLastReportedAt } from '../lib/last-report'
import { locationProvider } from '../lib/location'
import { useTRPC } from '../lib/trpc'
import { isMoyenUnavailable } from '../lib/unavailable-banner'

// Moved out of OperationPickerScreen unchanged: the Operation this device
// tracks, its locally stored name, and whether it is actually transmitting.
export function useActiveOperationStatus(): {
	activeOperationId: string | null
	activeOperationName: string | null
	activeStatus: ActiveOperationStatus
} {
	const trpc = useTRPC()
	// Which Operation this device is actually transmitting for. Device-local truth
	// by nature: the tracked Operation is a persisted local id and whether it emits depends
	// on facts only this handset knows, so no server field could answer it without
	// inferring from position arrival times — the guess the ticket rules out, made worse by
	// looking authoritative. Read from the same source `usePositionTracking` writes.
	const [activeOperationId, setActiveOperationId] = useState<string | null>(null)
	// The name that same local record carries, written in the same
	// effect as the id (usePositionTracking.ts). Only ever used below when the list
	// itself can't load — the "resume where you left off" card needs a name to show,
	// not a bare id to navigate to blind.
	const [activeOperationName, setActiveOperationName] = useState<string | null>(null)
	// The two facts the old two-input status was missing. `undefined` marks "not
	// loaded yet" distinctly from a loaded-but-empty answer (`sdkTracking: null`,
	// `lastReportedAt: null` meaning "never"), so the first render can tell "unknown" from
	// "known and silent" instead of defaulting to one of them.
	const [sdkTracking, setSdkTracking] = useState<boolean | null>(null)
	const [lastReportedAt, setLastReportedAt] = useState<Date | null | undefined>(undefined)
	// Same "not loaded yet" discipline as the two facts above: `undefined` until the
	// native queue has actually answered, so a stale `lastReportedAt` never gets
	// reinterpreted from a default `pendingRecordCount` the device hasn't actually read.
	const [pendingRecordCount, setPendingRecordCount] = useState<number | undefined>(undefined)
	useEffect(() => {
		void loadActiveOperationId().then(setActiveOperationId)
		void loadActiveOperationName().then(setActiveOperationName)
		void locationProvider.isTracking().then(setSdkTracking)
		void loadLastReportedAt().then(setLastReportedAt)
		void locationProvider.getPendingRecordCount().then(setPendingRecordCount)
	}, [])
	// The Moyen's own status on that Operation decides whether anything is going out
	// (« Indisponible » cuts position deliberately). `undefined` while the
	// query is still in flight, `null` once settled with a confirmed absence — see the
	// `hasAssignment` below, which reads that distinction directly rather than through
	// `isMoyenUnavailable`'s own `!assignment` short-circuit (that one only ever answers
	// "is it paused", and folded "no Assignment" into "not paused" before this ticket).
	const { data: myAssignment } = useQuery(
		trpc.assignment.myCurrent.queryOptions(
			{ operationId: activeOperationId ?? '' },
			{ enabled: activeOperationId !== null },
		),
	)
	const { data: activeStatuses } = useQuery(
		trpc.assetStatus.list.queryOptions(
			{ operationId: activeOperationId ?? '' },
			{ enabled: activeOperationId !== null },
		),
	)
	// Every fact resolveActiveOperationStatus needs has to have actually loaded
	// before its answer means anything; otherwise "not yet an Assignment" and "confirmed no
	// Assignment" would look identical and the first render would guess.
	const factsReady =
		myAssignment !== undefined &&
		activeStatuses !== undefined &&
		sdkTracking !== null &&
		lastReportedAt !== undefined &&
		pendingRecordCount !== undefined
	const activeStatus: ActiveOperationStatus = resolveActiveOperationStatus({
		activeOperationId,
		factsReady,
		isPaused: isMoyenUnavailable(myAssignment, activeStatuses),
		hasAssignment: Boolean(myAssignment),
		sdkTracking: sdkTracking ?? false,
		lastReportedAt: lastReportedAt ?? null,
		pendingRecordCount: pendingRecordCount ?? 0,
		now: new Date(),
	})
	return { activeOperationId, activeOperationName, activeStatus }
}
