import { clearMockAsyncStorage } from '../lib/async-storage-fake.test-helpers'

import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import TestRenderer, { act } from 'react-test-renderer'

import { type MyTourCopy, loadMyTourCopy, saveMyTourCopy } from '../lib/my-tour-copy'
import { useMyTourCopy } from './useMyTourCopy'

const SERVER = 'https://api.example.org'
const key = (name: string) => [[name], { input: { operationId: 'op-1' }, type: 'query' }]
const keys = {
	assignment: key('assignment.myCurrent'),
	tours: key('tour.list'),
	destination: key('poiAssignment.myCurrent'),
	routes: key('poiAssignment.listRoutes'),
}
// A fetch that never answers: the phone has no network.
const offline = () => new Promise<never>(() => {})

jest.mock('../lib/trpc', () => {
	const endpoint = (name: string) => ({
		queryKey: () => key(name),
		queryOptions: () => ({ queryKey: key(name), queryFn: offline }),
	})
	return {
		useTRPC: () => ({
			assignment: { myCurrent: endpoint('assignment.myCurrent') },
			tour: { list: endpoint('tour.list') },
			poiAssignment: {
				myCurrent: endpoint('poiAssignment.myCurrent'),
				listRoutes: endpoint('poiAssignment.listRoutes'),
			},
		}),
	}
})
jest.mock('./useFieldSession', () => ({
	useFieldSession: () => ({ session: { user: { id: 'me' } } }),
}))
jest.mock('../lib/server-profile', () => ({
	useServerProfile: () => ({ profile: { apiUrl: 'https://api.example.org' } }),
}))

const head = { id: 'dispatch-1', assetId: 'asset-mine', poiId: 'poi-a', arrivedAt: null }
const tour = (stops: string[]) => ({
	assetId: 'asset-mine',
	head,
	stops: stops.map((poiId, index) => ({ id: `stop-${poiId}`, poiId, rank: index + 1 })),
	legs: stops.map((poiId) => ({ poiId, status: 'ok' })),
})
const route = { id: 'route-1', poiAssignmentId: 'dispatch-1', status: 'ok' }

function storedCopy(overrides: Partial<MyTourCopy> = {}): MyTourCopy {
	return {
		version: 1,
		savedAt: Date.now() - 60_000,
		scope: { server: SERVER, userId: 'me', operationId: 'op-1', assetId: 'asset-mine' },
		tour: tour(['poi-b', 'poi-c']),
		destination: head,
		routes: [route],
		...overrides,
	} as unknown as MyTourCopy
}

function Probe() {
	useMyTourCopy('op-1')
	return null
}

let queryClient: QueryClient
let renderer: TestRenderer.ReactTestRenderer | null

async function mount(assetId: string | null = 'asset-mine') {
	queryClient.setQueryData(keys.assignment, assetId ? { assetId } : null)
	await act(async () => {
		renderer = TestRenderer.create(
			<QueryClientProvider client={queryClient}>
				<Probe />
			</QueryClientProvider>,
		)
	})
}

// A server answer, as a refetch brings it (not a local `setQueryData`).
async function serverAnswers(queryKey: unknown[], data: unknown) {
	await act(async () => {
		await queryClient.fetchQuery({ queryKey, queryFn: async () => data })
	})
}

beforeEach(() => {
	clearMockAsyncStorage()
	queryClient = new QueryClient({
		defaultOptions: { queries: { retry: false, gcTime: Number.POSITIVE_INFINITY } },
	})
	renderer = null
})
afterEach(() => {
	act(() => renderer?.unmount())
	queryClient.clear()
})

describe('useMyTourCopy', () => {
	it('shows the stored Tour when the app reopens without network', async () => {
		await saveMyTourCopy(storedCopy())
		await mount()
		expect(queryClient.getQueryData(keys.tours)).toEqual([tour(['poi-b', 'poi-c'])])
		expect(queryClient.getQueryData(keys.destination)).toEqual(head)
		expect(queryClient.getQueryData(keys.routes)).toEqual([route])
	})

	it('leaves a fresher server answer alone', async () => {
		await saveMyTourCopy(storedCopy())
		queryClient.setQueryData(keys.tours, [tour(['poi-z'])])
		await mount()
		expect(queryClient.getQueryData(keys.tours)).toEqual([tour(['poi-z'])])
	})

	it('erases the copy of another Moyen and shows nothing from it', async () => {
		await saveMyTourCopy(storedCopy())
		await mount('asset-new')
		expect(queryClient.getQueryData(keys.tours)).toBeUndefined()
		expect(await loadMyTourCopy()).toBeNull()
	})

	it('erases the copy when the crew member has no Moyen any more', async () => {
		await saveMyTourCopy(storedCopy())
		await mount(null)
		expect(await loadMyTourCopy()).toBeNull()
	})

	it('erases the copy of another Operation', async () => {
		const copy = storedCopy()
		await saveMyTourCopy({ ...copy, scope: { ...copy.scope, operationId: 'op-2' } })
		await mount()
		expect(queryClient.getQueryData(keys.tours)).toBeUndefined()
		expect(await loadMyTourCopy()).toBeNull()
	})

	it('back online, a Tour changed at the PC replaces the copy, without mixing', async () => {
		await saveMyTourCopy(storedCopy())
		await mount()
		const changed = tour(['poi-d'])
		await serverAnswers(keys.routes, [])
		await serverAnswers(keys.tours, [changed, { assetId: 'asset-other', head: null, stops: [] }])
		expect(queryClient.getQueryData(keys.tours)).toEqual([
			changed,
			{ assetId: 'asset-other', head: null, stops: [] },
		])
		const saved = await loadMyTourCopy()
		expect(saved?.tour).toEqual(changed)
		expect(saved?.routes).toEqual([])
		expect(JSON.stringify(saved)).not.toContain('asset-other')
	})

	it('writes the Tour the server sends, for the next restart', async () => {
		await mount()
		await serverAnswers(keys.destination, head)
		await serverAnswers(keys.routes, [route, { id: 'r2', poiAssignmentId: 'dispatch-other' }])
		await serverAnswers(keys.tours, [tour(['poi-b'])])
		const saved = await loadMyTourCopy()
		expect(saved?.tour).toEqual(tour(['poi-b']))
		expect(saved?.routes).toEqual([route])
		expect(saved?.scope).toEqual({
			server: SERVER,
			userId: 'me',
			operationId: 'op-1',
			assetId: 'asset-mine',
		})
	})

	it('erases the copy when the server confirms an empty Tour', async () => {
		await saveMyTourCopy(storedCopy())
		await mount()
		await serverAnswers(keys.tours, [])
		expect(await loadMyTourCopy()).toBeNull()
	})
})
