import { describe, expect, it } from 'vitest'
import {
	type OperationJournalExisting,
	buildOperationJournalDescriptions,
} from './operation-journal'

const BASE_EXISTING: OperationJournalExisting = {
	status: 'PREPARING',
	name: 'Exercice Diois',
	selfServiceAssetChangeEnabled: true,
	fieldRepliesEnabled: true,
	sosEnabled: true,
	soloOutingEnabled: false,
	soloCheckInIntervalMinutes: 60,
	soloGraceMinutes: 5,
	soloSignalLostMinutes: 30,
	soloNoMovementEnabled: false,
	soloNoMovementMinutes: 15,
	batteryLowThresholdPercent: 20,
	fieldPoiCreationEnabled: true,
	fieldPoiSelfAssignmentEnabled: true,
	fieldTourReorderEnabled: false,
	tourAutoAdvanceEnabled: false,
	dangerousPoiAvoidanceRadiusMeters: 10,
	perimeterWest: null,
	perimeterSouth: null,
	perimeterEast: null,
	perimeterNorth: null,
}

describe('buildOperationJournalDescriptions, Sortie en solo', () => {
	it('lists the solo outing toggle and each changed delay', () => {
		const result = buildOperationJournalDescriptions(
			BASE_EXISTING,
			{
				soloOutingEnabled: true,
				soloCheckInIntervalMinutes: 30,
				soloGraceMinutes: 5,
				batteryLowThresholdPercent: 25,
			},
			undefined,
		)
		expect(result.settingsDescription).toBe(
			'Sortie en solo : désactivé → activé. Intervalle de Check-in : 60 min → 30 min. Seuil de batterie faible : 20 % → 25 %.',
		)
	})

	it('lists the no-movement detection and its delay', () => {
		const result = buildOperationJournalDescriptions(
			BASE_EXISTING,
			{ soloNoMovementEnabled: true, soloNoMovementMinutes: 20 },
			undefined,
		)
		expect(result.settingsDescription).toBe(
			"Détection d'immobilité : désactivé → activé. Délai d'immobilité : 15 min → 20 min.",
		)
	})
})

describe('buildOperationJournalDescriptions', () => {
	it('describes a status transition, and nothing else, when only status changes', () => {
		const result = buildOperationJournalDescriptions(BASE_EXISTING, { status: 'ACTIVE' }, undefined)
		expect(result.statusDescription).toBe('Statut : Préparation → Ouverte.')
		expect(result.settingsDescription).toBeNull()
	})

	it('describes each of the three status transitions with their own labels', () => {
		expect(
			buildOperationJournalDescriptions(
				{ ...BASE_EXISTING, status: 'ACTIVE' },
				{ status: 'CLOSED' },
				undefined,
			).statusDescription,
		).toBe('Statut : Ouverte → Clôturée.')
		expect(
			buildOperationJournalDescriptions(
				{ ...BASE_EXISTING, status: 'CLOSED' },
				{ status: 'PREPARING' },
				undefined,
			).statusDescription,
		).toBe('Statut : Clôturée → Préparation.')
	})

	it('produces no status description when status is omitted or unchanged', () => {
		expect(
			buildOperationJournalDescriptions(BASE_EXISTING, {}, undefined).statusDescription,
		).toBeNull()
		expect(
			buildOperationJournalDescriptions(BASE_EXISTING, { status: 'PREPARING' }, undefined)
				.statusDescription,
		).toBeNull()
	})

	it('names a renamed Operation by its old and new name', () => {
		const result = buildOperationJournalDescriptions(
			BASE_EXISTING,
			{ name: 'Exercice Diois J2' },
			undefined,
		)
		expect(result.settingsDescription).toBe('Nom : Exercice Diois → Exercice Diois J2.')
	})

	// AC2 — each of the four field toggles, by its own displayed label.
	it.each([
		['selfServiceAssetChangeEnabled', 'Changement de moyen en libre-service'],
		['fieldRepliesEnabled', 'Réponses du terrain'],
		['fieldPoiCreationEnabled', 'Création de POI par le terrain'],
		['fieldPoiSelfAssignmentEnabled', 'Auto-assignation à un POI par le terrain'],
	] as const)('names %s by its displayed label, before → after', (key, label) => {
		const result = buildOperationJournalDescriptions(BASE_EXISTING, { [key]: false }, undefined)
		expect(result.settingsDescription).toBe(`${label} : activé → désactivé.`)
	})

	it('describes the avoidance radius change in metres', () => {
		const result = buildOperationJournalDescriptions(
			BASE_EXISTING,
			{ dangerousPoiAvoidanceRadiusMeters: 25 },
			undefined,
		)
		expect(result.settingsDescription).toBe("Rayon d'évitement des POI dangereux : 10 m → 25 m.")
	})

	it('describes the Périmètre as défini, modifié, or retiré — never raw floats', () => {
		const perimeter = { west: 4.0, south: 45.0, east: 5.0, north: 46.0 }

		expect(
			buildOperationJournalDescriptions(BASE_EXISTING, {}, perimeter).settingsDescription,
		).toBe('Périmètre : défini.')

		const withPerimeter: OperationJournalExisting = {
			...BASE_EXISTING,
			perimeterWest: perimeter.west,
			perimeterSouth: perimeter.south,
			perimeterEast: perimeter.east,
			perimeterNorth: perimeter.north,
		}
		expect(
			buildOperationJournalDescriptions(withPerimeter, {}, { ...perimeter, north: 46.5 })
				.settingsDescription,
		).toBe('Périmètre : modifié.')
		expect(buildOperationJournalDescriptions(withPerimeter, {}, null).settingsDescription).toBe(
			'Périmètre : retiré.',
		)
	})

	it('is a no-op on an unchanged Périmètre, and on removing one that was never set', () => {
		const perimeter = { west: 4.0, south: 45.0, east: 5.0, north: 46.0 }
		const withPerimeter: OperationJournalExisting = {
			...BASE_EXISTING,
			perimeterWest: perimeter.west,
			perimeterSouth: perimeter.south,
			perimeterEast: perimeter.east,
			perimeterNorth: perimeter.north,
		}
		expect(
			buildOperationJournalDescriptions(withPerimeter, {}, perimeter).settingsDescription,
		).toBeNull()
		expect(
			buildOperationJournalDescriptions(BASE_EXISTING, {}, null).settingsDescription,
		).toBeNull()
		// `perimeter: undefined` (omitted from the call) must also leave it untouched.
		expect(
			buildOperationJournalDescriptions(withPerimeter, {}, undefined).settingsDescription,
		).toBeNull()
	})

	it('produces neither description when nothing actually changed', () => {
		const result = buildOperationJournalDescriptions(
			BASE_EXISTING,
			{
				name: BASE_EXISTING.name,
				status: BASE_EXISTING.status,
				selfServiceAssetChangeEnabled: true,
			},
			undefined,
		)
		expect(result.statusDescription).toBeNull()
		expect(result.settingsDescription).toBeNull()
	})

	it('enumerates every changed setting in one description when several change together', () => {
		const result = buildOperationJournalDescriptions(
			BASE_EXISTING,
			{ name: 'Renamed', fieldRepliesEnabled: false, dangerousPoiAvoidanceRadiusMeters: 30 },
			undefined,
		)
		expect(result.settingsDescription).toBe(
			"Nom : Exercice Diois → Renamed. Réponses du terrain : activé → désactivé. Rayon d'évitement des POI dangereux : 10 m → 30 m.",
		)
	})

	it('produces both descriptions when status and a setting change together', () => {
		const result = buildOperationJournalDescriptions(
			BASE_EXISTING,
			{ status: 'ACTIVE', name: 'Renamed' },
			undefined,
		)
		expect(result.statusDescription).toBe('Statut : Préparation → Ouverte.')
		expect(result.settingsDescription).toBe('Nom : Exercice Diois → Renamed.')
	})
})
