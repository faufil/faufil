import {
	ACTIVITIES,
	type Activity,
	type ActivityId,
	type ActivityTypeSelection,
	DEFAULT_ACTIVITY_ID,
	type LocalizedName,
	isTypeNameTaken,
} from '@faufil/domain'

// « Ajouter depuis une activité » — what the dialog shows and sends, kept apart from
// React so the rules are tested on their own. A Type whose French or English name is already in
// the Organization's list is « Déjà dans la liste »: never checked, never sent (the server skips
// it anyway). Every other Type starts checked.

export type ActivityCatalog = 'poi' | 'zone' | 'asset'

// The Modèles page the dialog was opened from comes first, then the usual order.
export function catalogOrder(first: ActivityCatalog): ActivityCatalog[] {
	return [first, ...(['poi', 'zone', 'asset'] as const).filter((catalog) => catalog !== first)]
}

export type ExistingNames = Record<ActivityCatalog, readonly string[]>

type CatalogType = { key: string; name: LocalizedName }

export function activityTypes(activity: Activity, catalog: ActivityCatalog): CatalogType[] {
	if (catalog === 'poi') return activity.poiTypes
	if (catalog === 'zone') return activity.zoneTypes
	return activity.assetTypes
}

export function isTaken(type: CatalogType, existing: readonly string[]): boolean {
	return isTypeNameTaken(type.name, existing)
}

export type Checked = Record<ActivityCatalog, ReadonlySet<string>>

// The Types checked when an Activity is chosen: all those not already in the list.
export function defaultChecked(activity: Activity, existing: ExistingNames): Checked {
	const pick = (catalog: ActivityCatalog) =>
		new Set(
			activityTypes(activity, catalog)
				.filter((type) => !isTaken(type, existing[catalog]))
				.map((type) => type.key),
		)
	return { poi: pick('poi'), zone: pick('zone'), asset: pick('asset') }
}

export function toggleChecked(checked: Checked, catalog: ActivityCatalog, key: string): Checked {
	const next = new Set(checked[catalog])
	if (!next.delete(key)) next.add(key)
	return { ...checked, [catalog]: next }
}

export function checkedCount(checked: Checked): number {
	return checked.poi.size + checked.zone.size + checked.asset.size
}

export function toSelection(checked: Checked): ActivityTypeSelection {
	return {
		poiTypeKeys: [...checked.poi],
		zoneTypeKeys: [...checked.zone],
		assetTypeKeys: [...checked.asset],
	}
}

// The Activity open at first: the first one with something left to add, so an Organization
// that started from « Général » doesn't open on a list where everything is greyed.
export function initialActivity(existing: ExistingNames): ActivityId {
	const useful = ACTIVITIES.find((activity) => checkedCount(defaultChecked(activity, existing)) > 0)
	return useful?.id ?? DEFAULT_ACTIVITY_ID
}
