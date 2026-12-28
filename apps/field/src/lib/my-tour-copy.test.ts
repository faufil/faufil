import { clearMockAsyncStorage } from './async-storage-fake.test-helpers'

import { WIPED_STORAGE_KEYS } from './local-wipe-storage-keys'
import {
	MY_TOUR_COPY_MAX_AGE_MS,
	type MyTourScope,
	buildMyTourCopy,
	clearMyTourCopy,
	loadMyTourCopy,
	parseMyTourCopy,
	saveMyTourCopy,
	usableMyTourCopy,
} from './my-tour-copy'

const scope: MyTourScope = {
	server: 'https://api.example.org',
	userId: 'me',
	operationId: 'op-1',
	assetId: 'asset-mine',
}

const leg = (poiId: string) => ({
	poiId,
	status: 'ok',
	geometry: { type: 'LineString', coordinates: [[5, 45]] },
	durationSeconds: 60,
	distanceMeters: 100,
	ascentMeters: 3,
	steps: [{ instruction: 'Tourner à gauche' }],
})
const head = { id: 'dispatch-mine', assetId: 'asset-mine', poiId: 'poi-a', arrivedAt: null }
const myTour = {
	assetId: 'asset-mine',
	head,
	stops: [{ id: 'stop-1', assetId: 'asset-mine', poiId: 'poi-b', rank: 1 }],
	legs: [leg('poi-b')],
}
const otherTour = {
	assetId: 'asset-other',
	head: { id: 'dispatch-other', assetId: 'asset-other', poiId: 'poi-x', arrivedAt: null },
	stops: [{ id: 'stop-9', assetId: 'asset-other', poiId: 'poi-y', rank: 1 }],
	legs: [leg('poi-y')],
}
const myRoute = { id: 'route-1', poiAssignmentId: 'dispatch-mine', status: 'ok', steps: [] }
const otherRoute = { id: 'route-2', poiAssignmentId: 'dispatch-other', status: 'ok', steps: [] }

function build(overrides: Partial<Parameters<typeof buildMyTourCopy>[0]> = {}) {
	return buildMyTourCopy({
		scope,
		tours: [otherTour, myTour],
		destination: head,
		routes: [otherRoute, myRoute],
		now: 1_000,
		...overrides,
	})
}

function builtCopy() {
	const copy = build()
	if (!copy) throw new Error('expected a copy')
	return copy
}

describe('buildMyTourCopy', () => {
	it("keeps the caller's own Tour, its Dépêche and its route", () => {
		const copy = build()
		expect(copy?.tour).toEqual(myTour)
		expect(copy?.destination).toEqual(head)
		expect(copy?.routes).toEqual([myRoute])
		expect(copy?.savedAt).toBe(1_000)
	})

	it('stores nothing about another Moyen', () => {
		const stored = JSON.stringify(build())
		for (const foreign of ['asset-other', 'dispatch-other', 'poi-x', 'poi-y', 'route-2']) {
			expect(stored).not.toContain(foreign)
		}
	})

	it('returns null when the server has no Tour for this Moyen', () => {
		expect(build({ tours: [otherTour] })).toBeNull()
	})

	it('returns null for a Tour emptied on the server', () => {
		expect(build({ tours: [{ ...myTour, head: null, stops: [], legs: [] }] })).toBeNull()
	})

	it('keeps a Tour between two points (no head, planned stops left)', () => {
		expect(build({ tours: [{ ...myTour, head: null }], destination: null })?.routes).toEqual([])
	})

	it("drops a destination that isn't this Moyen's", () => {
		expect(build({ destination: otherTour.head })?.destination).toBeNull()
	})
})

describe('parseMyTourCopy', () => {
	it('reads back what was written', () => {
		const copy = build()
		expect(parseMyTourCopy(JSON.stringify(copy))).toEqual(copy)
	})

	it.each([
		['nothing', null],
		['unreadable text', '{not json'],
		['an older format', JSON.stringify({ ...build(), version: 0 })],
		['a copy without a Tour', JSON.stringify({ ...build(), tour: null })],
		[
			'a copy with stops that are not a list',
			JSON.stringify({ ...build(), tour: { ...myTour, stops: 3 } }),
		],
		['a copy without scope', JSON.stringify({ ...build(), scope: undefined })],
	])('ignores %s', (_label, raw) => {
		expect(parseMyTourCopy(raw)).toBeNull()
	})
})

describe('usableMyTourCopy: when the copy is thrown away', () => {
	const copy = builtCopy()
	const now = 2_000

	it('is kept for the same account, server, Operation and Moyen', () => {
		expect(usableMyTourCopy(copy, scope, now)).toBe(copy)
	})

	it('is kept while the Moyen is not known yet', () => {
		expect(usableMyTourCopy(copy, { ...scope, assetId: null }, now)).toBe(copy)
	})

	it.each([
		['another account', { userId: 'someone-else' }],
		['another server', { server: 'https://other.example.org' }],
		['another Operation', { operationId: 'op-2' }],
		['another Moyen', { assetId: 'asset-other' }],
	])('is dropped on %s', (_label, change) => {
		expect(usableMyTourCopy(copy, { ...scope, ...change }, now)).toBeNull()
	})

	it('is dropped after 7 days, like the rest of the cache', () => {
		expect(usableMyTourCopy(copy, scope, copy.savedAt + MY_TOUR_COPY_MAX_AGE_MS)).toBe(copy)
		expect(usableMyTourCopy(copy, scope, copy.savedAt + MY_TOUR_COPY_MAX_AGE_MS + 1)).toBeNull()
	})
})

describe('storage', () => {
	beforeEach(() => clearMockAsyncStorage())

	it('saves, loads and clears the copy', async () => {
		const copy = builtCopy()
		await saveMyTourCopy(copy)
		expect(await loadMyTourCopy()).toEqual(copy)
		await clearMyTourCopy()
		expect(await loadMyTourCopy()).toBeNull()
	})

	it('is erased by sign-out, account deletion and « Effacer les données locales »', () => {
		expect(WIPED_STORAGE_KEYS).toContain('faufil-field-my-tour')
	})
})
