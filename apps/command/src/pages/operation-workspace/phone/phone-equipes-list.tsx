import { Ellipsis, ListFilter, Pencil, Search, UserPlus } from 'lucide-react'
import { type ReactNode, useRef } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Input } from '@/components/ui/input'
import { teamAvailability } from '@/lib/team-availability'
import type { RouterOutputs } from '@/lib/trpc'
import { cn } from '@/lib/utils'

import type { AddPeopleTrigger } from '../add-people/add-people-button'
import type { AssetRow, TeamRow } from '../dialogs'
import { FilterHiddenNotice, type StatusChip } from '../equipes-filter-bar'

// Pilotage on a phone, outside edit mode: the title, « Sélectionner », the
// panel's « ⋯ » (Filtres, Ajouter des personnes, Modifier), the statuses as pills on one line
// that scrolls, then the Moyens by Team. No compact view here: its setting stays the desktop's.
export interface PhoneEquipesListProps {
	selecting: boolean
	// Null for whoever has no grouped action to run (Observateur, public link).
	onStartSelecting: (() => void) | null
	onFinishSelecting: () => void
	filter: {
		chips: StatusChip[]
		activeStatusIds: ReadonlySet<string>
		query: string
		onToggleStatus: (statusId: string) => void
		onQueryChange: (query: string) => void
		searchOpen: boolean
		onToggleSearch: () => void
		hiddenCount: number
		onShowAll: () => void
	}
	addPeople: AddPeopleTrigger | null
	onEdit: (() => void) | null
	teams: TeamRow[]
	assetsByTeam: Map<string, AssetRow[]>
	unassignedAssets: AssetRow[]
	assets: AssetRow[]
	statuses: RouterOutputs['assetStatus']['list']
	selectedAssetIds: Set<string>
	onToggleSelect: (assetId: string) => void
	renderAssetRow: (asset: AssetRow) => ReactNode
	empty: ReactNode | null
}

export function PhoneEquipesList(props: PhoneEquipesListProps) {
	const { filter, selecting } = props
	const groups: { team: TeamRow | null; assets: AssetRow[] }[] = [
		...props.teams.map((team) => ({ team, assets: props.assetsByTeam.get(team.id) ?? [] })),
		{ team: null, assets: props.unassignedAssets },
	]
	return (
		<div className="flex h-full flex-col">
			<PhoneEquipesHeader {...props} />
			{filter.chips.length > 0 && (
				<div className="flex shrink-0 gap-2 overflow-x-auto border-b px-4 pb-3">
					{filter.chips.map((chip) => (
						<StatusPill
							key={chip.id}
							chip={chip}
							active={filter.activeStatusIds.has(chip.id)}
							onToggle={() => filter.onToggleStatus(chip.id)}
						/>
					))}
				</div>
			)}
			<div className="flex-1 overflow-y-auto">
				{props.empty ??
					groups.map(
						({ team, assets }) =>
							assets.length > 0 && (
								<section key={team?.id ?? 'none'} data-testid="phone-team">
									<PhoneTeamTitle
										team={team}
										assetIds={assets.map((asset) => asset.id)}
										availability={teamAvailability(props.assets, team?.id ?? null, props.statuses)}
										selecting={selecting}
										selectedAssetIds={props.selectedAssetIds}
										onToggleSelect={props.onToggleSelect}
									/>
									{assets.map(props.renderAssetRow)}
								</section>
							),
					)}
				{filter.hiddenCount > 0 && (
					<div className="p-4">
						<FilterHiddenNotice count={filter.hiddenCount} onShowAll={filter.onShowAll} />
					</div>
				)}
			</div>
		</div>
	)
}

function PhoneEquipesHeader({
	selecting,
	onStartSelecting,
	onFinishSelecting,
	filter,
	addPeople,
	onEdit,
}: PhoneEquipesListProps) {
	const { t } = useTranslation()
	const menuRef = useRef<HTMLButtonElement>(null)
	const action = 'h-11 px-3 text-base font-semibold text-primary'
	return (
		<>
			<div className="flex shrink-0 items-center gap-1 px-4 pb-2">
				<h3 className="mr-auto text-xl font-semibold">{t('workspace.tabs.equipes')}</h3>
				{selecting ? (
					<Button variant="ghost" className={action} onClick={onFinishSelecting}>
						{t('workspace.equipes.endEditMode')}
					</Button>
				) : (
					onStartSelecting && (
						<Button variant="ghost" className={action} onClick={onStartSelecting}>
							{t('workspace.phone.select')}
						</Button>
					)
				)}
				{!selecting && (
					<DropdownMenu>
						<DropdownMenuTrigger asChild>
							<Button
								ref={menuRef}
								variant="ghost"
								size="icon"
								className="size-11"
								aria-label={t('workspace.phone.panelMenu')}
							>
								<Ellipsis />
							</Button>
						</DropdownMenuTrigger>
						<DropdownMenuContent align="end" className="w-auto whitespace-nowrap">
							<DropdownMenuItem onSelect={filter.onToggleSearch}>
								<ListFilter />
								{t('workspace.equipes.filters')}
							</DropdownMenuItem>
							{addPeople && (
								<DropdownMenuItem
									onSelect={() => menuRef.current && addPeople.onOpen(menuRef.current)}
								>
									<UserPlus />
									{t('workspace.addPeople.title')}
								</DropdownMenuItem>
							)}
							{onEdit && (
								<DropdownMenuItem onSelect={onEdit}>
									<Pencil />
									{t('common.edit')}
								</DropdownMenuItem>
							)}
						</DropdownMenuContent>
					</DropdownMenu>
				)}
			</div>
			{filter.searchOpen && (
				<div className="relative shrink-0 px-4 pb-3">
					<Search className="pointer-events-none absolute top-1/2 left-6.5 size-4 -translate-y-1/2 text-muted-foreground" />
					<Input
						type="search"
						autoFocus
						value={filter.query}
						onChange={(event) => filter.onQueryChange(event.target.value)}
						placeholder={t('workspace.equipes.filterPlaceholder')}
						aria-label={t('workspace.equipes.filterPlaceholder')}
						className="h-11 pl-9 text-base"
					/>
				</div>
			)}
		</>
	)
}

function StatusPill({
	chip,
	active,
	onToggle,
}: { chip: StatusChip; active: boolean; onToggle: () => void }) {
	return (
		<button
			type="button"
			aria-pressed={active}
			data-testid="status-chip"
			onClick={onToggle}
			className={cn(
				'flex h-11 shrink-0 items-center gap-2 rounded-full border px-4 text-base whitespace-nowrap',
				active ? 'text-white' : 'bg-background',
			)}
			style={active ? { backgroundColor: chip.color, borderColor: chip.color } : undefined}
		>
			<span
				aria-hidden
				className="size-2.5 rounded-full"
				style={{ backgroundColor: active ? '#fff' : chip.color }}
			/>
			<span className="font-semibold tabular-nums">{chip.count}</span>
			{chip.label}
		</button>
	)
}

function PhoneTeamTitle({
	team,
	assetIds,
	availability,
	selecting,
	selectedAssetIds,
	onToggleSelect,
}: {
	team: TeamRow | null
	assetIds: string[]
	availability: { available: number; total: number }
	selecting: boolean
	selectedAssetIds: Set<string>
	onToggleSelect: (assetId: string) => void
}) {
	const { t } = useTranslation()
	const name = team?.name ?? t('workspace.equipes.noTeam')
	const selectedCount = assetIds.filter((id) => selectedAssetIds.has(id)).length
	const all = selectedCount === assetIds.length
	const label = team
		? t('workspace.equipes.teamAvailable', availability)
		: t('workspace.equipes.teamCount', { count: availability.total })
	// The Team's box ticks all its Moyens, or untick them all once every one is ticked.
	const toggleAll = () => {
		for (const id of assetIds) if (selectedAssetIds.has(id) === all) onToggleSelect(id)
	}
	return (
		<div className="flex items-center gap-3 border-b bg-muted/40 px-4 py-2 text-sm text-muted-foreground">
			{selecting && (
				<input
					type="checkbox"
					checked={all}
					ref={(element) => {
						if (element) element.indeterminate = selectedCount > 0 && !all
					}}
					onChange={toggleAll}
					aria-label={t('workspace.equipes.selectAllInTeam', { team: name })}
					className="size-5 shrink-0 accent-primary"
				/>
			)}
			<h4>
				<span className="font-medium">{name}</span>
				{' · '}
				<span data-testid="team-availability">{label}</span>
			</h4>
		</div>
	)
}
