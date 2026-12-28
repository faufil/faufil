import { useInfiniteQuery, useQueryClient } from '@tanstack/react-query'
import { useMemo } from 'react'

import { useTRPC } from '@/lib/trpc'

import { type FilesSearch, dayRange } from './files-tab-helpers'
import { useMessageEvents } from './use-message-events'

// The Fichiers tab's pages, refetched whenever a Message arrives or a file is removed
// on any workstation: the list follows without a reload.
export function useMessageFiles(operationId: string, search: FilesSearch) {
	const trpc = useTRPC()
	const queryClient = useQueryClient()
	const range = dayRange(search.fileDay)
	const options = trpc.message.files.infiniteQueryOptions(
		{
			operationId,
			kind: search.files ?? 'all',
			assetId: search.fileAsset,
			from: range?.from,
			to: range?.to,
		},
		{ getNextPageParam: (page) => page.nextCursor ?? undefined },
	)
	const query = useInfiniteQuery(options)
	const pathKey = trpc.message.files.pathKey()
	const refresh = () => queryClient.invalidateQueries({ queryKey: pathKey })
	useMessageEvents(operationId, refresh)

	const files = useMemo(() => query.data?.pages.flatMap((page) => page.files) ?? [], [query.data])
	return { query, files, totals: query.data?.pages[0]?.totals, refresh }
}
