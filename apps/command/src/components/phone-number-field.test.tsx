import { createI18nInstance } from '@faufil/i18n'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nextProvider } from 'react-i18next'
import { beforeAll, describe, expect, it, vi } from 'vitest'

import { PhoneNumberField } from './phone-number-field'

const i18n = createI18nInstance('fr')

beforeAll(async () => {
	if (!i18n.isInitialized) {
		await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
	}
})

function renderField(onSave: (value: string | null) => Promise<unknown>, value: string | null) {
	return render(
		<I18nextProvider i18n={i18n}>
			<PhoneNumberField label="Numéro" value={value} disabled={false} onSave={onSave} />
		</I18nextProvider>,
	)
}

// A number typed as at home saves in E.164; a wrong one stays with its reason.
describe('PhoneNumberField', () => {
	it('shows a saved number in its two fields', () => {
		renderField(vi.fn(), '+33639981234')
		expect((screen.getByLabelText('Indicatif de pays') as HTMLSelectElement).value).toBe('FR')
		expect((screen.getByLabelText('Numéro') as HTMLInputElement).value).toBe('6 39 98 12 34')
	})

	it('saves the E.164 number on leaving the field, then says so', async () => {
		const onSave = vi.fn(() => Promise.resolve())
		renderField(onSave, null)
		await userEvent.type(screen.getByLabelText('Numéro'), '06 12 34 56 78')
		await userEvent.tab()
		expect(onSave).toHaveBeenCalledTimes(1)
		expect(onSave).toHaveBeenCalledWith('+33612345678')
		expect(await screen.findByText('Enregistré')).toBeTruthy()
	})

	it('saves again in the new country when it changes', async () => {
		const onSave = vi.fn(() => Promise.resolve())
		renderField(onSave, '+33791234567')
		await userEvent.selectOptions(screen.getByLabelText('Indicatif de pays'), 'CH')
		expect(onSave).toHaveBeenCalledTimes(1)
		expect(onSave).toHaveBeenCalledWith('+41791234567')
	})

	it('keeps a number it cannot read, with the reason, and sends nothing', async () => {
		const onSave = vi.fn(() => Promise.resolve())
		renderField(onSave, null)
		await userEvent.type(screen.getByLabelText('Numéro'), '06 12 34{Enter}')
		expect(onSave).not.toHaveBeenCalled()
		expect(screen.getByText('Numéro trop court')).toBeTruthy()
		expect((screen.getByLabelText('Numéro') as HTMLInputElement).value).toBe('06 12 34')
	})

	it('removes the number when the field is emptied', async () => {
		const onSave = vi.fn(() => Promise.resolve())
		renderField(onSave, '+33612345678')
		await userEvent.clear(screen.getByLabelText('Numéro'))
		await userEvent.tab()
		expect(onSave).toHaveBeenCalledTimes(1)
		expect(onSave).toHaveBeenCalledWith(null)
	})
})
