import { createI18nInstance } from '@faufil/i18n'
import { render, screen } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { beforeAll, describe, expect, it, vi } from 'vitest'

import { EMPTY_JOURNAL_FILTER } from './journal-filter'
import { JournalPanelHeader } from './journal-panel-header'

vi.mock('./journal-export-menu', () => ({ JournalExportMenu: () => null }))

const i18n = createI18nInstance('fr')
beforeAll(async () => {
	if (!i18n.isInitialized) {
		await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
	}
})

function renderHeader(activeAxes: number) {
	const filter = {
		state: EMPTY_JOURNAL_FILTER,
		setState: vi.fn(),
		activeAxes,
		isActive: activeAxes > 0,
		effective: undefined,
		query: '',
		reset: vi.fn(),
	}
	return render(
		<I18nextProvider i18n={i18n}>
			<JournalPanelHeader operationId="op-1" canManage filter={filter} locale="fr" />
		</I18nextProvider>,
	)
}

describe('JournalPanelHeader', () => {
	it('labels the realtime indicator « En direct » in French', () => {
		renderHeader(0)
		expect(screen.getByText('En direct')).toBeTruthy()
		expect(screen.queryByText('Live')).toBeNull()
	})

	it('keeps « En direct » on one line when a filter is active', () => {
		renderHeader(2)
		const indicator = screen.getByText('En direct')
		expect(indicator.className).toContain('whitespace-nowrap')
		expect(indicator.className).toContain('shrink-0')
	})
})
