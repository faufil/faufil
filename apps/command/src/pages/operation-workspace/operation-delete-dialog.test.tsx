import { createI18nInstance } from '@faufil/i18n'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

const mutate = vi.fn()
vi.mock('@tanstack/react-query', () => ({
	useMutation: () => ({ mutate, isPending: false, error: null }),
}))
vi.mock('@/lib/trpc', () => ({
	useTRPC: () => ({ operation: { delete: { mutationOptions: () => ({}) } } }),
}))

const { OperationDeleteDialog } = await import('./operation-delete-dialog')

const i18n = createI18nInstance('fr')
const OPERATION_ID = '11111111-1111-1111-1111-111111111111'
const TYPE_NAME = 'Recopier le nom de l’opération'

beforeAll(async () => {
	if (!i18n.isInitialized) {
		await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
	}
})
beforeEach(() => mutate.mockClear())

function openDeletion(assetCount: number | undefined) {
	render(
		<I18nextProvider i18n={i18n}>
			<OperationDeleteDialog
				open
				onOpenChange={vi.fn()}
				operation={{ id: OPERATION_ID, name: 'Opération Alpha' }}
				assetCount={assetCount}
				onDeleted={vi.fn()}
			/>
		</I18nextProvider>,
	)
	return screen.getByRole('dialog', { name: 'Supprimer « Opération Alpha » ?' })
}

// The deletion dialog says what goes, offers the export, and wants the name back.
describe('OperationDeleteDialog', () => {
	it('lists what goes, with the number of Moyens', () => {
		const dialog = openDeletion(10)
		for (const loss of [
			'10 moyens et leurs traces',
			'les POI, zones et calques',
			'les messages et leurs pièces jointes',
			'le Journal',
		]) {
			expect(within(dialog).getByText(loss)).toBeTruthy()
		}
	})

	it('names the Moyens without a number while they load', () => {
		expect(within(openDeletion(undefined)).getByText('les moyens et leurs traces')).toBeTruthy()
	})

	it('leaves the Moyens out when there are none', () => {
		expect(within(openDeletion(0)).queryByText(/moyen/)).toBeNull()
	})

	it('keeps the button inactive until the name is typed back, spaces aside', () => {
		const dialog = openDeletion(1)
		const confirm = within(dialog).getByRole('button', {
			name: 'Supprimer définitivement',
		}) as HTMLButtonElement
		const typed = within(dialog).getByLabelText(TYPE_NAME)
		expect(confirm.disabled).toBe(true)
		fireEvent.change(typed, { target: { value: 'Opération Alph' } })
		expect(confirm.disabled).toBe(true)
		fireEvent.change(typed, { target: { value: '  Opération Alpha ' } })
		expect(confirm.disabled).toBe(false)
		fireEvent.click(confirm)
		expect(mutate).toHaveBeenCalledWith({ id: OPERATION_ID })
	})

	it('opens the export, then comes back to the deletion with the name kept', () => {
		const dialog = openDeletion(1)
		fireEvent.change(within(dialog).getByLabelText(TYPE_NAME), {
			target: { value: 'Opération Alpha' },
		})
		fireEvent.click(within(dialog).getByRole('button', { name: 'Exporter avant de supprimer' }))
		expect(within(dialog).queryByLabelText(TYPE_NAME)).toBeNull()
		expect(within(dialog).getByText('Exporter les données')).toBeTruthy()
		fireEvent.click(within(dialog).getByRole('button', { name: 'Annuler' }))
		expect((within(dialog).getByLabelText(TYPE_NAME) as HTMLInputElement).value).toBe(
			'Opération Alpha',
		)
	})
})
