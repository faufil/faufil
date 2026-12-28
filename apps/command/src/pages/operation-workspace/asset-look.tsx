import { useQuery, useQueryClient } from '@tanstack/react-query'
import type { LucideIcon } from 'lucide-react'
import { type ReactNode, createContext, useContext, useMemo } from 'react'

import { ICON_COMPONENTS } from '@/components/icon-components'
import type { CrewMember } from '@/components/person-avatar'
import { type RouterOutputs, useTRPC } from '@/lib/trpc'

import type { AssetRow } from './dialogs'

type StatusRow = Pick<RouterOutputs['assetStatus']['list'][number], 'id' | 'color'>
type AssetTypeRow = Pick<RouterOutputs['assetType']['list'][number], 'id' | 'icon'>
type ActiveAssignmentRow = Pick<
	RouterOutputs['assignment']['listActive'][number],
	'assetId' | 'userId' | 'userName' | 'userImage'
>

// The fields of a Moyen its look reads.
type LookedAsset = Pick<AssetRow, 'id' | 'statusId' | 'assetTypeId'>

// What draws a Moyen: its statuses, Types and active crew.
export interface AssetCatalog {
	statuses: StatusRow[]
	assetTypes: AssetTypeRow[]
	activeAssignments: ActiveAssignmentRow[]
}

// How a Moyen is drawn in Messages: its Type icon on its status colour, and its crew.
export interface AssetLook {
	Icon: LucideIcon
	// `null` when the Moyen has no status: the icon stays neutral.
	color: string | null
	crew: CrewMember[]
}

// Same fallback as the Pilotage card: an unknown or missing Type draws a truck.
export function buildAssetLooks(
	assets: LookedAsset[],
	catalog: AssetCatalog,
): Map<string, AssetLook> {
	const colorById = new Map(catalog.statuses.map((status) => [status.id, status.color]))
	const iconById = new Map(catalog.assetTypes.map((type) => [type.id, type.icon]))
	const crewByAsset = new Map<string, CrewMember[]>()
	for (const { assetId, userId, userName, userImage } of catalog.activeAssignments) {
		if (!userId) continue
		const crew = crewByAsset.get(assetId) ?? []
		crew.push({ id: userId, name: userName, image: userImage })
		crewByAsset.set(assetId, crew)
	}
	return new Map(
		assets.map((asset): [string, AssetLook] => {
			const iconKey = asset.assetTypeId ? iconById.get(asset.assetTypeId) : undefined
			return [
				asset.id,
				{
					Icon: (iconKey && ICON_COMPONENTS[iconKey]) || ICON_COMPONENTS.Truck,
					color: (asset.statusId && colorById.get(asset.statusId)) || null,
					crew: crewByAsset.get(asset.id) ?? [],
				},
			]
		}),
	)
}

// The same queries, with the same keys, as both workspaces (operation and public link): read
// from their cache, so no request is added, and kept live by the same invalidations.
function useAssetLooks(operationId: string, assets: LookedAsset[]): Map<string, AssetLook> {
	const trpc = useTRPC()
	const input = { operationId }
	const { data: statuses } = useQuery(trpc.assetStatus.list.queryOptions(input))
	const { data: assetTypes } = useQuery(trpc.assetType.list.queryOptions(input))
	const { data: activeAssignments } = useQuery(trpc.assignment.listActive.queryOptions(input))
	return useMemo(
		() =>
			buildAssetLooks(assets, {
				statuses: statuses ?? [],
				assetTypes: assetTypes ?? [],
				activeAssignments: activeAssignments ?? [],
			}),
		[assets, statuses, assetTypes, activeAssignments],
	)
}

const AssetLooksContext = createContext<Map<string, AssetLook>>(new Map())

// Around the Messages panel; outside it (or for an unknown Moyen) the look is `undefined`.
export function AssetLooksProvider({
	operationId,
	assets,
	children,
}: {
	operationId: string
	assets: LookedAsset[]
	children: ReactNode
}) {
	const looks = useAssetLooks(operationId, assets)
	return <AssetLooksContext.Provider value={looks}>{children}</AssetLooksContext.Provider>
}

// The provider's value as is, for a test.
export const AssetLooksValue = AssetLooksContext.Provider

export function useAssetLook(assetId: string | null | undefined): AssetLook | undefined {
	const looks = useContext(AssetLooksContext)
	return assetId ? looks.get(assetId) : undefined
}

const LOOK_EVENTS = new Set([
	'asset.created',
	'asset.updated',
	'asset.deleted',
	'assignment.changed',
])

// Live while Messages is open: the Pilotage panel, which otherwise refreshes the Moyens
// and their crew on another session's change, is not mounted then. Called by the Messages
// panel's one live connection; returns false for an event that does not change a look.
export function useRefreshAssetLooks(operationId: string) {
	const trpc = useTRPC()
	const queryClient = useQueryClient()
	return (event: { type: string }) => {
		if (!LOOK_EVENTS.has(event.type)) return false
		const input = { operationId }
		queryClient.invalidateQueries({ queryKey: trpc.asset.list.queryKey(input) })
		queryClient.invalidateQueries({ queryKey: trpc.assignment.listActive.queryKey(input) })
		return true
	}
}
