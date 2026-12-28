import { type QueryClient, notifyManager } from '@tanstack/react-query'
import type TestRenderer from 'react-test-renderer'
import { act } from 'react-test-renderer'

import { resetArrivalSignalsForTests } from '../lib/arrival-signal'
import { __resetLiaisonForTests } from '../lib/liaison-store'
import { mockData } from './MapScreen.test-harness'

// What the two Tournée suites of the map share (MapScreen.tour*.test.tsx).
const NOW = '2026-12-21T10:00:00.000Z'

type Head = { id: string; poiId: string; arrivedAt: string | null } | null

export function stopRow(id: string, poiId: string, rank: number) {
	return { id, operationId: 'op', assetId: 'asset-mine', poiId, rank, pinned: false }
}

export function tourOf(
	head: Head,
	stops = [stopRow('stop-1', 'poi-2', 1)],
	assetId = 'asset-mine',
) {
	return {
		assetId,
		head: head && { ...head, assetId, acknowledgedAt: NOW, endedAt: null },
		stops: stops.map((stop) => ({ ...stop, assetId, createdByUserId: null })),
	}
}

export const ROLLING: Head = { id: 'dispatch-1', poiId: 'poi-1', arrivedAt: null }

export function texts(renderer: TestRenderer.ReactTestRenderer) {
	return renderer.root
		.findAll((n) => String(n.type) === 'Text')
		.map((n) => n.children.join(''))
		.join('|')
}

export function byId(renderer: TestRenderer.ReactTestRenderer, testID: string) {
	return renderer.root.findAll((n) => n.props.testID === testID && typeof n.type !== 'string')
}

// What the realtime refresh brings: `tour.list` and `poiAssignment.myCurrent` answered anew.
export async function serverAnswers(queryClient: QueryClient) {
	await act(() => {
		queryClient.setQueryData(['tours'], mockData.tours)
		queryClient.setQueryData(['destination'], mockData.destination)
	})
}

// Three POIs for the Tournée, and a clean arrival signal and Liaison after each test.
export function setUpTourSuite() {
	// react-query notifies on a timer; these suites' cache writes must reach React at once.
	notifyManager.setScheduler((callback) => callback())
	beforeEach(() => {
		const [first] = mockData.pois
		if (!first) throw new Error('harness has no POI fixture')
		mockData.pois = [
			first,
			{ ...first, id: 'poi-2', name: 'Roselière nord' },
			{ ...first, id: 'poi-3', name: 'Héronnière' },
		]
	})
	afterEach(() => {
		resetArrivalSignalsForTests()
		__resetLiaisonForTests()
	})
}
