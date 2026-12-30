import type { OperationStatus } from '@faufil/domain'

import { type PlannedEndOperation, operationRefetchInterval } from './operation-planned-end'

// The banner under the Operation header around its opening: « en préparation » until an
// Admin opens it, then how many Moyens already send their position, for an hour at most.

// A status change by someone else is not broadcast: the screen reads the Operation again
// this often while it is in preparation, as it does past a trial's planned end.
export const PREPARING_REFETCH_MS = 30_000
export const OPENED_BANNER_MS = 60 * 60 * 1000

// `refetchInterval` of `operation.get`: every 30 s in preparation, otherwise the planned end's.
export function workspaceOperationRefetchInterval(
	operation: (PlannedEndOperation & { status: OperationStatus }) | null | undefined,
	nowMs: number,
): number | false {
	if (operation?.status === 'PREPARING') return PREPARING_REFETCH_MS
	return operationRefetchInterval(operation, nowMs)
}

export interface OpeningCoverageInput {
	assetIds: readonly string[]
	// Moyens with an active Assignment, then with a live beacon.
	crewAssetIds: Iterable<string>
	beaconAssetIds: Iterable<string>
	// A reading from a phone or a beacon since the opening, from the server or the live feed.
	sendingAssetIds: Iterable<string>
}

export interface OpeningCoverage {
	total: number
	sending: number
	missingIds: string[]
}

// A Moyen with neither a person nor a beacon will never send anything: it is not counted.
export function openingCoverage(input: OpeningCoverageInput): OpeningCoverage {
	const sources = new Set([...input.crewAssetIds, ...input.beaconAssetIds])
	const sending = new Set(input.sendingAssetIds)
	const counted = input.assetIds.filter((id) => sources.has(id))
	const missingIds = counted.filter((id) => !sending.has(id))
	return { total: counted.length, sending: counted.length - missingIds.length, missingIds }
}

// A live position counts when it comes from a phone or a beacon (a manual placement has no
// accuracy) and was captured after the opening.
export function isLiveReadingSinceOpening(
	position: { accuracy: number | null; lastCapturedAt: string | Date },
	activatedAt: string | Date,
): boolean {
	return (
		position.accuracy !== null &&
		new Date(position.lastCapturedAt).getTime() >= new Date(activatedAt).getTime()
	)
}

export function showOpenedBanner(
	coverage: OpeningCoverage,
	activatedAt: string | Date,
	nowMs: number,
	dismissed: boolean,
): boolean {
	if (dismissed || coverage.total === 0 || coverage.missingIds.length === 0) return false
	return nowMs - new Date(activatedAt).getTime() < OPENED_BANNER_MS
}

// The cross is remembered in this browser, for this Operation.
const dismissKey = (operationId: string) => `faufil-opened-banner-dismissed-${operationId}`

export function isOpenedBannerDismissed(operationId: string): boolean {
	try {
		return window.localStorage.getItem(dismissKey(operationId)) === '1'
	} catch {
		return false
	}
}

export function dismissOpenedBanner(operationId: string): void {
	try {
		window.localStorage.setItem(dismissKey(operationId), '1')
	} catch {
		// Storage refused (private window): the banner still closes for this visit.
	}
}
