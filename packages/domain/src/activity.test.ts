import { describe, expect, it } from 'vitest'

import {
	ACTIVITIES,
	ACTIVITY_IDS,
	activityIdSchema,
	getActivity,
	isTypeNameTaken,
	normalizeTypeName,
} from './activity'
import rawCatalogue from './activity-catalogue.json'
import { ICON_NAMES } from './icon'
import { createOrganizationInputSchema } from './organization'
import { acceptOrganizationProvisioningInviteInputSchema } from './organization-provisioning-invite'
import { createFirstAdminInputSchema } from './setup'

const icons = new Set<string>(ICON_NAMES)

describe('Activity catalogue', () => {
	it('lists the identifiers in catalogue order', () => {
		expect(rawCatalogue.map((activity) => activity.id)).toEqual([...ACTIVITY_IDS])
	})

	it('refuses an unknown identifier', () => {
		expect(activityIdSchema.safeParse('knitting').success).toBe(false)
	})

	describe.each(ACTIVITIES.map((activity) => [activity.id, activity] as const))(
		'%s',
		(_, activity) => {
			const types = [...activity.poiTypes, ...activity.zoneTypes, ...activity.assetTypes]

			it('uses icons from ICON_NAMES', () => {
				const used = [
					activity.icon,
					...activity.poiTypes.map((t) => t.icon),
					...activity.assetTypes.map((t) => t.icon),
				]
				expect(used.filter((icon) => !icons.has(icon))).toEqual([])
			})

			it('has no duplicate key in each list', () => {
				for (const list of [activity.poiTypes, activity.zoneTypes, activity.assetTypes]) {
					const keys = list.map((t) => t.key)
					expect(new Set(keys).size).toBe(keys.length)
				}
			})

			// Creation skips a name already in the list: two Types sharing one would lose one.
			it('has no two Types with the same name in a list, ignoring case and accents', () => {
				for (const list of [activity.poiTypes, activity.zoneTypes, activity.assetTypes]) {
					const names = list.flatMap((t) => [t.name.fr, t.name.en].map(normalizeTypeName))
					const perType = list.map(
						(t) => new Set([t.name.fr, t.name.en].map(normalizeTypeName)).size,
					)
					expect(new Set(names).size).toBe(perType.reduce((sum, n) => sum + n, 0))
				}
			})

			it('names every Type in French and English', () => {
				for (const type of types) {
					expect(type.name.fr.trim()).not.toBe('')
					expect(type.name.en.trim()).not.toBe('')
				}
			})

			it('has at least four POI Types, the field quick buttons', () => {
				expect(activity.poiTypes.length).toBeGreaterThanOrEqual(4)
			})
		},
	)

	it('keeps the Types of « Général » shipped before Activities', () => {
		const general = getActivity('general')
		expect(general.poiTypes.map((t) => [t.name.fr, t.icon, t.color, t.dangerous])).toEqual([
			['Poste de commandement', 'Flag', '#3b82f6', false],
			['Poste de secours', 'Cross', '#22c55e', false],
			['Zone dangereuse', 'AlertTriangle', '#ef4444', true],
			['Point de rassemblement', 'Users', '#eab308', false],
		])
		expect(
			general.zoneTypes.map((t) => [
				t.name.fr,
				t.defaultKind,
				t.strokeColor,
				t.strokeStyle,
				t.strokeWidth,
				t.fillColor,
			]),
		).toEqual([
			['Interdite', 'interdite', '#ef4444', 'dashed', 3, '#ef444433'],
			['Dangereuse', 'interdite', '#f97316', 'solid', 2, '#f9731633'],
			['Information', 'information', '#3b82f6', 'solid', 2, null],
		])
		expect(general.assetTypes.map((t) => [t.name.fr, t.profile, t.icon])).toEqual([
			['Piéton', 'pedestrian', 'Footprints'],
			['Véhicule', 'vehicle', 'Car'],
			['Véhicule lourd', 'heavy_vehicle', 'Truck'],
			['Nautique', 'nautical', 'Ship'],
			['Aérien', 'aerial', 'Plane'],
		])
	})

	it('gives mountain rescue 8 POI, 4 Zone and 5 Asset Types', () => {
		const activity = getActivity('mountain-rescue')
		expect([
			activity.poiTypes.length,
			activity.zoneTypes.length,
			activity.assetTypes.length,
		]).toEqual([8, 4, 5])
		const zone = (fr: string) => activity.zoneTypes.find((t) => t.name.fr === fr)
		expect(zone('Pente à éviter')?.defaultKind).toBe('interdite')
		expect(zone('Avalanche')?.defaultKind).toBe('information')
		expect(activity.poiTypes.find((t) => t.name.fr === 'Danger')?.dangerous).toBe(true)
	})
})

// The three creation inputs check the Activity before any handler runs, so before any account.
describe('Activity on the creation inputs', () => {
	const inputs = [
		['organization.create', createOrganizationInputSchema, { name: 'Org', tag: 'ORG' }],
		[
			'setup.createFirstAdmin',
			createFirstAdminInputSchema,
			{
				name: 'Ada',
				email: 'ada@example.test',
				password: 'correct-horse',
				organizationName: 'Org',
				organizationTag: 'ORG',
				setupToken: 'token',
			},
		],
		[
			'org-invite accept',
			acceptOrganizationProvisioningInviteInputSchema,
			{ organizationName: 'Org', adminName: 'Ada', password: 'correct-horse' },
		],
	] as const

	it.each(inputs)('%s takes an Activity and a language, both optional', (_, schema, base) => {
		expect(schema.safeParse(base).success).toBe(true)
		expect(schema.safeParse({ ...base, activity: 'wildlife', locale: 'en' }).success).toBe(true)
	})

	it.each(inputs)('%s refuses an unknown Activity or language', (_, schema, base) => {
		expect(schema.safeParse({ ...base, activity: 'knitting' }).success).toBe(false)
		expect(schema.safeParse({ ...base, locale: 'de' }).success).toBe(false)
	})
})

describe('isTypeNameTaken', () => {
	it('ignores case and accents', () => {
		expect(normalizeTypeName('  Véhicule LOURD ')).toBe('vehicule lourd')
		expect(isTypeNameTaken({ fr: 'Piéton', en: 'Pedestrian' }, ['PIETON'])).toBe(true)
	})

	it('matches the English name too', () => {
		expect(isTypeNameTaken({ fr: 'Piéton', en: 'Pedestrian' }, ['pedestrian'])).toBe(true)
	})

	it('lets a new name through', () => {
		expect(isTypeNameTaken({ fr: 'Piéton', en: 'Pedestrian' }, ['Véhicule'])).toBe(false)
	})
})
