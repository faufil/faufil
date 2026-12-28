import { useMutation } from '@tanstack/react-query'
import { useRef, useState } from 'react'

import { useTRPC } from '@/lib/trpc'

import type { ManualOrder, OrderTimes } from './manual-order'

// The orders changed by hand in « Nouveau routage », by Moyen, and their times.
// Two quick drags on one Tournée: only the answer for the last order is kept.
export function useManualOrders(operationId: string) {
	const trpc = useTRPC()
	const evaluate = useMutation(trpc.distribution.evaluateOrder.mutationOptions())
	const [orders, setOrders] = useState<ReadonlyMap<string, ManualOrder>>(new Map())
	// The request that counts, per Moyen. A restored or cleared order has none.
	const latest = useRef(new Map<string, number>())
	const counter = useRef(0)

	const settle = (assetId: string, request: number, times: OrderTimes) => {
		if (latest.current.get(assetId) !== request) return
		setOrders((current) => {
			const order = current.get(assetId)
			return order ? new Map(current).set(assetId, { ...order, times }) : current
		})
	}

	const reorder = (assetId: string, poiIds: string[]) => {
		counter.current += 1
		const request = counter.current
		latest.current.set(assetId, request)
		setOrders((current) => new Map(current).set(assetId, { poiIds, times: { status: 'pending' } }))
		evaluate.mutateAsync({ operationId, assetId, poiIds }).then(
			(answer) =>
				settle(
					assetId,
					request,
					answer.status === 'ok'
						? {
								status: 'ok',
								etas: new Map(answer.stops.map((stop) => [stop.poiId, stop.eta])),
								durationSeconds: answer.totalDurationSeconds,
								distanceMeters: answer.totalDistanceMeters,
							}
						: { status: 'failed' },
				),
			() => settle(assetId, request, { status: 'failed' }),
		)
	}

	// « Revenir à l'ordre proposé »: the proposal's own order and times come back.
	const restore = (assetId: string) => {
		latest.current.delete(assetId)
		setOrders((current) => {
			const next = new Map(current)
			next.delete(assetId)
			return next
		})
	}

	// A new proposal starts from its own order: every hand-made one is dropped.
	const clear = () => {
		latest.current.clear()
		setOrders(new Map())
	}

	return { orders, reorder, restore, clear }
}

export type ManualOrders = ReturnType<typeof useManualOrders>
