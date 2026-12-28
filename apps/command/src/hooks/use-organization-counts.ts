import { useQuery } from '@tanstack/react-query'

import { useTRPC } from '@/lib/trpc'

// What the Organization menu, the Operations page and the Organizations
// list count. Same query keys as the pages themselves, so nothing is fetched twice.
export function useOrganizationActivity(organizationId: string) {
	const trpc = useTRPC()
	const { data: operations } = useQuery(
		trpc.operation.list.queryOptions({ owningOrganizationId: organizationId }),
	)
	const { data: members } = useQuery(trpc.organizationMember.list.queryOptions({ organizationId }))

	return {
		// Closed Operations are archive: they do not count as the Organization's.
		operationCount: operations?.filter((operation) => operation.status !== 'CLOSED').length,
		activeCount: operations?.filter((operation) => operation.status === 'ACTIVE').length,
		peopleCount: members?.length,
	}
}

export function useModelCounts(organizationId: string) {
	const trpc = useTRPC()
	const input = { organizationId }
	const assetTypes = useQuery(trpc.assetTypeTemplate.list.queryOptions(input))
	const poiTypes = useQuery(trpc.poiTypeTemplate.list.queryOptions(input))
	const zoneTypes = useQuery(trpc.zoneTypeTemplate.list.queryOptions(input))
	const assetStatuses = useQuery(trpc.assetStatusTemplate.list.queryOptions(input))
	const referenceLayers = useQuery(trpc.mapLayerTemplate.list.queryOptions(input))

	return {
		assetTypes: assetTypes.data?.length,
		poiTypes: poiTypes.data?.length,
		zoneTypes: zoneTypes.data?.length,
		assetStatuses: assetStatuses.data?.length,
		referenceLayers: referenceLayers.data?.length,
	}
}
