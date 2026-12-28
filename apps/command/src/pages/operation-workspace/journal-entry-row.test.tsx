import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { JournalEntryRow, type LogEntryRow } from './journal-entry-row'

const t = (key: string) => key

function row(occurredAt: string | null): LogEntryRow {
	return {
		id: 'e1',
		kind: 'system',
		level: null,
		visibility: 'ORGANIZATION',
		content: 'Twingo: RAS secteur nord',
		authorName: 'Robert',
		targetLabel: null,
		createdAt: '2026-12-23T17:31:00.000Z',
		occurredAt,
	} as unknown as LogEntryRow
}

const timeOf = (iso: string) =>
	new Intl.DateTimeFormat('fr-FR', {
		hour: '2-digit',
		minute: '2-digit',
		second: '2-digit',
	}).format(new Date(iso))

describe('JournalEntryRow', () => {
	it('shows a late Message at its writing, with both times in the tooltip on keyboard focus', async () => {
		render(
			<JournalEntryRow
				entry={row('2026-12-23T14:02:00.000Z')}
				locale="fr-FR"
				isLive={false}
				t={t}
			/>,
		)
		const button = screen.getByRole('button')
		expect(button.textContent).toContain(timeOf('2026-12-23T14:02:00.000Z'))
		fireEvent.focus(button)
		const tooltip = await screen.findByRole('tooltip')
		expect(tooltip.textContent).toContain('workspace.messages.writtenAt')
		expect(tooltip.textContent).toContain('workspace.messages.receivedAt')
	})

	it('shows one time when nothing came late', async () => {
		render(<JournalEntryRow entry={row(null)} locale="fr-FR" isLive={false} t={t} />)
		const button = screen.getByRole('button')
		expect(button.textContent).toContain(timeOf('2026-12-23T17:31:00.000Z'))
		fireEvent.focus(button)
		const tooltip = await screen.findByRole('tooltip')
		expect(tooltip.textContent).not.toContain('receivedAt')
	})
})
