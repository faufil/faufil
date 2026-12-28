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
const QUOTE = { id: 'm1', author: 'Log · Robert', text: 'On fait demi-tour ?' }

describe('quoted message in the draft', () => {
	it('keeps the quote per fil, even with no text yet', () => {
		let drafts = writeDraft({}, TWINGO, { ...EMPTY_DRAFT, replyTo: QUOTE })
		drafts = writeDraft(drafts, ALL, { ...EMPTY_DRAFT, text: 'Bonjour' })
		expect(readDraft(drafts, TWINGO).replyTo).toEqual(QUOTE)
		expect(readDraft(drafts, ALL).replyTo).toBeNull()
	})

	it('dropping the quote keeps the text', () => {
		let drafts = writeDraft({}, TWINGO, { ...EMPTY_DRAFT, text: 'Oui', replyTo: QUOTE })
		drafts = writeDraft(drafts, TWINGO, { ...readDraft(drafts, TWINGO), replyTo: null })
		expect(readDraft(drafts, TWINGO)).toEqual({ ...EMPTY_DRAFT, text: 'Oui' })
	})
})
