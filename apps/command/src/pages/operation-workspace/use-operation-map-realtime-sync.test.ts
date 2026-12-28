import { describe, expect, it, vi } from 'vitest'

import { useOperationMapRealtimeSync } from './use-operation-map-realtime-sync'

let onData: (event: { type: string }) => void = () => {}
vi.mock('@trpc/tanstack-react-query', () => ({
	useSubscription: (options: { onData: typeof onData }) => {
		onData = options.onData
	},
}))

describe('useOperationMapRealtimeSync', () => {
	it('reads the tree and the Calques liés again on layer.changed', () => {
		const invalidateQueries = vi.fn()
		const trpc = {
			realtime: {
				subscribe: { subscriptionOptions: (_input: unknown, options: object) => options },
			},
			position: { listCurrent: { queryKey: () => ['position.listCurrent'] } },
			layer: { tree: { queryKey: () => ['layer.tree'] } },
			layerLink: { list: { queryKey: () => ['layerLink.list'] } },
		}
		// Not a real hook call: useSubscription is mocked and nothing else holds state.
		useOperationMapRealtimeSync({
			operationId: 'op',
			trpc: trpc as never,
			queryClient: { invalidateQueries } as never,
			setPositions: vi.fn(),
			invalidatePois: vi.fn(),
			invalidateZones: vi.fn(),
			invalidateMessages: vi.fn(),
		})

		onData({ type: 'layer.changed' })

		expect(invalidateQueries).toHaveBeenCalledWith({ queryKey: ['layer.tree'] })
		expect(invalidateQueries).toHaveBeenCalledWith({ queryKey: ['layerLink.list'] })
	})
})
