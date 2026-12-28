import { type QueryClient, hashKey, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useMemo } from 'react'

import {
	type MyTourCopy,
	type MyTourScope,
	buildMyTourCopy,
	clearMyTourCopy,
	loadMyTourCopy,
	saveMyTourCopy,
	usableMyTourCopy,
} from '../lib/my-tour-copy'
import { useServerProfile } from '../lib/server-profile'
import { useTRPC } from '../lib/trpc'
import { useFieldSession } from './useFieldSession'

type Keys = ReturnType<typeof useTourKeys>

function useTourKeys(operationId: string) {
	const trpc = useTRPC()
	return useMemo(
		() => ({
			tours: trpc.tour.list.queryKey({ operationId }),
			destination: trpc.poiAssignment.myCurrent.queryKey({ operationId }),
			routes: trpc.poiAssignment.listRoutes.queryKey({ operationId }),
		}),
		[trpc, operationId],
	)
}

// Only fills a query that has nothing newer: a server answer that landed first wins.
function seed(queryClient: QueryClient, queryKey: readonly unknown[], data: unknown, at: number) {
	const state = queryClient.getQueryState(queryKey)
	if (state?.data !== undefined && state.dataUpdatedAt >= at) return
	queryClient.setQueryData(queryKey, data, { updatedAt: at })
}

function seedQueries(queryClient: QueryClient, keys: Keys, copy: MyTourCopy) {
	seed(queryClient, keys.tours, [copy.tour], copy.savedAt)
	seed(queryClient, keys.destination, copy.destination, copy.savedAt)
	seed(queryClient, keys.routes, copy.routes, copy.savedAt)
}

// Keeps the crew's own Tournée on the phone (lib/my-tour-copy.ts).
// At start the copy fills `tour.list`, `poiAssignment.myCurrent` and `listRoutes`, so
// useMyTour, the destination card and the route read it like a server answer. Each answer
// from the server then rewrites the copy, or erases it when this Moyen has no Tour left.
export function useMyTourCopy(operationId: string): void {
	const trpc = useTRPC()
	const queryClient = useQueryClient()
	const keys = useTourKeys(operationId)
	const server = useServerProfile().profile.apiUrl
	const userId = useFieldSession().session?.user.id ?? null
	const { data: assignment } = useQuery(trpc.assignment.myCurrent.queryOptions({ operationId }))
	const assetId = assignment?.assetId ?? null
	// `null` = the server says there is no Moyen; `undefined` = not known yet.
	const noAsset = assignment === null

	useEffect(() => {
		if (!userId || (!assetId && !noAsset)) return
		let cancelled = false
		void loadMyTourCopy().then((copy) => {
			if (cancelled || !copy) return
			const usable = assetId
				? usableMyTourCopy(copy, { server, userId, operationId, assetId }, Date.now())
				: null
			if (usable) seedQueries(queryClient, keys, usable)
			else void clearMyTourCopy()
		})
		return () => {
			cancelled = true
		}
	}, [queryClient, keys, server, userId, operationId, assetId, noAsset])

	useEffect(() => {
		if (!userId || !assetId) return
		const scope: MyTourScope = { server, userId, operationId, assetId }
		const watched = new Set([hashKey(keys.tours), hashKey(keys.destination), hashKey(keys.routes)])
		const toursHash = hashKey(keys.tours)
		let toursConfirmed = false
		// `undefined` = nothing written yet this session; `null` = erased.
		let lastWritten: string | null | undefined
		let writing = Promise.resolve()

		const write = () => {
			const copy = buildMyTourCopy({
				scope,
				tours: queryClient.getQueryData(keys.tours),
				destination: queryClient.getQueryData(keys.destination),
				routes: queryClient.getQueryData(keys.routes),
				now: Date.now(),
			})
			// Compared without `savedAt`, so an unchanged Tour isn't rewritten every 15 s.
			const content = copy ? JSON.stringify({ ...copy, savedAt: 0 }) : null
			if (content === lastWritten) return
			lastWritten = content
			writing = writing
				.then(() => (copy ? saveMyTourCopy(copy) : clearMyTourCopy()))
				.catch(() => undefined)
		}

		return queryClient.getQueryCache().subscribe((event) => {
			if (event.type !== 'updated' || event.action.type !== 'success') return
			// `manual` = a local `setQueryData` (the copy itself, an optimistic gesture).
			if (event.action.manual || !watched.has(event.query.queryHash)) return
			if (event.query.queryHash === toursHash) toursConfirmed = true
			// Until `tour.list` answers, the server hasn't said what the Tour is.
			if (toursConfirmed) write()
		})
	}, [queryClient, keys, server, userId, operationId, assetId])
}
