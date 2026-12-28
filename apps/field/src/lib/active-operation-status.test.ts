import {
	type ActiveOperationStatus,
	TRANSMISSION_FRESHNESS_MS,
	disconnectedNoticeMessageKey,
	isRowActive,
	resolveActiveOperationStatus,
	rowBadgeMessageKey,
} from './active-operation-status'

const NOW = new Date('2026-08-19T12:00:00.000Z')
const FRESH = new Date(NOW.getTime() - 30_000) // well inside the freshness window
const STALE = new Date(NOW.getTime() - (TRANSMISSION_FRESHNESS_MS + 1))

// Every field this base carries makes 'transmitting' true; each test below flips exactly
// one to isolate what it covers.
const BASE_READY_INPUT = {
	activeOperationId: 'op-1',
	factsReady: true,
	isPaused: false,
	hasAssignment: true,
	sdkTracking: true,
	lastReportedAt: FRESH,
	pendingRecordCount: 0,
	now: NOW,
}

// On an app whose entire reason to exist is position transmission, "am I on?"
// is the one question the operations list must never leave ambiguous, and it must never
// answer from intent alone — only from facts the device actually observed.
describe('resolveActiveOperationStatus', () => {
	it('reports transmitting when tracked, unpaused, assigned, SDK running, and a batch was retained recently', () => {
		expect(resolveActiveOperationStatus(BASE_READY_INPUT)).toEqual({
			kind: 'transmitting',
			operationId: 'op-1',
		})
	})

	// A paused Moyen deliberately cuts position. The user is still engaged
	// here, just not emitting; telling them they are disconnected from everything would be
	// wrong, and telling them they are transmitting would be a lie.
	it('distinguishes a paused Moyen from any other silence', () => {
		expect(resolveActiveOperationStatus({ ...BASE_READY_INPUT, isPaused: true })).toEqual({
			kind: 'paused',
			operationId: 'op-1',
		})
	})

	it('reports disconnected when nothing is tracked, regardless of every other fact', () => {
		expect(resolveActiveOperationStatus({ ...BASE_READY_INPUT, activeOperationId: null })).toEqual({
			kind: 'disconnected',
		})
	})

	// Point 1 — a missing Assignment is a 2xx-rejected write: the
	// server never records it, so this must not read as "not paused" (the old bug).
	it('reports tracked-silent when there is no Assignment on the tracked Operation', () => {
		expect(resolveActiveOperationStatus({ ...BASE_READY_INPUT, hasAssignment: false })).toEqual({
			kind: 'tracked-silent',
			operationId: 'op-1',
		})
	})

	// Point 2 — SDK stopped or permission pulled: nothing can be emitting.
	it('reports tracked-silent when the SDK is not tracking', () => {
		expect(resolveActiveOperationStatus({ ...BASE_READY_INPUT, sdkTracking: false })).toEqual({
			kind: 'tracked-silent',
			operationId: 'op-1',
		})
	})

	// Point 3 — a dead session (expired or SESSION_REVOKED) uploads nothing further,
	// which surfaces here as the retained-batch mark going stale AND records genuinely
	// backing up in the native queue (nothing is acknowledging them). That backlog is what
	// distinguishes this from the case right below — both see a stale mark, only one
	// of them has evidence delivery actually stalled.
	it('reports tracked-silent once the last retained batch is stale and the native queue has backed-up records', () => {
		expect(
			resolveActiveOperationStatus({
				...BASE_READY_INPUT,
				lastReportedAt: STALE,
				pendingRecordCount: 3,
			}),
		).toEqual({ kind: 'tracked-silent', operationId: 'op-1' })
	})

	// The production bug this fact exists to fix: a device that transmitted fine
	// in the background for an hour, where the mark went stale only because nothing was
	// watching `onHttp` to refresh it (no `MainTabs`, a frozen/absent JS thread), not
	// because delivery actually stopped. The native queue being empty is the tell: nothing
	// failed to deliver. This must read as "we don't know", never as "we watched and
	// nothing arrived" — the exact distinction the module's header comment already draws for
	// the loading-facts case, applied here to a second reason to be unsure.
	it('reports unknown, not tracked-silent, when the mark is stale but the native queue is empty', () => {
		expect(
			resolveActiveOperationStatus({
				...BASE_READY_INPUT,
				lastReportedAt: STALE,
				pendingRecordCount: 0,
			}),
		).toEqual({ kind: 'unknown', operationId: 'op-1' })
	})

	it('reports tracked-silent when no batch was ever retained', () => {
		expect(resolveActiveOperationStatus({ ...BASE_READY_INPUT, lastReportedAt: null })).toEqual({
			kind: 'tracked-silent',
			operationId: 'op-1',
		})
	})

	// A batch retained exactly at the threshold is still fresh; the cutoff excludes only
	// what's strictly older, so a caller doesn't have to reason about a fencepost.
	it('treats a batch retained exactly at the freshness boundary as still fresh', () => {
		const atBoundary = new Date(NOW.getTime() - TRANSMISSION_FRESHNESS_MS)
		expect(
			resolveActiveOperationStatus({ ...BASE_READY_INPUT, lastReportedAt: atBoundary }),
		).toEqual({ kind: 'transmitting', operationId: 'op-1' })
	})

	// The first render, before `lastReportedAt`/SDK state/`assignment.myCurrent`
	// have loaded, must not assert anything about emission — not "transmitting", not even
	// "tracked-silent" (which would itself be a guess about a cause not yet known).
	it('reports unknown while facts have not finished loading, ignoring their default values', () => {
		expect(
			resolveActiveOperationStatus({
				...BASE_READY_INPUT,
				factsReady: false,
				hasAssignment: false,
				sdkTracking: false,
				lastReportedAt: null,
			}),
		).toEqual({ kind: 'unknown', operationId: 'op-1' })
	})

	// Disconnected wins even before facts load: there is nothing to resolve if no
	// Operation is tracked at all.
	it('reports disconnected rather than unknown when there is no tracked Operation', () => {
		expect(
			resolveActiveOperationStatus({
				...BASE_READY_INPUT,
				activeOperationId: null,
				factsReady: false,
			}),
		).toEqual({ kind: 'disconnected' })
	})
})

describe('isRowActive', () => {
	const transmitting: ActiveOperationStatus = { kind: 'transmitting', operationId: 'op-1' }

	// App Terrain tracks exactly one Operation at a time; the UI must not be able to
	// suggest otherwise, so only one row can ever match.
	it('matches only the tracked Operation', () => {
		expect(isRowActive(transmitting, 'op-1')).toBe(true)
		expect(isRowActive(transmitting, 'op-2')).toBe(false)
	})

	it('matches nothing at all when disconnected', () => {
		expect(isRowActive({ kind: 'disconnected' }, 'op-1')).toBe(false)
	})

	// Still the tracked row while unresolved — the row itself is known, only its badge
	// isn't yet.
	it('matches the tracked Operation even while unknown', () => {
		expect(isRowActive({ kind: 'unknown', operationId: 'op-1' }, 'op-1')).toBe(true)
	})
})

describe('what the list shows', () => {
	it('badges the tracked row, and only it', () => {
		const status: ActiveOperationStatus = { kind: 'transmitting', operationId: 'op-1' }

		expect(rowBadgeMessageKey(status, 'op-1')).toBe('field.operations.transmittingHere')
		expect(rowBadgeMessageKey(status, 'op-2')).toBeNull()
	})

	it('badges a paused row differently from a transmitting one', () => {
		expect(rowBadgeMessageKey({ kind: 'paused', operationId: 'op-1' }, 'op-1')).toBe(
			'field.operations.pausedHere',
		)
	})

	// The new silent-but-tracked state gets its own copy, distinct from both
	// 'transmitting' and the explicit 'paused' one.
	it('badges a tracked-silent row with its own key', () => {
		expect(rowBadgeMessageKey({ kind: 'tracked-silent', operationId: 'op-1' }, 'op-1')).toBe(
			'field.operations.trackedSilentHere',
		)
	})

	// The state that must render nothing rather than guess.
	it('shows no badge at all while unknown', () => {
		expect(rowBadgeMessageKey({ kind: 'unknown', operationId: 'op-1' }, 'op-1')).toBeNull()
	})

	// The absence has to be stated, not left as the lack of a badge — which is exactly
	// what the list did before and what made it ambiguous.
	it('shows the disconnected notice only when nothing is tracked', () => {
		expect(disconnectedNoticeMessageKey({ kind: 'disconnected' })).toBe(
			'field.operations.disconnectedFromAll',
		)
		expect(disconnectedNoticeMessageKey({ kind: 'transmitting', operationId: 'op-1' })).toBeNull()
		// Paused is not disconnected: the row badge already says where and in what state.
		expect(disconnectedNoticeMessageKey({ kind: 'paused', operationId: 'op-1' })).toBeNull()
		expect(disconnectedNoticeMessageKey({ kind: 'tracked-silent', operationId: 'op-1' })).toBeNull()
		expect(disconnectedNoticeMessageKey({ kind: 'unknown', operationId: 'op-1' })).toBeNull()
	})
})
