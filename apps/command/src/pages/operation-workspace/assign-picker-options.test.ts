import { describe, expect, it } from 'vitest'

import {
	NEW_TEMPORARY_ASSET,
	assetSectionsForMember,
	filterPickerSections,
	personSectionsForAsset,
} from './assign-picker-options'

const labels = {
	unassigned: 'Non affectés',
	onBoard: 'Sur un Moyen',
	onAsset: (name: string) => `sur ${name}`,
	noTeam: 'Sans équipe',
	newTemporaryAsset: 'Nouveau Moyen temporaire',
}

const member = (userId: string, userName: string, isPublicLinkService = false) => ({
	userId,
	userName,
	isPublicLinkService,
})
const crew = (userId: string, assetId: string) => ({ userId, assetId })
const asset = (id: string, name: string, teamId: string | null = null) => ({ id, name, teamId })

describe('personSectionsForAsset', () => {
	const members = [
		member('u1', 'Alice'),
		member('u2', 'Bruno'),
		member('u3', 'Chloé'),
		member('svc', 'Lien public', true),
	]
	const assets = [asset('a1', 'VL 1'), asset('a2', 'VL 2')]

	it('lists unassigned members first, then people aboard another Moyen with its name', () => {
		const sections = personSectionsForAsset({
			assetId: 'a1',
			members,
			activeAssignments: [crew('u2', 'a2')],
			assets,
			labels,
		})
		expect(sections).toEqual([
			{
				key: 'unassigned',
				title: 'Non affectés',
				options: [
					{ value: 'u1', label: 'Alice' },
					{ value: 'u3', label: 'Chloé' },
				],
			},
			{
				key: 'on-board',
				title: 'Sur un Moyen',
				options: [{ value: 'u2', label: 'Bruno', detail: 'sur VL 2' }],
			},
		])
	})

	it("leaves out the Moyen's own crew and the public link's service account", () => {
		const sections = personSectionsForAsset({
			assetId: 'a1',
			members,
			activeAssignments: [crew('u1', 'a1'), crew('svc', 'a2')],
			assets,
			labels,
		})
		const values = sections.flatMap((section) => section.options.map((option) => option.value))
		expect(values).toEqual(['u2', 'u3'])
	})

	it('drops an empty section', () => {
		const sections = personSectionsForAsset({
			assetId: 'a1',
			members: [member('u1', 'Alice')],
			activeAssignments: [],
			assets,
			labels,
		})
		expect(sections.map((section) => section.key)).toEqual(['unassigned'])
	})
})

describe('assetSectionsForMember', () => {
	it('groups Moyens by Team in Team order, then « Sans équipe », then the new temporary Moyen', () => {
		const sections = assetSectionsForMember({
			teams: [
				{ id: 't1', name: 'Alpha' },
				{ id: 't2', name: 'Bravo' },
				{ id: 't3', name: 'Vide' },
			],
			assets: [asset('a1', 'VL 1', 't2'), asset('a2', 'VSAV', null), asset('a3', 'VL 3', 't1')],
			labels,
		})
		expect(sections).toEqual([
			{ key: 't1', title: 'Alpha', options: [{ value: 'a3', label: 'VL 3' }] },
			{ key: 't2', title: 'Bravo', options: [{ value: 'a1', label: 'VL 1' }] },
			{ key: 'none', title: 'Sans équipe', options: [{ value: 'a2', label: 'VSAV' }] },
			{
				key: 'new',
				title: null,
				sticky: true,
				options: [{ value: NEW_TEMPORARY_ASSET, label: 'Nouveau Moyen temporaire' }],
			},
		])
	})
})

describe('filterPickerSections', () => {
	const sections = [
		{
			key: 'a',
			title: 'A',
			options: [
				{ value: '1', label: 'Élodie' },
				{ value: '2', label: 'Marc', detail: 'sur VL 2' },
			],
		},
		{ key: 'b', title: 'B', options: [{ value: '3', label: 'Zoé' }] },
		{ key: 'new', title: null, sticky: true, options: [{ value: 'n', label: 'Nouveau' }] },
	]

	it('matches label or detail, ignoring case and accents, and drops emptied sections', () => {
		expect(filterPickerSections(sections, 'elo').map((section) => section.key)).toEqual([
			'a',
			'new',
		])
		expect(filterPickerSections(sections, 'vl 2')[0]?.options).toEqual([
			{ value: '2', label: 'Marc', detail: 'sur VL 2' },
		])
	})

	it('keeps a sticky section whatever the query', () => {
		expect(filterPickerSections(sections, 'xyz').map((section) => section.key)).toEqual(['new'])
	})

	it('returns everything for a blank query', () => {
		expect(filterPickerSections(sections, '  ')).toEqual(sections)
	})
})
