import type { ReactNode } from 'react'
import { useId } from 'react'
import { useTranslation } from 'react-i18next'

import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'

import { FilterSelect, withAll } from '../routing/distribution-select-parts'
import { NO_TEAM, type PoiStateFilter } from '../routing/distribution-selection'
import { MoyenTourLabel, PositionHint } from '../routing/moyen-position'
import type { DistributionFlow } from '../routing/use-distribution-flow'

// Steps 1 and 2 of « Nouveau routage » on a phone: the Moyens, then the POI,
// one list at a time, each row a full-width line a finger can tick. Same filters and choices
// as the desktop window's two columns (`distribution-select-step.tsx`).

const unique = <T,>(values: T[]) => [...new Set(values)]

function AllNone({
	allLabel,
	onAll,
	onNone,
}: {
	allLabel: string
	onAll: () => void
	onNone: () => void
}) {
	const { t } = useTranslation()
	const link = 'min-h-11 px-1 text-primary'
	return (
		<div className="flex gap-3">
			<button type="button" className={link} onClick={onAll}>
				{allLabel}
			</button>
			<button type="button" className={link} onClick={onNone}>
				{t('workspace.routing.distribution.none')}
			</button>
		</div>
	)
}

function CheckRow({
	checked,
	disabled,
	onChange,
	title,
	detail,
}: {
	checked: boolean
	disabled?: boolean
	onChange: (checked: boolean) => void
	title: string
	detail: ReactNode
}) {
	return (
		<li>
			<label
				className={cn(
					'flex min-h-14 items-center gap-3 border-b px-4 py-2',
					checked && 'bg-primary/10',
					disabled && 'text-muted-foreground',
				)}
			>
				<input
					type="checkbox"
					className="size-5 shrink-0 accent-primary"
					checked={checked}
					disabled={disabled}
					onChange={(event) => onChange(event.target.checked)}
				/>
				<span className="flex min-w-0 flex-1 flex-col">
					<span className="truncate text-base">{title}</span>
					<span className="flex min-w-0 gap-1 text-sm text-muted-foreground">{detail}</span>
				</span>
			</label>
		</li>
	)
}

type Teams = { teams: { id: string; name: string }[] }

export function PhoneMoyenPicks({ flow, teams }: { flow: DistributionFlow } & Teams) {
	const { t } = useTranslation()
	const { rows, shownMoyens, selectedMoyens, setPickedMoyens, filters } = flow
	const profiles = unique(rows.flatMap((row) => row.profile ?? []))
	const statuses = [...new Map(rows.map((row) => [row.statusId, row.statusLabel]))]
	return (
		<div className="flex flex-col">
			<div className="flex flex-col gap-2 px-4 pb-1">
				<div className="grid grid-cols-2 gap-2">
					<FilterSelect
						label={t('workspace.routing.distribution.profile')}
						value={filters.profile}
						onChange={filters.setProfile}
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
						value={filters.teamId}
						onChange={filters.setTeamId}
						options={[
							['', t('workspace.routing.distribution.allTeams')],
							...teams.map((team): [string, string] => [team.id, team.name]),
							[NO_TEAM, t('workspace.routing.distribution.noTeam')],
						]}
					/>
					<FilterSelect
						label={t('workspace.routing.distribution.status')}
						value={filters.statusId}
						onChange={filters.setStatusId}
						options={[['', t('workspace.routing.distribution.allStatuses')], ...statuses]}
					/>
				</div>
				<AllNone
					allLabel={t('workspace.routing.distribution.allAvailable')}
					onAll={() => setPickedMoyens(new Set(rows.filter((r) => !r.blocked).map((r) => r.id)))}
					onNone={() => setPickedMoyens(new Set())}
				/>
			</div>
			<ul className="border-t">
				{shownMoyens.map((row) => (
					<CheckRow
						key={row.id}
						checked={!row.blocked && selectedMoyens.has(row.id)}
						disabled={row.blocked}
						onChange={(checked) => setPickedMoyens(withAll(selectedMoyens, [row.id], checked))}
						title={row.name}
						detail={
							<>
								{row.profile && (
									<span className="shrink-0">
										{t(`assetTypes.profileOptions.${row.profile}`)} ·
									</span>
								)}
								<MoyenTourLabel row={row} />
							</>
						}
					/>
				))}
			</ul>
			<div className="px-4 pt-3">
				<PositionHint shown={shownMoyens} selected={selectedMoyens} />
			</div>
		</div>
	)
}

export function PhonePoiPicks({
	flow,
	poiTypes,
}: {
	flow: DistributionFlow
	poiTypes: { id: string; name: string; color: string }[]
}) {
	const { t } = useTranslation()
	const id = useId()
	const { choices, shownPois, selectedPois, setPickedPois, filters } = flow
	const typeById = new Map(poiTypes.map((type) => [type.id, type]))
	const pickable = choices.filter((poi) => poi.state !== 'enRoute').map((poi) => poi.id)
	const chip = (active: boolean) =>
		cn(
			'flex min-h-9 items-center gap-1.5 rounded-full border px-3',
			active && 'border-primary bg-primary/10',
		)
	return (
		<div className="flex flex-col">
			<div className="flex flex-col gap-2 px-4 pb-1">
				<div className="flex flex-col gap-1">
					<label htmlFor={`${id}-search`}>{t('workspace.routing.distribution.search')}</label>
					<Input
						id={`${id}-search`}
						type="search"
						value={filters.query}
						placeholder={t('workspace.routing.distribution.searchPlaceholder')}
						onChange={(event) => filters.setQuery(event.target.value)}
						className="h-11 text-base"
					/>
				</div>
				<FilterSelect
					label={t('workspace.routing.distribution.state')}
					value={filters.state}
					onChange={(value) => filters.setState(value as PoiStateFilter)}
					options={(['free', 'freeAndPlanned', 'all'] as const).map((value) => [
						value,
						t(`workspace.routing.distribution.stateFilter.${value}`),
					])}
				/>
				<fieldset className="flex flex-wrap gap-2 pt-1">
					<legend className="sr-only">{t('workspace.routing.distribution.types')}</legend>
					{poiTypes
						.filter((type) => choices.some((poi) => poi.poiTypeId === type.id))
						.map((type) => (
							<label key={type.id} className={chip(filters.typeIds.has(type.id))}>
								<input
									type="checkbox"
									className="accent-primary"
									checked={filters.typeIds.has(type.id)}
									onChange={() =>
										filters.setTypeIds(
											withAll(filters.typeIds, [type.id], !filters.typeIds.has(type.id)),
										)
									}
								/>
								{type.name} ({choices.filter((poi) => poi.poiTypeId === type.id).length})
							</label>
						))}
					<label className={chip(filters.dangerousOnly)}>
						<input
							type="checkbox"
							className="accent-primary"
							checked={filters.dangerousOnly}
							onChange={(event) => filters.setDangerousOnly(event.target.checked)}
						/>
						{t('workspace.routing.distribution.dangerous')}
					</label>
				</fieldset>
				<AllNone
					allLabel={t('workspace.routing.distribution.all')}
					onAll={() => setPickedPois(new Set(pickable))}
					onNone={() => setPickedPois(new Set())}
				/>
			</div>
			<ul className="border-t">
				{shownPois.map((poi) => {
					const type = typeById.get(poi.poiTypeId)
					const enRoute = poi.state === 'enRoute'
					return (
						<CheckRow
							key={poi.id}
							checked={!enRoute && selectedPois.has(poi.id)}
							disabled={enRoute}
							onChange={(checked) => setPickedPois(withAll(selectedPois, [poi.id], checked))}
							title={poi.name}
							detail={
								<>
									<span
										aria-hidden="true"
										className="mt-1 size-2.5 shrink-0 rounded-full border-2"
										style={{ borderColor: type?.color }}
									/>
									<span className="truncate">
										{type?.name} · {t(`workspace.routing.distribution.poiState.${poi.state}`)}
									</span>
								</>
							}
						/>
					)
				})}
			</ul>
		</div>
	)
}
