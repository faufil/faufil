// Review — proves the fix for the gap the review found: without a `gcTime`
// floor on the whitelisted queries, react-query's default 5-minute `gcTime` evicts a
// zero-observer query from the in-memory cache long before `QUERY_CACHE_MAX_AGE_MS`
// (7 days) ever gets a say, silently dropping it from the *next* persisted snapshot.
import { createFieldQueryClient } from './query-client'
import { QUERY_CACHE_MAX_AGE_MS } from './query-persistence'
import { __resetSessionRevocationForTests, isSessionRevoked } from './session-revocation-store'

describe('createFieldQueryClient — gcTime floor on persisted queries', () => {
	beforeEach(() => {
		jest.useFakeTimers()
	})

	afterEach(() => {
		jest.useRealTimers()
	})

	it('keeps a whitelisted query in cache with zero observers past the default 5-minute gcTime', () => {
		const queryClient = createFieldQueryClient()

		queryClient.setQueryData([['poi', 'list'], { input: { operationId: 'op-1' } }], [])

		jest.advanceTimersByTime(5 * 60 * 1000 + 1)

		expect(queryClient.getQueryData([['poi', 'list'], { input: { operationId: 'op-1' } }])).toEqual(
			[],
		)
	})

	it('evicts a non-whitelisted query at the default 5-minute gcTime', () => {
		const queryClient = createFieldQueryClient()

		queryClient.setQueryData(
			[['position', 'listMyOrganizationCurrentAssets'], { input: { operationId: 'op-1' } }],
			[],
		)

		jest.advanceTimersByTime(5 * 60 * 1000 + 1)

		expect(
			queryClient.getQueryData([
				['position', 'listMyOrganizationCurrentAssets'],
				{ input: { operationId: 'op-1' } },
			]),
		).toBeUndefined()
	})

	it('still holds a whitelisted query just before the 7-day maxAge-aligned gcTime elapses', () => {
		const queryClient = createFieldQueryClient()

		queryClient.setQueryData([['zone', 'list'], { input: { operationId: 'op-1' } }], [])

		jest.advanceTimersByTime(QUERY_CACHE_MAX_AGE_MS - 1000)

		expect(
			queryClient.getQueryData([['zone', 'list'], { input: { operationId: 'op-1' } }]),
		).toEqual([])
	})
})

// /4 — a `SESSION_REVOKED` error can land from any query or
// mutation, so the trip has to be wired at the QueryClient level rather than at each
// call site. Real `fetchQuery`/mutation execution below, not a direct call into the
// cache's own `onError`, so this also proves the wiring actually reaches it.
describe('createFieldQueryClient — SESSION_REVOKED trips the session-revocation store', () => {
	beforeEach(() => {
		__resetSessionRevocationForTests()
	})

	it('trips on a query failing with SESSION_REVOKED', async () => {
		const queryClient = createFieldQueryClient()

		await queryClient
			.fetchQuery({
				queryKey: ['test-session-revoked-query'],
				queryFn: () => Promise.reject({ data: { sessionRevokedCode: 'SESSION_REVOKED' } }),
				retry: false,
			})
			.catch(() => {})

		expect(isSessionRevoked()).toBe(true)
	})

	it('trips on a mutation failing with SESSION_REVOKED', async () => {
		const queryClient = createFieldQueryClient()
		const mutation = queryClient.getMutationCache().build(queryClient, {
			mutationFn: () => Promise.reject({ data: { sessionRevokedCode: 'SESSION_REVOKED' } }),
		})

		await mutation.execute(undefined).catch(() => {})

		expect(isSessionRevoked()).toBe(true)
	})

	it('does not trip on an ordinary query failure', async () => {
		const queryClient = createFieldQueryClient()

		await queryClient
			.fetchQuery({
				queryKey: ['test-ordinary-failure'],
				queryFn: () => Promise.reject({ data: { code: 'UNAUTHORIZED', httpStatus: 401 } }),
				retry: false,
			})
			.catch(() => {})

		expect(isSessionRevoked()).toBe(false)
	})
})
