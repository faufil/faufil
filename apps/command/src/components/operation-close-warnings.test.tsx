import { createI18nInstance } from '@faufil/i18n'
import { fireEvent, render, screen } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { beforeAll, describe, expect, it, vi } from 'vitest'

import type { OperationStatusTransition } from '@/lib/operation-status-confirm'

import type { CloseWarnings } from './operation-close-warnings'
import { OperationStatusChangeDialog } from './operation-status-change-dialog'

const i18n = createI18nInstance('fr')

beforeAll(async () => {
	if (!i18n.isInitialized) {
		await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
	}
})

function renderDialog(transition: OperationStatusTransition, closeWarnings?: CloseWarnings) {
	const onConfirm = vi.fn()
	render(
		<I18nextProvider i18n={i18n}>
			<OperationStatusChangeDialog
				open
				onOpenChange={() => {}}
				transition={transition}
				isPending={false}
				onConfirm={onConfirm}
				closeWarnings={closeWarnings}
			/>
		</I18nextProvider>,
	)
	return onConfirm
}

// The closure window names what still runs, and the closure stays possible.
describe('OperationStatusChangeDialog, closing', () => {
	it('names the Sorties en solo and the open Alertes before closing', () => {
		const onConfirm = renderDialog(
			{ from: 'ACTIVE', to: 'CLOSED' },
			{
				soloOutings: [{ id: crypto.randomUUID(), assetName: 'VSAV 1' }],
				alerts: [
					{ id: crypto.randomUUID(), assetName: 'VSAV 1', cause: 'sos' },
					{ id: crypto.randomUUID(), assetName: 'Binôme 2', cause: 'check_in_missed' },
				],
			},
		)
		expect(screen.getByText('Sortie en solo terminée par la clôture : VSAV 1')).toBeTruthy()
		expect(
			screen.getByText('Alertes encore ouvertes : SOS (VSAV 1), Check-in manqué (Binôme 2)'),
		).toBeTruthy()
		fireEvent.click(screen.getByRole('button', { name: 'Clôturer' }))
		expect(onConfirm).toHaveBeenCalledTimes(1)
	})

	it('says nothing more when nothing runs', () => {
		renderDialog({ from: 'ACTIVE', to: 'CLOSED' }, { soloOutings: [], alerts: [] })
		expect(screen.queryByTestId('operation-close-warnings')).toBeNull()
	})
})
