import { resolveFieldSession } from './field-session'

interface FakeSession {
	id: string
}

const LIVE: FakeSession = { id: 'live' }
const CACHED: FakeSession = { id: 'cached' }

describe('resolveFieldSession', () => {
	it('shows the live session whenever there is one, cache or no cache', () => {
		expect(
			resolveFieldSession({
				isPending: false,
				liveSession: LIVE,
				liveError: null,
				cachedSession: null,
			}),
		).toEqual({ session: LIVE, source: 'live', revokeCache: false })
		expect(
			resolveFieldSession({
				isPending: false,
				liveSession: LIVE,
				liveError: null,
				cachedSession: CACHED,
			}),
		).toEqual({ session: LIVE, source: 'live', revokeCache: false })
	})

	it('shows the cached session while the live check is still pending', () => {
		expect(
			resolveFieldSession({
				isPending: true,
				liveSession: null,
				liveError: null,
				cachedSession: CACHED,
			}),
		).toEqual({ session: CACHED, source: 'cached', revokeCache: false })
	})

	it('shows nothing, without revoking, while pending and no cache exists', () => {
		expect(
			resolveFieldSession({
				isPending: true,
				liveSession: null,
				liveError: null,
				cachedSession: null,
			}),
		).toEqual({ session: null, source: 'none', revokeCache: false })
	})

	it('keeps the cached session on a timeout/thrown fetch (no HTTP status at all)', () => {
		expect(
			resolveFieldSession({
				isPending: false,
				liveSession: null,
				liveError: {},
				cachedSession: CACHED,
			}),
		).toEqual({ session: CACHED, source: 'cached', revokeCache: false })
	})

	it('keeps the cached session on a 5xx (a real answer, but not a verdict)', () => {
		expect(
			resolveFieldSession({
				isPending: false,
				liveSession: null,
				liveError: { status: 503 },
				cachedSession: CACHED,
			}),
		).toEqual({ session: CACHED, source: 'cached', revokeCache: false })
	})

	it('shows nothing, without revoking, on a timeout/5xx when there is nothing cached', () => {
		expect(
			resolveFieldSession({
				isPending: false,
				liveSession: null,
				liveError: { status: 503 },
				cachedSession: null,
			}),
		).toEqual({ session: null, source: 'none', revokeCache: false })
	})

	it('revokes the cache on a 401 — the server rejected this token outright', () => {
		expect(
			resolveFieldSession({
				isPending: false,
				liveSession: null,
				liveError: { status: 401 },
				cachedSession: CACHED,
			}),
		).toEqual({ session: null, source: 'none', revokeCache: true })
	})

	it('revokes the cache on a clean "no session" answer with no error at all', () => {
		expect(
			resolveFieldSession({
				isPending: false,
				liveSession: null,
				liveError: null,
				cachedSession: CACHED,
			}),
		).toEqual({ session: null, source: 'none', revokeCache: true })
	})

	it('never asks to revoke a cache that was already empty', () => {
		expect(
			resolveFieldSession({
				isPending: false,
				liveSession: null,
				liveError: { status: 401 },
				cachedSession: null,
			}),
		).toEqual({ session: null, source: 'none', revokeCache: false })
		expect(
			resolveFieldSession({
				isPending: false,
				liveSession: null,
				liveError: null,
				cachedSession: null,
			}),
		).toEqual({ session: null, source: 'none', revokeCache: false })
	})
})
