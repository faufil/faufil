import { createI18nInstance } from '@faufil/i18n'
import { render, screen } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { beforeAll, describe, expect, it } from 'vitest'

import { AuditActionCell } from './audit-action-cell'

// The Action column of the Registre d'instance reads in plain words.
const i18n = createI18nInstance('fr')

beforeAll(async () => {
	if (!i18n.isInitialized) {
		await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
	}
})

function renderCell(action: string) {
	return render(
		<I18nextProvider i18n={i18n}>
			<AuditActionCell action={action} />
		</I18nextProvider>,
	)
}

describe('AuditActionCell', () => {
	it('shows the action in plain words, not its code', () => {
		renderCell('operationJournal.viewed')
		expect(screen.getByText("Journal d'une Opération consulté")).toBeTruthy()
		expect(screen.queryByText('operationJournal.viewed')).toBeNull()
	})

	it('reads a three-part code', () => {
		renderCell('tracker.rawFrames.viewed')
		expect(screen.getByText("Trames brutes d'une balise consultées")).toBeTruthy()
	})

	it('shows the code as is when no label exists yet', () => {
		renderCell('somethingNew.happened')
		expect(screen.getByText('somethingNew.happened')).toBeTruthy()
	})

	it('shows the code when it only names a group of actions', () => {
		renderCell('agent.call')
		expect(screen.getByText('agent.call')).toBeTruthy()
	})
})
