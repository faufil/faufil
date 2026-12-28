import { describe, expect, it } from 'vitest'

import {
	type FeatureDraft,
	changedFields,
	conflictingFields,
	propertiesToRows,
	rowsToProperties,
} from './feature-draft'

const server: FeatureDraft = {
	name: 'Secteur Vernes ouest',
	description: 'Berges ouest',
	properties: { surface_ha: '12,4', responsable: 'Équipe Vernes' },
}

describe('attribute rows', () => {
	it('round-trips the properties in order', () => {
		expect(rowsToProperties(propertiesToRows(server.properties))).toEqual(server.properties)
	})

	it('ignores a row whose key is still blank, trims keys, last duplicate wins', () => {
		const rows = [
			{ rowId: 'a', key: '  zone ', value: '1' },
			{ rowId: 'b', key: '', value: 'x' },
			{ rowId: 'c', key: 'zone', value: '2' },
		]
		expect(rowsToProperties(rows)).toEqual({ zone: '2' })
	})
})

describe('changedFields', () => {
	it('is empty for an identical draft', () => {
		expect(changedFields({ ...server }, server)).toEqual([])
	})

	it('lists what differs, attributes compared by content', () => {
		const draft = { ...server, name: 'Autre', properties: { ...server.properties, extra: '1' } }
		expect(changedFields(draft, server)).toEqual(['name', 'properties'])
	})
})

describe('conflictingFields', () => {
	it('flags a sent field that someone else changed since the base', () => {
		const theirs = { ...server, description: 'Version de quelqu’un d’autre' }
		expect(conflictingFields(['description', 'name'], server, theirs)).toEqual(['description'])
	})

	it('flags nothing when the server still matches the base', () => {
		expect(conflictingFields(['name', 'description', 'properties'], server, { ...server })).toEqual(
			[],
		)
	})

	it('ignores a change to a field the user is not sending', () => {
		const theirs = { ...server, name: 'Renommé ailleurs' }
		expect(conflictingFields(['description'], server, theirs)).toEqual([])
	})
})
