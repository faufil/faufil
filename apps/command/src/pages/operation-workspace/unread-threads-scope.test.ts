import { renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

// The map badges and the rail counter read `message.threads` with the App PC rule ('ascending')
// that `markThreadRead` clears, or PC-written messages would count, never cleared.

const threadsQueryOptions = vi.fn((input: unknown) => ({ queryKey: ['message.threads', input] }))
let threads: unknown[] = []

vi.mock('@tanstack/react-query', () => ({
	useQuery: (options: { queryKey?: unknown[] }) =>
		options.queryKey?.[0] === 'message.threads' ? { data: threads } : { data: undefined },
	useQueryClient: () => ({ invalidateQueries: vi.fn() }),
}))
vi.mock('@trpc/tanstack-react-query', () => ({ useSubscription: () => undefined }))
vi.mock('@/lib/trpc', () => ({
	useTRPC: () => ({
		message: { threads: { queryOptions: threadsQueryOptions } },
		soloOuting: { listActive: { queryOptions: () => ({ queryKey: ['soloOuting'] }) } },
		alert: { listForOperation: { queryOptions: () => ({ queryKey: ['alert'] }) } },
		operation: { listAlertResponders: { queryOptions: () => ({ queryKey: ['responders'] }) } },
		realtime: { subscribe: { subscriptionOptions: () => ({}) } },
	}),
}))

const { useAssetMarkerBadges } = await import('./use-asset-marker-badges')
const { useUnreadMessagesCount } = await import('./use-unread-messages')

const thread = { targetType: 'asset', targetAssetId: 'b1', unreadCount: 2 }

beforeEach(() => {
	threadsQueryOptions.mockClear()
	threads = [thread]
})

describe('unread scope of message.threads', () => {
	it('map marker badges read the ascending unread count', () => {
		const { result } = renderHook(() =>
			useAssetMarkerBadges({
				operationId: 'op',
				canManage: false,
				assets: [{ id: 'b1', statusId: 's' } as never],
				statusById: new Map(),
				positions: {},
				replay: false,
			}),
		)
		expect(threadsQueryOptions).toHaveBeenCalledWith({
			operationId: 'op',
			unreadScope: 'ascending',
		})
		expect(result.current.badgesByAsset.get('b1')?.unread).toBe(2)
	})

	it('the rail counter reads the ascending unread count', () => {
		const { result } = renderHook(() => useUnreadMessagesCount('op'))
		expect(threadsQueryOptions).toHaveBeenCalledWith({
			operationId: 'op',
			unreadScope: 'ascending',
		})
		expect(result.current).toBe(2)
	})
})
