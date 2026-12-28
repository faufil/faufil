import { useMutation } from '@tanstack/react-query'
import { ChevronDown, ChevronRight, Search, Users } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { DropdownMenuItem } from '@/components/ui/dropdown-menu'
import { Input } from '@/components/ui/input'
import { useInvalidateOnSuccess } from '@/hooks/use-invalidate-on-success'
import { excludedMoyenIds, isMoyenFilterActive } from '@/lib/moyen-filter'
import { useTRPC } from '@/lib/trpc'

import {
	type AssetRow,
	type AssetTypeRow,
	CreateAssetDialog,
	CreateTeamDialog,
	DeleteAssetDialog,
	EditAssetDialog,
	EditTeamDialog,
	type TeamRow,
} from './dialogs'
import { AddAssetsMenu } from './dialogs/add-assets-menu'
import { DeleteTeamDialog } from './dialogs/delete-team-dialog'

import { groupAssetsByTeam } from './group-assets-by-team'
import { AssetLine, AssetLinesHead, AssetMenu, NoMoyenFound } from './parametres-moyens-rows'
import { RowMenu } from './parametres-row-menu'

type StatusRow = { id: string; label: string; color: string }
type CrewRow = { assetId: string; userName: string }

interface MoyensEquipesSectionProps {
	operationId: string
	organizationId: string | null
	teams: TeamRow[]
	assets: AssetRow[]
	assetsLoading: boolean
	statuses: StatusRow[]
	assetTypes: AssetTypeRow[]
	crew: CrewRow[]
	// An Éditeur's or Admin's, on an open Operation (parametres-access.ts).
	editable: boolean
}

export function MoyensEquipesSection({
	operationId,
	organizationId,
	teams,
	assets,
	assetsLoading,
	statuses,
	assetTypes,
	crew,
	editable: canEdit,
}: MoyensEquipesSectionProps) {
	const { t } = useTranslation()
	const trpc = useTRPC()
	const invalidateAssets = useInvalidateOnSuccess(trpc.asset.list.queryKey({ operationId }))
	const moveAsset = useMutation(trpc.asset.update.mutationOptions({ onSuccess: invalidateAssets }))

	const [query, setQuery] = useState('')
	const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(new Set())
	const [editingAsset, setEditingAsset] = useState<AssetRow | null>(null)
	const [deletingAsset, setDeletingAsset] = useState<AssetRow | null>(null)
	const [editingTeam, setEditingTeam] = useState<TeamRow | null>(null)
	const [deletingTeam, setDeletingTeam] = useState<TeamRow | null>(null)

	const assetTypeById = new Map(assetTypes.map((assetType) => [assetType.id, assetType]))
	const statusById = new Map(statuses.map((status) => [status.id, status]))
	const crewNamesByAsset = new Map<string, string[]>()
	for (const member of crew) {
		const names = crewNamesByAsset.get(member.assetId) ?? []
		names.push(member.userName)
		crewNamesByAsset.set(member.assetId, names)
	}

	// accent-insensitive, on the Moyen, its Type, its crew and its Équipe; while
	// searching, an Équipe with nothing found is hidden.
	const filter = { statusIds: new Set<string>(), query }
	const searching = isMoyenFilterActive(filter)
	const excluded = excludedMoyenIds({
		assets,
		teamNameById: new Map(teams.map((team) => [team.id, team.name])),
		crewNamesByAsset,
		typeNameById: new Map(assetTypes.map((assetType) => [assetType.id, assetType.name])),
		filter,
	})
	const groups = groupAssetsByTeam(
		teams,
		assets.filter((asset) => !excluded.has(asset.id)),
	).filter((group) => !searching || group.assets.length > 0)

	const toggle = (key: string) =>
		setCollapsed((previous) => {
			const next = new Set(previous)
			if (!next.delete(key)) next.add(key)
			return next
		})

	return (
		<div className="flex max-w-5xl flex-col gap-4">
			<div className="flex flex-wrap items-center justify-between gap-3">
				<div className="relative w-64">
					<Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
					<Input
						className="pl-8"
						value={query}
						onChange={(event) => setQuery(event.target.value)}
						placeholder={t('workspace.parametres.moyensEquipes.search')}
						aria-label={t('workspace.parametres.moyensEquipes.search')}
					/>
				</div>
				{canEdit && organizationId && (
					<div className="flex flex-wrap items-center gap-2">
						<AddAssetsMenu />
						<CreateTeamDialog
							operationId={operationId}
							organizationId={organizationId}
							disabled={false}
							triggerVariant="outline"
						/>
						<CreateAssetDialog
							operationId={operationId}
							organizationId={organizationId}
							teams={teams}
							statuses={statuses}
							assetTypes={assetTypes}
							disabled={false}
						/>
					</div>
				)}
			</div>

			{assetsLoading ? (
				<p className="text-sm text-muted-foreground">{t('assets.loading')}</p>
			) : searching && groups.length === 0 ? (
				<NoMoyenFound query={query.trim()} onClear={() => setQuery('')} />
			) : groups.length === 0 ? (
				<div className="flex flex-col items-center gap-3 py-10 text-sm text-muted-foreground">
					<p>{t('assets.empty')}</p>
					{canEdit && assets.length === 0 && <AddAssetsMenu variant="default" />}
				</div>
			) : (
				<div className="overflow-hidden rounded-lg border border-border bg-card">
					<AssetLinesHead />
					{groups.map((group) => {
						const isCollapsed = collapsed.has(group.key)
						const Chevron = isCollapsed ? ChevronRight : ChevronDown
						const name = group.team ? group.team.name : t('assets.noTeam')
						return (
							<section key={group.key} aria-label={name}>
								<div className="flex items-center gap-2 border-b border-border bg-muted/50 px-4 py-2">
									<button
										type="button"
										className="flex min-w-0 flex-1 items-center gap-2 text-left"
										aria-expanded={!isCollapsed}
										onClick={() => toggle(group.key)}
									>
										<Chevron className="size-4 shrink-0 text-muted-foreground" />
										<Users className="size-4 shrink-0 text-muted-foreground" />
										<span className="truncate text-sm font-semibold">{name}</span>
										<span className="text-xs text-muted-foreground">
											{t('assets.countLabel', { count: group.assets.length })}
										</span>
									</button>
									{canEdit && group.team && (
										<RowMenu label={t('workspace.parametres.moyensEquipes.actions', { name })}>
											<DropdownMenuItem onSelect={() => group.team && setEditingTeam(group.team)}>
												{t('workspace.parametres.moyensEquipes.rename')}
											</DropdownMenuItem>
											<DropdownMenuItem
												variant="destructive"
												onSelect={() => group.team && setDeletingTeam(group.team)}
											>
												{t('common.delete')}
											</DropdownMenuItem>
										</RowMenu>
									)}
								</div>
								{!isCollapsed &&
									group.assets.map((asset) => (
										<AssetLine
											key={asset.id}
											asset={asset}
											assetType={assetTypeById.get(asset.assetTypeId)}
											status={statusById.get(asset.statusId)}
											crewNames={crewNamesByAsset.get(asset.id)}
											menu={
												canEdit && (
													<AssetMenu
														asset={asset}
														teams={teams}
														onEdit={() => setEditingAsset(asset)}
														onMove={(teamId) => moveAsset.mutate({ id: asset.id, teamId })}
														onDelete={() => setDeletingAsset(asset)}
													/>
												)
											}
										/>
									))}
							</section>
						)
					})}
				</div>
			)}

			<EditAssetDialog
				asset={editingAsset}
				operationId={operationId}
				teams={teams}
				statuses={statuses}
				assetTypes={assetTypes}
				onOpenChange={(open) => !open && setEditingAsset(null)}
			/>
			<DeleteAssetDialog
				asset={deletingAsset}
				operationId={operationId}
				onOpenChange={(open) => !open && setDeletingAsset(null)}
			/>
			<EditTeamDialog
				team={editingTeam}
				operationId={operationId}
				onOpenChange={(open) => !open && setEditingTeam(null)}
			/>
			<DeleteTeamDialog
				team={deletingTeam}
				operationId={operationId}
				onOpenChange={(open) => !open && setDeletingTeam(null)}
			/>
		</div>
	)
}
