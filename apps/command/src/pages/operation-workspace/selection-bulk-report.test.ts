import type { TFunction } from 'i18next'
import { describe, expect, it } from 'vitest'

import { bulkReportText } from './selection-bulk-report'

const names: Record<string, string> = { a1: 'Binôme A1', a2: 'Binôme A2', a3: 'Étienne', a4: 'VL' }
const t = ((key: string, values: Record<string, unknown>) =>
	`${key}|${values.count}|${values.names ?? ''}`) as unknown as TFunction

// The report of a grouped action.
describe('bulkReportText', () => {
	it('says how many changed, then who was skipped and why', () => {
		const text = bulkReportText(
			t,
			'fr',
			'recall',
			{
				changed: ['a1', 'a4'],
				skipped: [
					{ assetId: 'a2', reason: 'noDestination' },
					{ assetId: 'a3', reason: 'noDestination' },
				],
			},
			(id) => names[id] ?? id,
		)
		expect(text.title).toBe('workspace.equipes.groupActions.done.recall|2|')
		expect(text.description).toBe(
			'workspace.equipes.groupActions.skipped.noDestination|2|Binôme A2 et Étienne',
		)
	})

	it('has no description when every Moyen changed', () => {
		const text = bulkReportText(t, 'fr', 'status', { changed: ['a1'], skipped: [] }, String)
		expect(text.description).toBeUndefined()
	})

	it('gives one sentence per reason', () => {
		const text = bulkReportText(
			t,
			'en',
			'team',
			{
				changed: [],
				skipped: [
					{ assetId: 'a3', reason: 'forbidden' },
					{ assetId: 'a4', reason: 'error' },
				],
			},
			(id) => names[id] ?? id,
		)
		expect(text.description).toBe(
			'workspace.equipes.groupActions.skipped.forbidden|1|Étienne workspace.equipes.groupActions.skipped.error|1|VL',
		)
	})
	it('words a message report with its own sentences', () => {
		const text = bulkReportText(
			t,
			'fr',
			'message',
			{
				changed: ['a1'],
				skipped: [
					{ assetId: 'a2', reason: 'notWritable' },
					{ assetId: 'a3', reason: 'error' },
				],
			},
			(id) => names[id] ?? id,
		)
		expect(text.title).toBe('workspace.equipes.groupActions.done.message|1|')
		expect(text.description).toBe(
			'workspace.equipes.groupActions.skippedMessage.notWritable|1|Binôme A2 workspace.equipes.groupActions.skippedMessage.error|1|Étienne',
		)
	})
})
