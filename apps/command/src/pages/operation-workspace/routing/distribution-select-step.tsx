import { useId } from 'react'
import { useTranslation } from 'react-i18next'

import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'

import { ColumnHeader, FilterSelect, SelectAll, withAll } from './distribution-select-parts'
import { NO_TEAM, type PoiChoice, type PoiStateFilter } from './distribution-selection'
import { MoyenTourLabel, PositionHint } from './moyen-position'
import type { MoyenRow } from './moyen-rows'
import type { DistributionFilters } from './use-distribution-filters'

interface SelectStepProps {
	moyens: MoyenRow[]
	pois: PoiChoice[]
	shownMoyens: MoyenRow[]
	shownPois: PoiChoice[]
	filters: DistributionFilters
	teams: { id: string; name: string }[]
	poiTypes: { id: string; name: string; color: string }[]
	selectedMoyens: ReadonlySet<string>
	selectedPois: ReadonlySet<string>
	onMoyensChange: (selection: Set<string>) => void
	onPoisChange: (selection: Set<string>) => void
}

const unique = <T,>(values: T[]) => [...new Set(values)]

const MOYEN_GRID = 'grid grid-cols-[1.5rem_1fr_6rem_7rem] items-center gap-2 px-2'
const POI_GRID = 'grid grid-cols-[1.5rem_1fr_9rem_5rem] items-center gap-2 px-2'

export function DistributionSelectStep({
	moyens,
	pois,
	shownMoyens,
	shownPois,
	filters,
	teams,
	poiTypes,
	selectedMoyens,
	selectedPois,
	onMoyensChange,
	onPoisChange,
}: SelectStepProps) {
	const { t } = useTranslation()
	const id = useId()
	const {
		profile,
		setProfile,
		teamId,
		setTeamId,
		statusId,
		setStatusId,
		query,
		setQuery,
		state,
		setState,
		typeIds,
		setTypeIds,
		dangerousOnly,
		setDangerousOnly,
	} = filters
	const availableMoyens = moyens.filter((row) => !row.blocked).map((row) => row.id)
	// An active Dépêche is never taken back: its POI can't be picked.
	const pickablePois = pois.filter((poi) => poi.state !== 'enRoute').map((poi) => poi.id)
	const profiles = unique(moyens.flatMap((row) => row.profile ?? []))
	const statuses = [...new Map(moyens.map((row) => [row.statusId, row.statusLabel]))]
	const typeById = new Map(poiTypes.map((type) => [type.id, type]))

	const toggleType = (typeId: string) =>
		setTypeIds(withAll(typeIds, [typeId], !typeIds.has(typeId)))

	return (
		<div className="grid min-h-0 flex-1 grid-cols-1 overflow-y-auto border-y md:grid-cols-2 md:overflow-hidden">
			<section
				aria-labelledby={`${id}-moyens`}
				className="flex min-h-0 flex-col gap-2.5 px-6 py-4 md:border-r"
			>
				<ColumnHeader
					id={`${id}-moyens`}
					title={t('workspace.routing.distribution.moyens')}
					count={shownMoyens.filter((row) => !row.blocked && selectedMoyens.has(row.id)).length}
					total={moyens.length}
					allLabel={t('workspace.routing.distribution.allAvailable')}
					onAll={() => onMoyensChange(new Set(availableMoyens))}
					onNone={() => onMoyensChange(new Set())}
				/>
				<div className="flex gap-2">
					<FilterSelect
						label={t('workspace.routing.distribution.profile')}
						value={profile}
						onChange={setProfile}
						options={[
							['', t('workspace.routing.distribution.allProfiles')],
							...profiles.map((value): [string, string] => [
								value,
								t(`assetTypes.profileOptions.${value}`),
							]),
						]}
					/>
					<FilterSelect
						label={t('workspace.routing.distribution.team')}
						value={teamId}
						onChange={setTeamId}
						options={[
							['', t('workspace.routing.distribution.allTeams')],
							...teams.map((team): [string, string] => [team.id, team.name]),
							[NO_TEAM, t('workspace.routing.distribution.noTeam')],
						]}
					/>
					<FilterSelect
						label={t('workspace.routing.distribution.status')}
						value={statusId}
						onChange={setStatusId}
						options={[['', t('workspace.routing.distribution.allStatuses')], ...statuses]}
					/>
				</div>
				<div className={cn(MOYEN_GRID, 'text-xs text-muted-foreground')}>
					<SelectAll
						label={t('workspace.routing.distribution.selectShownMoyens')}
						ids={shownMoyens.filter((row) => !row.blocked).map((row) => row.id)}
						selection={selectedMoyens}
						onChange={onMoyensChange}
					/>
					<span>{t('workspace.routing.distribution.moyen')}</span>
					<span>{t('workspace.routing.distribution.profile')}</span>
					<span>{t('workspace.routing.distribution.currentTour')}</span>
				</div>
				<ul className="min-h-0 flex-1 overflow-y-auto">
					{shownMoyens.map((row) => {
						const checked = !row.blocked && selectedMoyens.has(row.id)
						return (
							<li key={row.id}>
								<label
									className={cn(
										MOYEN_GRID,
										'min-h-9 rounded-lg',
										checked && 'bg-primary/10',
										row.blocked && 'text-muted-foreground',
									)}
								>
									<input
										type="checkbox"
										className="accent-primary"
										checked={checked}
										disabled={row.blocked}
										onChange={(event) =>
											onMoyensChange(withAll(selectedMoyens, [row.id], event.target.checked))
										}
									/>
									<span className="truncate">{row.name}</span>
									<span>{row.profile ? t(`assetTypes.profileOptions.${row.profile}`) : ''}</span>
									<MoyenTourLabel row={row} />
								</label>
							</li>
						)
					})}
				</ul>
				<PositionHint shown={shownMoyens} selected={selectedMoyens} />
			</section>

			<section aria-labelledby={`${id}-pois`} className="flex min-h-0 flex-col gap-2.5 px-6 py-4">
				<ColumnHeader
					id={`${id}-pois`}
					title={t('workspace.routing.distribution.pois')}
					count={
						shownPois.filter((poi) => poi.state !== 'enRoute' && selectedPois.has(poi.id)).length
					}
					total={pois.length}
					allLabel={t('workspace.routing.distribution.all')}
					onAll={() => onPoisChange(new Set(pickablePois))}
					onNone={() => onPoisChange(new Set())}
				/>
				<div className="flex items-end gap-2">
					<div className="flex min-w-0 flex-1 flex-col gap-1">
						<label htmlFor={`${id}-search`}>{t('workspace.routing.distribution.search')}</label>
						<Input
							id={`${id}-search`}
							type="search"
							value={query}
							placeholder={t('workspace.routing.distribution.searchPlaceholder')}
							onChange={(event) => setQuery(event.target.value)}
							className="h-8"
						/>
					</div>
					<div className="flex w-48">
						<FilterSelect
							label={t('workspace.routing.distribution.state')}
							value={state}
							onChange={(value) => setState(value as PoiStateFilter)}
							options={(['free', 'freeAndPlanned', 'all'] as const).map((value) => [
								value,
								t(`workspace.routing.distribution.stateFilter.${value}`),
							])}
						/>
					</div>
				</div>
				<fieldset className="flex flex-wrap gap-1.5">
					<legend className="sr-only">{t('workspace.routing.distribution.types')}</legend>
					{poiTypes
						.filter((type) => pois.some((poi) => poi.poiTypeId === type.id))
						.map((type) => (
							<label
								key={type.id}
								className={cn(
									'flex items-center gap-1.5 rounded-full border px-2.5 py-0.5',
									typeIds.has(type.id) && 'border-primary bg-primary/10',
								)}
							>
								<input
									type="checkbox"
									className="accent-primary"
									checked={typeIds.has(type.id)}
									onChange={() => toggleType(type.id)}
								/>
								{type.name} ({pois.filter((poi) => poi.poiTypeId === type.id).length})
							</label>
						))}
					<label
						className={cn(
							'flex items-center gap-1.5 rounded-full border px-2.5 py-0.5',
							dangerousOnly && 'border-primary bg-primary/10',
						)}
					>
						<input
							type="checkbox"
							className="accent-primary"
							checked={dangerousOnly}
							onChange={(event) => setDangerousOnly(event.target.checked)}
						/>
						{t('workspace.routing.distribution.dangerous')}
					</label>
				</fieldset>
				<div className={cn(POI_GRID, 'text-xs text-muted-foreground')}>
					<SelectAll
						label={t('workspace.routing.distribution.selectShownPois')}
						ids={shownPois.filter((poi) => poi.state !== 'enRoute').map((poi) => poi.id)}
						selection={selectedPois}
						onChange={onPoisChange}
					/>
					<span>{t('workspace.routing.distribution.poi')}</span>
					<span>{t('workspace.routing.distribution.type')}</span>
					<span>{t('workspace.routing.distribution.state')}</span>
				</div>
				<ul className="min-h-0 flex-1 overflow-y-auto">
					{shownPois.map((poi) => {
						const type = typeById.get(poi.poiTypeId)
						const enRoute = poi.state === 'enRoute'
						return (
							<li key={poi.id}>
								<label
									className={cn(POI_GRID, 'min-h-8 rounded-lg', enRoute && 'text-muted-foreground')}
								>
									<input
										type="checkbox"
										className="accent-primary"
										checked={!enRoute && selectedPois.has(poi.id)}
										disabled={enRoute}
										onChange={(event) =>
											onPoisChange(withAll(selectedPois, [poi.id], event.target.checked))
										}
									/>
									<span className="truncate">{poi.name}</span>
									<span className="flex min-w-0 items-center gap-1.5">
										<span
											aria-hidden="true"
											className="size-2.5 shrink-0 rounded-full border-2"
											style={{ borderColor: type?.color }}
										/>
										<span className="truncate">{type?.name}</span>
									</span>
									<span className="text-muted-foreground">
										{t(`workspace.routing.distribution.poiState.${poi.state}`)}
									</span>
								</label>
							</li>
						)
					})}
				</ul>
			</section>
		</div>
	)
}
