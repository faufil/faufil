import { createI18nInstance } from '@faufil/i18n'
import { fireEvent, render, screen } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { beforeAll, describe, expect, it, vi } from 'vitest'

import type { OperationStatusTransition } from '@/lib/operation-status-confirm'

import { OperationStatusChangeDialog } from './operation-status-change-dialog'

const i18n = createI18nInstance('fr')

beforeAll(async () => {
	if (!i18n.isInitialized) {
		await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
	}
})

function renderDialog(transition: OperationStatusTransition) {
	const onConfirm = vi.fn()
	render(
		<I18nextProvider i18n={i18n}>
			<OperationStatusChangeDialog
				open
				onOpenChange={() => {}}
				transition={transition}
				isPending={false}
				onConfirm={onConfirm}
			/>
		</I18nextProvider>,
	)
	return onConfirm
}

describe('OperationStatusChangeDialog', () => {
	it('asks to open a preparing Operation', () => {
		renderDialog({ from: 'PREPARING', to: 'ACTIVE' })
		expect(screen.getByText("Ouvrir l'Opération ?")).toBeTruthy()
		expect(screen.getByRole('button', { name: 'Ouvrir' })).toBeTruthy()
	})

	it('asks to reopen, not to open, a closed Operation', () => {
		const onConfirm = renderDialog({ from: 'CLOSED', to: 'ACTIVE' })
		expect(screen.getByText("Rouvrir l'Opération ?")).toBeTruthy()
		expect(screen.queryByText("Ouvrir l'Opération ?")).toBeNull()

		fireEvent.click(screen.getByRole('button', { name: 'Rouvrir' }))
		expect(onConfirm).toHaveBeenCalledTimes(1)
	})
})
