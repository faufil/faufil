import { describe, expect, it } from 'vitest'

import { deriveOrganizationHealth } from './instance-organization-adoption'

const NOW = new Date('2026-09-17T12:00:00Z')
const daysAgo = (days: number) => new Date(NOW.getTime() - days * 24 * 60 * 60 * 1000)
const hoursAgo = (hours: number) => new Date(NOW.getTime() - hours * 60 * 60 * 1000)

describe('deriveOrganizationHealth (ordered rules, first match wins)', () => {
	it('rule 1: no Operation at all, created 14 days ago or more → "neverUsed", bad', () => {
		expect(
			deriveOrganizationHealth(
				{
					hasAnyOperation: false,
					createdAt: daysAgo(20),
					hasActiveOperation: false,
					freshAssets: 0,
					totalAssets: 0,
					lastActivityAt: null,
				},
				NOW,
			),
		).toEqual({ health: 'bad', state: 'neverUsed' })

		// Exactly at the 14-day boundary still counts.
		expect(
			deriveOrganizationHealth(
				{
					hasAnyOperation: false,
					createdAt: daysAgo(14),
					hasActiveOperation: false,
					freshAssets: 0,
					totalAssets: 0,
					lastActivityAt: null,
				},
				NOW,
			).state,
		).toBe('neverUsed')
	})

	it('rule 1 beats rule 2: an Organization without any Operation, created 20 days ago, is "Jamais utilisée", never "Démarrage incomplet"', () => {
		const result = deriveOrganizationHealth(
			{
				hasAnyOperation: false,
				createdAt: daysAgo(20),
				hasActiveOperation: false,
				freshAssets: 0,
				totalAssets: 0,
				lastActivityAt: null,
			},
			NOW,
		)
		expect(result.state).toBe('neverUsed')
		expect(result.state).not.toBe('incompleteStart')
	})

	it('rule 2: no Operation, created less than 14 days ago → "incompleteStart", warn', () => {
		expect(
			deriveOrganizationHealth(
				{
					hasAnyOperation: false,
					createdAt: daysAgo(1),
					hasActiveOperation: false,
					freshAssets: 0,
					totalAssets: 0,
					lastActivityAt: null,
				},
				NOW,
			),
		).toEqual({ health: 'warn', state: 'incompleteStart' })
	})

	it('rule 3: an ACTIVE Operation with fewer than half its Assets fresh → "mostlySilentAssets", warn', () => {
		expect(
			deriveOrganizationHealth(
				{
					hasAnyOperation: true,
					createdAt: daysAgo(100),
					hasActiveOperation: true,
					freshAssets: 4,
					totalAssets: 9,
					lastActivityAt: hoursAgo(1),
				},
				NOW,
			),
		).toEqual({ health: 'warn', state: 'mostlySilentAssets' })

		// Exactly half fresh does not trigger the rule (must be *fewer* than half).
		expect(
			deriveOrganizationHealth(
				{
					hasAnyOperation: true,
					createdAt: daysAgo(100),
					hasActiveOperation: true,
					freshAssets: 5,
					totalAssets: 10,
					lastActivityAt: hoursAgo(1),
				},
				NOW,
			).state,
		).not.toBe('mostlySilentAssets')
	})

	it('rule 3 is skipped when the Organization has no Asset at all — an empty ratio is not "mostly silent"', () => {
		const result = deriveOrganizationHealth(
			{
				hasAnyOperation: true,
				createdAt: daysAgo(100),
				hasActiveOperation: true,
				freshAssets: 0,
				totalAssets: 0,
				lastActivityAt: hoursAgo(1),
			},
			NOW,
		)
		expect(result.state).not.toBe('mostlySilentAssets')
		expect(result).toEqual({ health: 'ok', state: 'activeInProgress' })
	})

	it('rule 4: an ACTIVE Operation with at least half its Assets fresh → "activeInProgress", ok', () => {
		expect(
			deriveOrganizationHealth(
				{
					hasAnyOperation: true,
					createdAt: daysAgo(100),
					hasActiveOperation: true,
					freshAssets: 14,
					totalAssets: 16,
					lastActivityAt: hoursAgo(1),
				},
				NOW,
			),
		).toEqual({ health: 'ok', state: 'activeInProgress' })
	})

	it('rule 5: no ACTIVE Operation, last activity more than 30 days ago (or never) → "dormant", warn', () => {
		expect(
			deriveOrganizationHealth(
				{
					hasAnyOperation: true,
					createdAt: daysAgo(100),
					hasActiveOperation: false,
					freshAssets: 0,
					totalAssets: 0,
					lastActivityAt: daysAgo(31),
				},
				NOW,
			),
		).toEqual({ health: 'warn', state: 'dormant' })

		expect(
			deriveOrganizationHealth(
				{
					hasAnyOperation: true,
					createdAt: daysAgo(100),
					hasActiveOperation: false,
					freshAssets: 0,
					totalAssets: 0,
					lastActivityAt: null,
				},
				NOW,
			).state,
		).toBe('dormant')
	})

	it('rule 6: no ACTIVE Operation, last activity less than 24h ago → "activeDaily", ok', () => {
		expect(
			deriveOrganizationHealth(
				{
					hasAnyOperation: true,
					createdAt: daysAgo(100),
					hasActiveOperation: false,
					freshAssets: 0,
					totalAssets: 0,
					lastActivityAt: hoursAgo(2),
				},
				NOW,
			),
		).toEqual({ health: 'ok', state: 'activeDaily' })
	})

	it('rule 7: no ACTIVE Operation, last activity between 24h and 30 days ago → "activeOccasional", ok', () => {
		expect(
			deriveOrganizationHealth(
				{
					hasAnyOperation: true,
					createdAt: daysAgo(100),
					hasActiveOperation: false,
					freshAssets: 0,
					totalAssets: 0,
					lastActivityAt: daysAgo(10),
				},
				NOW,
			),
		).toEqual({ health: 'ok', state: 'activeOccasional' })
	})

	it('rule 4 wins over rules 5-7 even with old activity: an ACTIVE Operation always reads "Opération ouverte"', () => {
		expect(
			deriveOrganizationHealth(
				{
					hasAnyOperation: true,
					createdAt: daysAgo(100),
					hasActiveOperation: true,
					freshAssets: 9,
					totalAssets: 9,
					lastActivityAt: daysAgo(60),
				},
				NOW,
			).state,
		).toBe('activeInProgress')
	})
})
