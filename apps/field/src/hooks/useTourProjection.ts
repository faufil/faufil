import { type QueryClient, hashKey, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useMemo, useRef } from 'react'

import type { OutboxEntry } from '../lib/poi-outbox'
import { type ProjectionPoi, type TourData, projectTour } from '../lib/tour-projection'
import { useTRPC } from '../lib/trpc'

type Key = keyof TourData
const KEYS: readonly Key[] = ['tours', 'destination', 'routes']
type Keys = Record<Key | 'pois', readonly unknown[]>

function useKeys(operationId: string): Keys {
	const trpc = useTRPC()
	return useMemo(
		() => ({
			tours: trpc.tour.list.queryKey({ operationId }),
			destination: trpc.poiAssignment.myCurrent.queryKey({ operationId }),
			routes: trpc.poiAssignment.listRoutes.queryKey({ operationId }),
			pois: trpc.poi.list.queryKey({ operationId }),
		}),
		[trpc, operationId],
	)
}

// Keeps aside what the server (or the copy kept on the phone) last said, and writes in its
// place the same answer with the queued gestures applied. Anything in the cache but its own
// last write is a new answer. The same inputs twice write nothing: a write is itself an event.
export function createTourProjector(queryClient: QueryClient, keys: Keys, assetId: string) {
	let base: TourData = { tours: undefined, destination: undefined, routes: undefined }
	const written: Partial<Record<Key, unknown>> = {}
	let projectedFrom: unknown[] = []

	const read = (key: Key | 'pois') => queryClient.getQueryData(keys[key])
	const write = (key: Key, value: unknown) => {
		if (value === undefined || read(key) === value) return
		const updatedAt = queryClient.getQueryState(keys[key])?.dataUpdatedAt
		queryClient.setQueryData(keys[key], value, { updatedAt })
		written[key] = read(key) // read back: structural sharing may keep the previous object
	}

	// A server answer equal to the projection keeps the projection's object (structural
	// sharing): only the event says it came from the server.
	const answered = (key: string) => {
		const own = KEYS.find((candidate) => candidate === key)
		if (own) written[own] = Symbol('answered')
	}
	const apply = (entries: readonly OutboxEntry[]) => {
		for (const key of KEYS) {
			if (read(key) !== written[key]) base = { ...base, [key]: read(key) }
		}
		const inputs = [base.tours, base.destination, base.routes, entries, read('pois')]
		if (inputs.every((input, index) => input === projectedFrom[index])) return
		projectedFrom = inputs
		const pois = (read('pois') as ProjectionPoi[] | undefined) ?? []
		const target =
			projectTour({
				...base,
				assetId,
				pois: new Map(pois.map((poi) => [poi.id, poi] as const)),
				entries,
			}) ?? base
		for (const key of KEYS) write(key, target[key])
	}
	return { apply, answered }
}

// Writes the projected Tournée (lib/tour-projection.ts) into the three
// queries the map, the destination card and « Moi » read, so they all follow a gesture made
// without network, at each server answer and each change of the queue. The copy kept on the
// phone (`useMyTourCopy`) only keeps server answers: it ignores these writes.
export function useTourProjection(operationId: string, entries: readonly OutboxEntry[]): void {
	const trpc = useTRPC()
	const queryClient = useQueryClient()
	const keys = useKeys(operationId)
	const { data: assignment } = useQuery(trpc.assignment.myCurrent.queryOptions({ operationId }))
	const assetId = assignment?.assetId ?? null
	const mine = useMemo(
		() => entries.filter((entry) => entry.operationId === operationId),
		[entries, operationId],
	)
	const mineRef = useRef(mine)
	mineRef.current = mine
	const project = useRef<((entries: readonly OutboxEntry[]) => void) | null>(null)

	useEffect(() => {
		if (!assetId) return
		const { apply, answered } = createTourProjector(queryClient, keys, assetId)
		project.current = apply
		apply(mineRef.current)
		const byHash = new Map(Object.entries(keys).map(([key, queryKey]) => [hashKey(queryKey), key]))
		let scheduled = false
		const unsubscribe = queryClient.getQueryCache().subscribe((event) => {
			if (event.type !== 'updated') return
			const key = byHash.get(event.query.queryHash)
			if (!key) return
			if (event.action.type === 'success' && !event.action.manual) answered(key)
			if (scheduled) return
			// After the other listeners: the copy is written from the server's answer first.
			scheduled = true
			queueMicrotask(() => {
				scheduled = false
				apply(mineRef.current)
			})
		})
		return () => {
			unsubscribe()
			project.current = null
		}
	}, [queryClient, keys, assetId])

	useEffect(() => {
		project.current?.(mine)
	}, [mine])
}
