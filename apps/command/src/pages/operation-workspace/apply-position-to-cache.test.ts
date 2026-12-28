import { QueryClient, QueryObserver } from '@tanstack/react-query'
import { describe, expect, it, vi } from 'vitest'

import { applyPositionToCache } from './apply-position-to-cache'

const KEY = ['position', 'listCurrent']

const row = (assetId: string, lat: number) => ({
	assetId,
	assetName: `Moyen ${assetId}`,
	lat,
})

function watch(queryFn: () => Promise<ReturnType<typeof row>[]>) {
	const queryClient = new QueryClient()
	const observer = new QueryObserver(queryClient, {
		queryKey: KEY,
		queryFn,
		staleTime: Number.POSITIVE_INFINITY,
	})
	observer.subscribe(() => {})
	return queryClient
}

describe('applyPositionToCache', () => {
	it('patches the moved Asset in place without refetching', async () => {
		const queryFn = vi.fn(async () => [row('a', 1), row('b', 2)])
		const queryClient = watch(queryFn)
		await vi.waitFor(() => expect(queryClient.getQueryData(KEY)).toBeDefined())

		applyPositionToCache(queryClient, KEY, {
			type: 'asset.position.updated',
			assetId: 'a',
			lat: 9,
		})

		expect(queryClient.getQueryData(KEY)).toEqual([row('a', 9), row('b', 2)])
		expect(queryFn).toHaveBeenCalledTimes(1)
	})

	it('keeps a single fetch in flight for Assets the cache does not know yet', async () => {
		const resolvers: (() => void)[] = []
		const queryFn = vi.fn(
			() =>
				new Promise<ReturnType<typeof row>[]>((resolve) => {
					resolvers.push(() => resolve([row('a', 1)]))
				}),
		)
		const queryClient = watch(queryFn)
		resolvers[0]?.()
		await vi.waitFor(() => expect(queryClient.getQueryData(KEY)).toBeDefined())

		for (const assetId of ['x', 'y', 'z']) {
			applyPositionToCache(queryClient, KEY, {
				type: 'asset.position.updated',
				assetId,
				lat: 3,
			})
		}

		expect(queryFn).toHaveBeenCalledTimes(2)
	})
})
