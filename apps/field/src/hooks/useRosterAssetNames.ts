import { useQuery } from '@tanstack/react-query'
import { useMemo } from 'react'

import { useTRPC } from '../lib/trpc'

// The Moyens this phone knows, by id, off the roster TeamRoster already polls.
// Signs a message « Rose Amblard · Guet Pas de Bret »; a Moyen missing from it leaves the
// name alone.
export function useRosterAssetNames(operationId: string): ReadonlyMap<string, string> {
	const trpc = useTRPC()
	const { data: roster } = useQuery(
		trpc.assignment.listMyOrganizationRoster.queryOptions({ operationId }),
	)
	return useMemo(() => new Map((roster ?? []).map((row) => [row.assetId, row.assetName])), [roster])
}
