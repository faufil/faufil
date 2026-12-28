import { useQuery } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { teamAvailability } from '@/lib/team-availability'
import { type RouterOutputs, useTRPC } from '@/lib/trpc'
import { useDispatchProgress } from '@/lib/use-dispatch-progress'
import { cn } from '@/lib/utils'

import type { ArchiveTemporaryAssetCandidate } from './archive-temporary-asset-dialog'
import { type CompactColumns, CompactColumnsHeader } from './asset-row-compact-columns'
import { TeamBox, TempTeamDropZone, type UserPresence } from './asset-row-item'
import { ADD_ASSET_TRIGGER_CLASS } from './asset-row-line-parts'
import { type AssetRow, CreateAssetDialog, type MemberRow, type TeamRow } from './dialogs'
import { FilterHiddenNotice } from './equipes-filter-bar'

type AssignmentRow = RouterOutputs['assignment']['listActive'][number]
type AssetPositionRow = RouterOutputs['position']['listCurrent'][number]
type ActivePoiAssignmentRow = RouterOutputs['poiAssignment']['listActive'][number]

// A vacated temporary Moyen: refresh if the server deleted it, else prompt to archive.
export function handleTemporaryAssetCleanup(
	cleanup:
		| { action: 'deleted' }
		| { action: 'archive-suggested'; assetId: string; assetName: string }
		| { action: string }
		| null
		| undefined,
	on: {
		onDeleted: () => void
		onArchiveSuggested: (candidate: ArchiveTemporaryAssetCandidate) => void
	},
) {
	if (!cleanup) return
	if (cleanup.action === 'deleted') on.onDeleted()
	if ('assetId' in cleanup && cleanup.action === 'archive-suggested') {
		on.onArchiveSuggested({ assetId: cleanup.assetId, assetName: cleanup.assetName })
	}
}

type EquipesTeamListProps = {
	showCompact: boolean
	compactColumns: CompactColumns
	isDraggingUser: boolean
	editMode: boolean
	canManage: boolean
	operationId: string
	organizationId: string
	teamsList: TeamRow[]
	visibleTeams: TeamRow[]
	assetsByTeam: Map<string, AssetRow[]>
	unassignedAssets: AssetRow[]
	assets: AssetRow[]
	statuses: RouterOutputs['assetStatus']['list']
	assetTypes: Parameters<typeof CreateAssetDialog>[0]['assetTypes']
	selectedAssetIds: Set<string>
	onToggleSelect: (assetId: string) => void
	onDeleteTeam: (team: TeamRow) => void
	teamMessageHandler: (team: TeamRow) => (() => void) | null
	renderAssetRow: (asset: AssetRow) => ReactNode
	hiddenCount: number
	onShowAll: () => void
	pool: ReactNode
}

export function EquipesTeamList(props: EquipesTeamListProps) {
	const { t } = useTranslation()
	const { showCompact, isDraggingUser, editMode, assetsByTeam, unassignedAssets } = props
	const { assets, statuses, selectedAssetIds, onToggleSelect, renderAssetRow } = props
	return (
		<div className={cn('flex flex-col', showCompact ? '-mt-1.5 gap-1' : 'gap-4')}>
			{showCompact && <CompactColumnsHeader columns={props.compactColumns} />}
			{isDraggingUser && (
				<TempTeamDropZone teamId={null} label={t('workspace.equipes.dropSansEquipe')} />
			)}
			{props.visibleTeams.map((team) => (
				<TeamBox
					key={team.id}
					team={team}
					compact={showCompact}
					editMode={editMode}
					assetIds={(assetsByTeam.get(team.id) ?? []).map((asset) => asset.id)}
					availability={teamAvailability(assets, team.id, statuses)}
					selectedAssetIds={selectedAssetIds}
					onToggleSelect={onToggleSelect}
					onDeleteTeam={() => props.onDeleteTeam(team)}
					onMessage={props.teamMessageHandler(team)}
				>
					{(assetsByTeam.get(team.id) ?? []).map(renderAssetRow)}
					{editMode && (
						<CreateAssetDialog
							operationId={props.operationId}
							organizationId={props.organizationId}
							teams={props.teamsList}
							statuses={statuses}
							assetTypes={props.assetTypes}
							disabled={!props.canManage}
							triggerLabel={t('workspace.equipes.addAssetToTeam')}
							defaultTeamId={team.id}
							triggerClassName={ADD_ASSET_TRIGGER_CLASS}
						/>
					)}
					{isDraggingUser && (
						<TempTeamDropZone teamId={team.id} label={t('workspace.equipes.addToTeam')} />
					)}
				</TeamBox>
			))}
			{unassignedAssets.length > 0 && (
				<TeamBox
					team={null}
					compact={showCompact}
					editMode={editMode}
					assetIds={unassignedAssets.map((asset) => asset.id)}
					availability={teamAvailability(assets, null, statuses)}
					selectedAssetIds={selectedAssetIds}
					onToggleSelect={onToggleSelect}
				>
					{unassignedAssets.map(renderAssetRow)}
				</TeamBox>
			)}
			{props.hiddenCount > 0 && (
				<FilterHiddenNotice count={props.hiddenCount} onShowAll={props.onShowAll} />
			)}
			{props.pool}
		</div>
	)
}

// The Members nobody assigned yet (edit mode's pool) and whether the pool is shown at all.
export function memberPoolState(input: {
	activeAssignments: AssignmentRow[]
	members: MemberRow[]
	// « Ajouter des personnes » also works without a reference Organization.
	canAddMember: boolean
	editMode: boolean
}) {
	const assignedUserIds = new Set(input.activeAssignments.map((a) => a.userId))
	// A public link's service account is nobody to assign (refused server-side).
	const unassignedMembers = input.members.filter(
		(member) => !member.isPublicLinkService && !assignedUserIds.has(member.userId),
	)
	const showPool = input.editMode && (unassignedMembers.length > 0 || input.canAddMember)
	return { unassignedMembers, showPool }
}

export function useEquipesLiveData(operationId: string, assets: AssetRow[]) {
	const trpc = useTRPC()
	const { data: positions = [] } = useQuery(trpc.position.listCurrent.queryOptions({ operationId }))
	const { data: latestByUser = [] } = useQuery(
		trpc.position.listLatestByUser.queryOptions({ operationId }),
	)
	const { data: activePoiAssignments = [] } = useQuery(
		trpc.poiAssignment.listActive.queryOptions({ operationId }),
	)
	// The dispatch progress row needs the POI's coordinates (live straight-line
	// distance) and the latest route's distance/duration (labels). OperationMap, always
	// mounted beside this panel, loads both under the same queryKey: a cache hit.
	const { data: pois } = useQuery(trpc.poi.list.queryOptions({ operationId }))
	const { data: poiAssignmentRoutes } = useQuery(
		trpc.poiAssignment.listRoutes.queryOptions({ operationId }),
	)
	const activeAssignmentByAsset = new Map(
		activePoiAssignments.map((a): [string, ActivePoiAssignmentRow] => [a.assetId, a]),
	)
	const positionByAsset = new Map(positions.map((p): [string, AssetPositionRow] => [p.assetId, p]))
	// Keeps each user's whole freshest report, timestamp included. The battery
	// shown beside the freshness has to come from that same report (see
	// position.listLatestByUser on why the old `max()` aggregate could not).
	const presenceByUser = new Map(
		latestByUser.map((p): [string, UserPresence] => [
			p.userId,
			{ capturedAt: new Date(p.capturedAt), batteryLevel: p.batteryLevel },
		]),
	)
	const dispatchProgressByAsset = useDispatchProgress({
		assets,
		activeAssignmentByAsset,
		poiAssignmentRoutes,
		positionByAsset,
		pois,
	})
	return { activeAssignmentByAsset, positionByAsset, presenceByUser, dispatchProgressByAsset }
}

export function groupBy<T>(items: T[], key: (item: T) => string): Map<string, T[]> {
	const groups = new Map<string, T[]>()
	for (const item of items) {
		const k = key(item)
		groups.set(k, [...(groups.get(k) ?? []), item])
	}
	return groups
}

// The Moyens the filter keeps, split by Team; a Team with none has no entry.
export function splitAssetsByTeam(assets: AssetRow[], filteredOut: ReadonlySet<string>) {
	const kept = assets.filter((asset) => !filteredOut.has(asset.id))
	const assetsByTeam = groupBy(
		kept.filter((asset) => asset.teamId),
		(asset) => asset.teamId as string,
	)
	return { assetsByTeam, unassignedAssets: kept.filter((asset) => !asset.teamId) }
}
