import { describe, expect, it } from 'vitest'

import { selfChangedToast } from './self-changed-toast'

const event = {
	type: 'assignment.selfChanged',
	operationId: 'op',
	userId: 'u',
	userName: 'Léa',
	toAssetName: 'VL-3',
} as const

describe('selfChangedToast', () => {
	it('names both Assets for a switch', () => {
		expect(selfChangedToast({ ...event, fromAssetName: 'VL-1' })).toEqual({
			key: 'workspace.assignment.selfChangedToast',
			values: { userName: 'Léa', fromAssetName: 'VL-1', toAssetName: 'VL-3' },
		})
	})

	it('says the person joined when they had no Asset before', () => {
		expect(selfChangedToast({ ...event, fromAssetName: null })).toEqual({
			key: 'workspace.assignment.selfJoinedToast',
			values: { userName: 'Léa', toAssetName: 'VL-3' },
		})
	})
})
