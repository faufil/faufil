import { describe, expect, it } from 'vitest'

import { addDraftFiles } from './message-attachments'
import { EMPTY_DRAFT, restoreIntoDraft } from './message-draft-files'
import { readDraft, writeDraft } from './message-drafts'
import type { ThreadTarget } from './messages-panel-helpers'

const TWINGO: ThreadTarget = {
	targetType: 'asset',
	targetOrganizationId: null,
	targetTeamId: null,
	targetAssetId: 'asset-1',
}

function file(name: string, type: string, size = 10) {
	return new File([new Uint8Array(size)], name, { type })
}

describe('files in the draft', () => {
	it('a draft with only files is kept', () => {
		const files = addDraftFiles(EMPTY_DRAFT, [file('a.png', 'image/png')])
		const drafts = writeDraft({}, TWINGO, { ...EMPTY_DRAFT, ...files })
		expect(readDraft(drafts, TWINGO).files).toHaveLength(1)
	})

	it('refuses each wrong file with its reason and keeps the others', () => {
		const big = file('Plan complet.pdf', 'application/pdf', 10 * 1024 * 1024 + 1)
		const result = addDraftFiles(EMPTY_DRAFT, [
			file('a.png', 'image/png'),
			file('parking.mov', 'video/quicktime'),
			big,
			file('plan.pdf', 'application/pdf'),
		])
		expect(result.files.map((f) => f.file.name)).toEqual(['a.png', 'plan.pdf'])
		expect(result.refused.map(({ name, reason }) => [name, reason])).toEqual([
			['parking.mov', 'type'],
			['Plan complet.pdf', 'size'],
		])
	})

	it('takes ten files at most', () => {
		const twelve = Array.from({ length: 12 }, (_, i) => file(`${i}.jpg`, 'image/jpeg'))
		const result = addDraftFiles(EMPTY_DRAFT, twelve)
		expect(result.files).toHaveLength(10)
		expect(result.refused.map((r) => r.reason)).toEqual(['count', 'count'])
	})

	it('« Annuler » puts text and files back ahead of what was typed since', () => {
		const sent = addDraftFiles(EMPTY_DRAFT, [file('a.png', 'image/png')]).files
		const later = addDraftFiles(EMPTY_DRAFT, [file('b.pdf', 'application/pdf')]).files
		const restored = restoreIntoDraft(
			{ ...EMPTY_DRAFT, text: 'Autre chose', files: later },
			{ text: 'Plan', urgent: true, replyTo: null, files: sent },
		)
		expect(restored.text).toBe('Plan\nAutre chose')
		expect(restored.urgent).toBe(true)
		expect(restored.files.map((f) => f.file.name)).toEqual(['a.png', 'b.pdf'])
	})
})
