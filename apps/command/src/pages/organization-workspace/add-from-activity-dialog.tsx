import {
	ACTIVITIES,
	type Activity,
	type ActivityId,
	type ActivityLocale,
	type LocalizedName,
} from '@faufil/domain'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ChevronDown, LibraryBig } from 'lucide-react'
import { type ReactNode, useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

import { activityLocaleOf } from '@/components/activity-step'
import {
	AssetTypeIcon,
	PoiTypeMarker,
	ZoneTypeSwatch,
} from '@/components/activity-step/activity-type-markers'
import { ICON_COMPONENTS } from '@/components/icon-picker'
import { Button } from '@/components/ui/button'
import {
	Dialog,
	DialogContent,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { Select } from '@/components/ui/select'
import { useTRPC } from '@/lib/trpc'
import { cn } from '@/lib/utils'

import {
	type ActivityCatalog,
	type Checked,
	type ExistingNames,
	catalogOrder,
	checkedCount,
	defaultChecked,
	initialActivity,
	isTaken,
	toSelection,
	toggleChecked,
} from './activity-selection'

// « Ajouter depuis une activité » (maquette docs/design-refs/2348-activites, planche 05):
// beside « Créer un type » on the three Types pages, for whoever may change the Modèles. The
// chosen Types go to the end of their list; Operations already created keep their copy.
export function AddFromActivityButton({
	organizationId,
	catalog,
}: {
	organizationId: string
	catalog: ActivityCatalog
}) {
	const { t } = useTranslation()
	const [open, setOpen] = useState(false)
	return (
		<>
			<Button variant="outline" onClick={() => setOpen(true)}>
				<LibraryBig />
				{t('organizationWorkspace.addFromActivity.open')}
			</Button>
			{open && (
				<AddFromActivityDialog
					organizationId={organizationId}
					catalog={catalog}
					onClose={() => setOpen(false)}
				/>
			)}
		</>
	)
}

function useExistingNames(organizationId: string): ExistingNames | undefined {
	const trpc = useTRPC()
	const input = { organizationId }
	const poi = useQuery(trpc.poiTypeTemplate.list.queryOptions(input)).data
	const zone = useQuery(trpc.zoneTypeTemplate.list.queryOptions(input)).data
	const asset = useQuery(trpc.assetTypeTemplate.list.queryOptions(input)).data
	if (!poi || !zone || !asset) return undefined
	const names = (rows: { name: string }[]) => rows.map((row) => row.name)
	return { poi: names(poi), zone: names(zone), asset: names(asset) }
}

function AddFromActivityDialog({
	organizationId,
	catalog,
	onClose,
}: {
	organizationId: string
	catalog: ActivityCatalog
	onClose: () => void
}) {
	const { t } = useTranslation()
	const existing = useExistingNames(organizationId)
	return (
		<Dialog open onOpenChange={(next) => !next && onClose()}>
			<DialogContent className="sm:max-w-2xl">
				<DialogHeader>
					<DialogTitle>{t('organizationWorkspace.addFromActivity.title')}</DialogTitle>
				</DialogHeader>
				{existing && (
					<AddFromActivityForm
						organizationId={organizationId}
						catalog={catalog}
						existing={existing}
						onClose={onClose}
					/>
				)}
			</DialogContent>
		</Dialog>
	)
}

function useAddTypes(organizationId: string, onClose: () => void) {
	const { t } = useTranslation()
	const trpc = useTRPC()
	const queryClient = useQueryClient()
	return useMutation(
		trpc.organization.addTypesFromActivity.mutationOptions({
			onSuccess: (result) => {
				const input = { organizationId }
				for (const key of [
					trpc.poiTypeTemplate.list.queryKey(input),
					trpc.zoneTypeTemplate.list.queryKey(input),
					trpc.assetTypeTemplate.list.queryKey(input),
				]) {
					queryClient.invalidateQueries({ queryKey: key })
				}
				const count = result.poiTypes + result.zoneTypes + result.assetTypes
				toast.success(
					count === 0
						? t('organizationWorkspace.addFromActivity.noneAdded')
						: t('organizationWorkspace.addFromActivity.added', { count }),
				)
				onClose()
			},
		}),
	)
}

function AddFromActivityForm({
	organizationId,
	catalog,
	existing,
	onClose,
}: {
	organizationId: string
	catalog: ActivityCatalog
	existing: ExistingNames
	onClose: () => void
}) {
	const { t, i18n } = useTranslation()
	const locale = activityLocaleOf(i18n.resolvedLanguage ?? i18n.language)
	const [activityId, setActivityId] = useState<ActivityId>(() => initialActivity(existing))
	const activity = ACTIVITIES.find((candidate) => candidate.id === activityId) ?? ACTIVITIES[0]
	const [checked, setChecked] = useState<Checked>(() => defaultChecked(activity, existing))
	const add = useAddTypes(organizationId, onClose)
	const count = checkedCount(checked)

	function chooseActivity(id: ActivityId) {
		const next = ACTIVITIES.find((candidate) => candidate.id === id)
		if (!next) return
		setActivityId(id)
		setChecked(defaultChecked(next, existing))
	}

	return (
		<>
			<div className="flex max-h-[65vh] flex-col gap-5 overflow-y-auto">
				<ActivitySelect value={activity.id} locale={locale} onChange={chooseActivity} />
				{catalogOrder(catalog).map((section) => (
					<TypeSection
						key={section}
						catalog={section}
						activity={activity}
						locale={locale}
						existing={existing[section]}
						checked={checked[section]}
						onToggle={(key) => setChecked(toggleChecked(checked, section, key))}
					/>
				))}
			</div>
			<DialogFooter>
				<Button variant="outline" onClick={onClose}>
					{t('common.cancel')}
				</Button>
				<Button
					disabled={count === 0 || add.isPending}
					onClick={() =>
						add.mutate({ organizationId, activity: activity.id, locale, ...toSelection(checked) })
					}
				>
					{t('organizationWorkspace.addFromActivity.submit', { count })}
				</Button>
			</DialogFooter>
		</>
	)
}

function ActivitySelect({
	value,
	locale,
	onChange,
}: {
	value: ActivityId
	locale: ActivityLocale
	onChange: (id: ActivityId) => void
}) {
	const { t } = useTranslation()
	const id = useId()
	const chosen = ACTIVITIES.find((activity) => activity.id === value)
	const Icon = chosen ? (ICON_COMPONENTS[chosen.icon] ?? null) : null
	const groups = activityGroups(locale)
	return (
		<div className="flex flex-col gap-2">
			<Label htmlFor={id}>{t('organizationWorkspace.addFromActivity.activity')}</Label>
			<div className="relative">
				{Icon && (
					<Icon
						aria-hidden="true"
						className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2"
					/>
				)}
				<Select
					id={id}
					value={value}
					onChange={(event) => onChange(event.target.value as ActivityId)}
					className="h-9 appearance-none pr-9 pl-9"
				>
					{groups.map(({ group, activities }) =>
						group ? (
							<optgroup key={group} label={group}>
								{activities.map((activity) => (
									<option key={activity.id} value={activity.id}>
										{activity.name[locale]}
									</option>
								))}
							</optgroup>
						) : (
							activities.map((activity) => (
								<option key={activity.id} value={activity.id}>
									{activity.name[locale]}
								</option>
							))
						),
					)}
				</Select>
				<ChevronDown
					aria-hidden="true"
					className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-muted-foreground"
				/>
			</div>
		</div>
	)
}

// The catalogue's groups in order; « Général » has none and stays on top.
function activityGroups(
	locale: ActivityLocale,
): { group: string | null; activities: Activity[] }[] {
	const groups: { group: string | null; activities: Activity[] }[] = []
	for (const activity of ACTIVITIES) {
		const group = activity.group?.[locale] ?? null
		const last = groups.at(-1)
		if (last && last.group === group) last.activities.push(activity)
		else groups.push({ group, activities: [activity] })
	}
	return groups
}

const SECTION_TITLE: Record<ActivityCatalog, string> = {
	poi: 'activityStep.poiTypes',
	zone: 'activityStep.zoneTypes',
	asset: 'activityStep.assetTypes',
}

type SectionItem = { key: string; name: LocalizedName; marker: ReactNode; note?: string }

// The Types of one section with their marker, as the Modèles show them.
function sectionItems(
	catalog: ActivityCatalog,
	activity: Activity,
	avoided: string,
): SectionItem[] {
	if (catalog === 'poi') {
		return activity.poiTypes.map((type) => ({ ...type, marker: <PoiTypeMarker poiType={type} /> }))
	}
	if (catalog === 'zone') {
		return activity.zoneTypes.map((type) => ({
			...type,
			marker: <ZoneTypeSwatch zoneType={type} />,
			note: type.defaultKind === 'interdite' ? avoided : undefined,
		}))
	}
	return activity.assetTypes.map((type) => ({
		...type,
		marker: <AssetTypeIcon assetType={type} />,
	}))
}

function TypeSection({
	catalog,
	activity,
	locale,
	existing,
	checked,
	onToggle,
}: {
	catalog: ActivityCatalog
	activity: Activity
	locale: ActivityLocale
	existing: readonly string[]
	checked: ReadonlySet<string>
	onToggle: (key: string) => void
}) {
	const { t } = useTranslation()
	const items = sectionItems(catalog, activity, t('zoneTypes.routeEffect.avoided'))
	if (items.length === 0) return null
	return (
		<section className="flex flex-col gap-3">
			<h3 className="text-sm font-medium">
				{t(SECTION_TITLE[catalog])}{' '}
				<span className="font-normal text-muted-foreground">
					{t('organizationWorkspace.addFromActivity.chosen', {
						chosen: checked.size,
						total: items.length,
					})}
				</span>
			</h3>
			<ul className="grid gap-x-4 gap-y-3 sm:grid-cols-2">
				{items.map((item) => (
					<TypeOption
						key={item.key}
						name={item.name[locale]}
						taken={isTaken(item, existing)}
						checked={checked.has(item.key)}
						onToggle={() => onToggle(item.key)}
						marker={item.marker}
						note={item.note}
					/>
				))}
			</ul>
		</section>
	)
}

function TypeOption({
	name,
	taken,
	checked,
	onToggle,
	marker,
	note,
}: {
	name: string
	taken: boolean
	checked: boolean
	onToggle: () => void
	marker: ReactNode
	note?: string
}) {
	const { t } = useTranslation()
	return (
		<li>
			<label
				className={cn('flex items-center gap-3', taken ? 'cursor-not-allowed' : 'cursor-pointer')}
			>
				<input
					type="checkbox"
					className="size-4 shrink-0 accent-primary"
					checked={checked && !taken}
					disabled={taken}
					onChange={onToggle}
				/>
				<span className={cn('flex items-center gap-3', taken && 'opacity-60')}>{marker}</span>
				<span className="flex flex-col">
					<span>{name}</span>
					{taken ? (
						<span className="text-xs text-muted-foreground">
							{t('organizationWorkspace.addFromActivity.alreadyInList')}
						</span>
					) : (
						note && <span className="text-xs text-destructive">{note}</span>
					)}
				</span>
			</label>
		</li>
	)
}
