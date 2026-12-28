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

describe('JournalEntryRow, author photo', () => {
	const message = {
		...row(null),
		kind: 'system',
		code: 'MESSAGE_SENT',
		content: 'Marion Peyre: Bien reçu.',
		authorName: 'Marion Peyre',
		authorImage: 'https://api.example/uploads/marion.jpg',
		visibility: 'OPERATION',
		targetLabel: 'Binôme Laval',
	} as unknown as LogEntryRow

	it('opens a Message entry with the author’s photo and bold name, no gear', () => {
		render(<JournalEntryRow entry={message} locale="fr-FR" isLive={false} t={t} />)
		const button = screen.getByRole('button')
		expect(screen.getByTestId('person-avatar')).toBeTruthy()
		expect(screen.queryByLabelText('workspace.journal.kind.system')).toBeNull()
		expect(button.querySelector('.font-semibold')?.textContent).toBe('Marion Peyre')
		expect(button.textContent).toContain('workspace.journal.authorSeparatorBien reçu.')
	})

	it('keeps the gear on another automatic entry', () => {
		render(<JournalEntryRow entry={row(null)} locale="fr-FR" isLive={false} t={t} />)
		expect(screen.getByLabelText('workspace.journal.kind.system')).toBeTruthy()
		expect(screen.queryByTestId('person-avatar')).toBeNull()
	})

	it('keeps everything the tooltip showed: stored content, author, kind, visibility, target', async () => {
		render(<JournalEntryRow entry={message} locale="fr-FR" isLive={false} t={t} />)
		fireEvent.focus(screen.getByRole('button'))
		const tooltip = await screen.findByRole('tooltip')
		for (const text of [
			'Marion Peyre: Bien reçu.',
			'workspace.journal.kind.system',
			'workspace.journal.visibility.OPERATION',
			'Binôme Laval',
		]) {
			expect(tooltip.textContent).toContain(text)
		}
	})
})
