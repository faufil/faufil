import TestRenderer, { act } from 'react-test-renderer'

import { markOwnTourGesture } from '../lib/tour-own-gesture'
import { useMyTour } from './useMyTour'

// `useQuery` is replaced by a lookup on the key each trpc stub hands out, so a test drives
// the hook by changing `data` and re-rendering, with no network or timers involved.
let mockData: Record<string, unknown> = {}
jest.mock('@tanstack/react-query', () => ({
	useQuery: (options: { queryKey: string[] }) => {
		const value = mockData[options.queryKey[0] as string]
		return { data: value, isSuccess: value !== undefined }
	},
	useQueryClient: () => ({ invalidateQueries: jest.fn() }),
}))
jest.mock('../lib/trpc', () => {
	const endpoint = (key: string) => ({ queryOptions: () => ({ queryKey: [key] }) })
	return {
		useTRPC: () => ({
			assignment: { myCurrent: endpoint('assignment') },
			tour: { list: endpoint('tours') },
			poi: { list: endpoint('pois') },
		}),
	}
})
jest.mock('./useFieldSession', () => ({
	useFieldSession: () => ({ session: { user: { id: 'me' } } }),
}))
jest.mock('./useFieldRealtimeEvent', () => ({ useFieldRealtimeEvent: jest.fn() }))

const pois = [
	{ id: 'a', name: 'A', lat: 45, lon: 5 },
	{ id: 'b', name: 'B', lat: 45.001, lon: 5 },
	{ id: 'c', name: 'C', lat: 45.002, lon: 5 },
]
const stop = (id: string, poiId: string, rank: number, createdByUserId = 'me') => ({
	id,
	poiId,
	rank,
	pinned: false,
	createdByUserId,
})
const tours = (head: { poiId: string; arrivedAt: string | null } | null, stops: unknown[] = []) => [
	{ assetId: 'asset-1', head, stops },
]

let result: ReturnType<typeof useMyTour> | undefined
function Probe() {
	result = useMyTour({ operationId: 'op', lastReading: null })
	return null
}

let renderer: TestRenderer.ReactTestRenderer | null = null
function show(next: unknown) {
	mockData = { assignment: { assetId: 'asset-1' }, pois, tours: next }
	act(() => {
		if (renderer) renderer.update(<Probe />)
		else renderer = TestRenderer.create(<Probe />)
	})
}

beforeEach(() => {
	renderer = null
	markOwnTourGesture(0)
})

describe('useMyTour change line', () => {
	it('shows no change on the first snapshot', () => {
		show(tours({ poiId: 'a', arrivedAt: null }, [stop('s1', 'b', 1, 'pc')]))
		expect(result?.change).toBeNull()
	})

	it('reports a POI added by someone else', () => {
		show(tours({ poiId: 'a', arrivedAt: null }, [stop('s1', 'b', 1, 'pc')]))
		show(
			tours({ poiId: 'a', arrivedAt: null }, [stop('s1', 'b', 1, 'pc'), stop('s2', 'c', 2, 'pc')]),
		)
		expect(result?.change).toEqual({ added: 1, removed: 0, reordered: false })
	})

	it('reports a reorder and a removal', () => {
		show(tours({ poiId: 'a', arrivedAt: null }, [stop('s1', 'b', 1), stop('s2', 'c', 2)]))
		show(tours({ poiId: 'a', arrivedAt: null }, [stop('s1', 'b', 2), stop('s2', 'c', 1)]))
		expect(result?.change).toEqual({ added: 0, removed: 0, reordered: true })
		show(tours({ poiId: 'a', arrivedAt: null }, [stop('s2', 'c', 1)]))
		expect(result?.change).toEqual({ added: 0, removed: 1, reordered: false })
	})

	it('ignores the echo of the crew own gesture', () => {
		show(tours({ poiId: 'a', arrivedAt: null }, [stop('s1', 'b', 1)]))
		markOwnTourGesture()
		show(tours({ poiId: 'a', arrivedAt: null }, [stop('s1', 'b', 1), stop('s2', 'c', 2)]))
		expect(result?.change).toBeNull()
	})
})

describe('useMyTour phase', () => {
	it('says « Tournée terminée » after a real Tournée is driven to its end', () => {
		show(tours({ poiId: 'a', arrivedAt: null }, [stop('s1', 'b', 1)]))
		show(tours({ poiId: 'b', arrivedAt: '2026-01-01T10:00:00Z' }, []))
		expect(result?.view.phase).toBe('finished')
	})

	it('treats a lone Dépêche arriving after a finished Tournée as an ordinary arrival', () => {
		show(tours({ poiId: 'a', arrivedAt: null }, [stop('s1', 'b', 1)]))
		show(tours({ poiId: 'b', arrivedAt: '2026-01-01T10:00:00Z' }, []))
		expect(result?.view.phase).toBe('finished')
		show(tours({ poiId: 'c', arrivedAt: null }, []))
		expect(result?.view.phase).toBe('hidden')
		show(tours({ poiId: 'c', arrivedAt: '2026-01-01T11:00:00Z' }, []))
		expect(result?.view.phase).not.toBe('finished')
	})
})
