import { createI18nInstance } from '@faufil/i18n'
import { fireEvent, render, screen } from '@testing-library/react'
import { Repeat } from 'lucide-react'
import { I18nextProvider } from 'react-i18next'
import { beforeAll, describe, expect, it, vi } from 'vitest'

import { PermissionRow } from './parametres-permission-row'

const i18n = createI18nInstance('fr')
beforeAll(async () => {
	if (!i18n.isInitialized) {
		await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
	}
})

function renderRow(onSave: (checked: boolean) => Promise<unknown>) {
	render(
		<I18nextProvider i18n={i18n}>
			<PermissionRow
				i18nKey="workspace.parametres.permissions.assetChange"
				icon={Repeat}
				checked={false}
				onSave={onSave}
			/>
		</I18nextProvider>,
	)
}

describe('PermissionRow', () => {
	it('puts the detail behind a « ? » button', () => {
		renderRow(() => Promise.resolve())
		const help = screen.getByRole('button', { name: 'Changer de moyen' })
		expect(help.textContent).toBe('')
		expect(help.querySelector('svg')).not.toBeNull()
	})

	it('shows « Enregistré » once the server took the change', async () => {
		const onSave = vi.fn(() => Promise.resolve())
		renderRow(onSave)
		fireEvent.click(screen.getByRole('switch', { name: 'Changer de moyen' }))
		expect(onSave).toHaveBeenCalledWith(true)
		expect(await screen.findByText('Enregistré')).toBeDefined()
	})

	it('puts the switch back and says why when the server refuses', async () => {
		renderRow(() => Promise.reject(new Error('offline')))
		const toggle = screen.getByRole('switch', { name: 'Changer de moyen' })
		fireEvent.click(toggle)
		expect(
			await screen.findByText('Non enregistré. Vérifiez la connexion, puis réessayez.'),
		).toBeDefined()
		expect(toggle.getAttribute('aria-checked')).toBe('false')
	})
})
