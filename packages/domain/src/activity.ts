import { z } from 'zod'

import rawCatalogue from './activity-catalogue.json'
import { assetTypeProfileSchema } from './asset-type'
import { iconNameSchema } from './icon'
import { zoneKindSchema } from './zone'
import { zoneStrokeStyleSchema } from './zone-type'

// « Activities » — a named set of POI, Zone and Asset Types for one trade,
// copied into a new Organization's templates at creation. The data is the validated design
// reference (docs/design-refs/2348-activites/catalogue.json) taken as is: keys, names, icons,
// colours and order. It ships with the code, never as a table, and nothing records which
// Activity an Organization came from.

// The closed list of identifiers, in catalogue order. `activity.test.ts` checks it matches
// the JSON, so a new Activity is added in both places.
export const ACTIVITY_IDS = [
	'general',
	'mountain-rescue',
	'person-search',
	'water-rescue',
	'event',
	'forestry',
	'wildfire',
	'wildlife',
	'local-crisis',
	'distribution',
	'field-service',
] as const
export const activityIdSchema = z.enum(ACTIVITY_IDS)
export type ActivityId = z.infer<typeof activityIdSchema>

export const DEFAULT_ACTIVITY_ID: ActivityId = 'general'

// The language the copied Type names are written in: the creator's.
export const activityLocaleSchema = z.enum(['fr', 'en'])
export type ActivityLocale = z.infer<typeof activityLocaleSchema>
export const DEFAULT_ACTIVITY_LOCALE: ActivityLocale = 'fr'

const localizedSchema = z.object({ fr: z.string().min(1), en: z.string().min(1) })
export type LocalizedName = z.infer<typeof localizedSchema>

const activityPoiTypeSchema = z.object({
	key: z.string().min(1),
	name: localizedSchema,
	icon: iconNameSchema,
	color: z.string().min(1),
	dangerous: z.boolean(),
})
export type ActivityPoiType = z.infer<typeof activityPoiTypeSchema>

const activityZoneTypeSchema = z.object({
	key: z.string().min(1),
	name: localizedSchema,
	strokeColor: z.string().min(1),
	strokeStyle: zoneStrokeStyleSchema,
	strokeWidth: z.number().int().positive(),
	fillColor: z.string().min(1).nullable(),
	defaultKind: zoneKindSchema,
})
export type ActivityZoneType = z.infer<typeof activityZoneTypeSchema>

const activityAssetTypeSchema = z.object({
	key: z.string().min(1),
	name: localizedSchema,
	icon: iconNameSchema,
	profile: assetTypeProfileSchema,
})
export type ActivityAssetType = z.infer<typeof activityAssetTypeSchema>

const activitySchema = z.object({
	id: activityIdSchema,
	group: localizedSchema.nullable(),
	name: localizedSchema,
	icon: iconNameSchema,
	description: localizedSchema,
	poiTypes: z.array(activityPoiTypeSchema),
	zoneTypes: z.array(activityZoneTypeSchema),
	assetTypes: z.array(activityAssetTypeSchema),
})
export type Activity = z.infer<typeof activitySchema>

// Parsed once at load: a malformed catalogue fails every test that imports the package.
export const ACTIVITIES: readonly Activity[] = z.array(activitySchema).parse(rawCatalogue)

export function getActivity(id: ActivityId): Activity {
	const activity = ACTIVITIES.find((candidate) => candidate.id === id)
	if (!activity) throw new Error(`Unknown activity: ${id}`)
	return activity
}

// The optional Activity and language a new Organization starts from (defaults above).
export const activityChoiceSchema = z.object({
	activity: activityIdSchema.optional(),
	locale: activityLocaleSchema.optional(),
})

// The keys of the Types to take from one Activity (« Ajouter depuis une activité »).
export const activityTypeSelectionSchema = z.object({
	poiTypeKeys: z.array(z.string().min(1)).default([]),
	zoneTypeKeys: z.array(z.string().min(1)).default([]),
	assetTypeKeys: z.array(z.string().min(1)).default([]),
})
export type ActivityTypeSelection = z.infer<typeof activityTypeSelectionSchema>

// Adds the chosen Types of an Activity at the end of an Organization's templates.
// Same rights as creating a template (EDITOR/ADMIN).
export const addTypesFromActivityInputSchema = activityTypeSelectionSchema.extend({
	organizationId: z.string().uuid(),
	activity: activityIdSchema,
	locale: activityLocaleSchema,
})
export type AddTypesFromActivityInput = z.input<typeof addTypesFromActivityInputSchema>

export const addTypesFromActivityResultSchema = z.object({
	poiTypes: z.number().int().nonnegative(),
	zoneTypes: z.number().int().nonnegative(),
	assetTypes: z.number().int().nonnegative(),
})
export type AddTypesFromActivityResult = z.infer<typeof addTypesFromActivityResultSchema>

// A Type whose French or English name is already in the list is skipped, ignoring case and
// accents (« Zone Dangereuse » matches « zone dangereuse », « Pieton » matches « Piéton »).
export function normalizeTypeName(name: string): string {
	return name
		.normalize('NFD')
		.replace(/\p{Diacritic}/gu, '')
		.trim()
		.toLocaleLowerCase('fr')
}

export function isTypeNameTaken(name: LocalizedName, existingNames: readonly string[]): boolean {
	const taken = new Set(existingNames.map(normalizeTypeName))
	return taken.has(normalizeTypeName(name.fr)) || taken.has(normalizeTypeName(name.en))
}
