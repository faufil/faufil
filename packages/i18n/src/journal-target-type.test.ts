import { logEntryTargetTypeSchema } from '@faufil/domain'
import { describe, expect, it } from 'vitest'

import en from './locales/en.json'
import fr from './locales/fr.json'

// The Journal's target filter and its export read
// `workspace.journal.targetType.<value>` for every schema value; a missing
// key showed the raw key on screen.
describe('workspace.journal.targetType', () => {
	for (const [locale, messages] of [
		['fr', fr],
		['en', en],
	] as const) {
		const labels: Record<string, string> = messages.workspace.journal.targetType

		it.each(logEntryTargetTypeSchema.options)(`has a ${locale} label for %s`, (targetType) => {
			expect(labels[targetType]).toEqual(expect.any(String))
			expect(labels[targetType]).not.toBe('')
		})
	}
})
