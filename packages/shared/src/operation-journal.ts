// Extends Journal coverage: `operation.update` wrote nothing to the
// Journal before this. Split out of `routers/operation.ts` (which was
// growing past its file-size budget) as its own cohesive unit — same "pure
// function + its test" shape as `apps/command/src/lib/` and
// `poi-assignment-arrival.ts` — rather than left inline.
//
// Server-written Journal descriptions are hardcoded French, same precedent
// as assignment.ts/zone.ts, independent of the client's i18n strings (which
// the vocabulary below is copied from, not read from).
import { describeOperationSettingsChanges } from './operation-journal-settings'
import { logSystemEvent } from './system-journal'

const OPERATION_STATUS_LABELS: Record<'PREPARING' | 'ACTIVE' | 'CLOSED', string> = {
	PREPARING: 'Préparation',
	ACTIVE: 'Ouverte',
	CLOSED: 'Clôturée',
}

export interface OperationJournalExisting {
	status: 'PREPARING' | 'ACTIVE' | 'CLOSED'
	name: string
	selfServiceAssetChangeEnabled: boolean
	fieldRepliesEnabled: boolean
	sosEnabled: boolean
	soloOutingEnabled: boolean
	soloCheckInIntervalMinutes: number
	soloGraceMinutes: number
	soloSignalLostMinutes: number
	soloNoMovementEnabled: boolean
	soloNoMovementMinutes: number
	batteryLowThresholdPercent: number
	fieldPoiCreationEnabled: boolean
	fieldPoiSelfAssignmentEnabled: boolean
	fieldTourReorderEnabled: boolean
	tourAutoAdvanceEnabled: boolean
	dangerousPoiAvoidanceRadiusMeters: number
	perimeterWest: number | null
	perimeterSouth: number | null
	perimeterEast: number | null
	perimeterNorth: number | null
}

export interface OperationJournalChanges {
	status?: 'PREPARING' | 'ACTIVE' | 'CLOSED'
	name?: string
	selfServiceAssetChangeEnabled?: boolean
	fieldRepliesEnabled?: boolean
	sosEnabled?: boolean
	soloOutingEnabled?: boolean
	soloCheckInIntervalMinutes?: number
	soloGraceMinutes?: number
	soloSignalLostMinutes?: number
	soloNoMovementEnabled?: boolean
	soloNoMovementMinutes?: number
	batteryLowThresholdPercent?: number
	fieldPoiCreationEnabled?: boolean
	fieldPoiSelfAssignmentEnabled?: boolean
	fieldTourReorderEnabled?: boolean
	tourAutoAdvanceEnabled?: boolean
	dangerousPoiAvoidanceRadiusMeters?: number
}

export interface OperationJournalPerimeter {
	west: number
	south: number
	east: number
	north: number
}

// Pure — no I/O — so it can be unit-tested directly instead of only through
// an integration test hitting a real Journal table.
export function buildOperationJournalDescriptions(
	existing: OperationJournalExisting,
	changes: OperationJournalChanges,
	perimeter: OperationJournalPerimeter | null | undefined,
): { statusDescription: string | null; settingsDescription: string | null } {
	const statusDescription =
		changes.status !== undefined && changes.status !== existing.status
			? `Statut : ${OPERATION_STATUS_LABELS[existing.status]} → ${OPERATION_STATUS_LABELS[changes.status]}.`
			: null
	const settingsChanges = describeOperationSettingsChanges(existing, changes, perimeter)

	return {
		statusDescription,
		settingsDescription: settingsChanges.length > 0 ? settingsChanges.join(' ') : null,
	}
}

// After the write, never before (a rejected `operation.update` call must
// leave no trace): a status transition is its own code (sought
// independently of settings), everything else lands in one enumerating
// OPERATION_SETTINGS_CHANGED entry so a multi-field save doesn't spam the
// Journal with one line per column. No targetType/targetId — the target is
// the Operation itself, already carried by operationId. Fire-and-forget,
// same as every other `logSystemEvent` call site.
export function logOperationUpdateJournal(input: {
	operationId: string
	actorId: string
	existing: OperationJournalExisting
	changes: OperationJournalChanges
	perimeter: OperationJournalPerimeter | null | undefined
}): void {
	const { statusDescription, settingsDescription } = buildOperationJournalDescriptions(
		input.existing,
		input.changes,
		input.perimeter,
	)
	if (statusDescription) {
		logSystemEvent({
			operationId: input.operationId,
			actorId: input.actorId,
			code: 'OPERATION_STATUS_CHANGED',
			description: statusDescription,
			visibility: 'OPERATION',
		})
	}
	if (settingsDescription) {
		logSystemEvent({
			operationId: input.operationId,
			actorId: input.actorId,
			code: 'OPERATION_SETTINGS_CHANGED',
			description: settingsDescription,
			visibility: 'OPERATION',
		})
	}
}
