import { describe, expect, it } from 'vitest'

import { EMPTY_DRAFT } from './message-draft-files'
import { readDraft, writeDraft } from './message-drafts'
import type { ThreadTarget } from './messages-panel-helpers'

const ALL: ThreadTarget = {
	targetType: 'operation',
	targetOrganizationId: null,
	targetTeamId: null,
	targetAssetId: null,
}
const TWINGO: ThreadTarget = { ...ALL, targetType: 'asset', targetAssetId: 'asset-1' }
const draft = (text: string, urgent = false) => ({ ...EMPTY_DRAFT, text, urgent })

describe('message drafts', () => {
	it('keeps one draft per fil, leaving the others intact', () => {
		let drafts = writeDraft({}, TWINGO, draft('Repli', true))
		drafts = writeDraft(drafts, ALL, draft('Bonjour'))
		expect(readDraft(drafts, TWINGO)).toEqual(draft('Repli', true))
		expect(readDraft(drafts, ALL)).toEqual(draft('Bonjour'))
	})

	it('reads an empty draft for a fil that has none', () => {
		expect(readDraft({}, ALL)).toEqual(EMPTY_DRAFT)
	})

	it('clearing one fil does not touch the other', () => {
		let drafts = writeDraft({}, TWINGO, draft('Repli', true))
		drafts = writeDraft(drafts, ALL, draft('Bonjour'))
		drafts = writeDraft(drafts, TWINGO, EMPTY_DRAFT)
		expect(Object.keys(drafts)).toHaveLength(1)
		expect(readDraft(drafts, ALL).text).toBe('Bonjour')
	})
})
