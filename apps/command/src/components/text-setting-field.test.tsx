import { updateOperationInputSchema } from '@faufil/domain'
import { createI18nInstance } from '@faufil/i18n'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nextProvider } from 'react-i18next'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { z } from 'zod'

import { installZodErrorMap } from '@/lib/zod-error-map'
import { TextSettingField } from './text-setting-field'

const i18n = createI18nInstance('fr')

beforeAll(async () => {
	if (!i18n.isInitialized) {
		await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
	}
	installZodErrorMap((key, options) => i18n.t(key, options))
})
afterAll(() => z.setErrorMap(z.defaultErrorMap))

function renderField(onSave: (value: string) => Promise<unknown>, value = 'Alpha') {
	return render(
		<I18nextProvider i18n={i18n}>
			<TextSettingField
				label="Nom"
				value={value}
				schema={updateOperationInputSchema.innerType().shape.name.unwrap()}
				disabled={false}
				onSave={onSave}
			/>
		</I18nextProvider>,
	)
}

// The name saves on its own, trimmed; a blank one is refused where it was typed.
describe('TextSettingField', () => {
	it('saves the trimmed name on leaving the field, then says so', async () => {
		const onSave = vi.fn(() => Promise.resolve())
		renderField(onSave)
		const input = screen.getByLabelText('Nom')
		await userEvent.clear(input)
		await userEvent.type(input, '  Bravo  ')
		await userEvent.tab()
		expect(onSave).toHaveBeenCalledTimes(1)
		expect(onSave).toHaveBeenCalledWith('Bravo')
		expect(await screen.findByText('Enregistré')).toBeTruthy()
	})

	it('saves with Enter, once, even when the field is then left', async () => {
		const onSave = vi.fn(() => Promise.resolve())
		renderField(onSave)
		const input = screen.getByLabelText('Nom')
		await userEvent.clear(input)
		await userEvent.type(input, 'Bravo{Enter}')
		await userEvent.tab()
		expect(onSave).toHaveBeenCalledTimes(1)
		expect(onSave).toHaveBeenCalledWith('Bravo')
	})

	it('keeps « Enregistré » when the saved value comes back and the field is left', async () => {
		const onSave = vi.fn(() => Promise.resolve())
		const { rerender } = renderField(onSave)
		const input = screen.getByLabelText('Nom')
		await userEvent.clear(input)
		await userEvent.type(input, 'Bravo{Enter}')
		expect(await screen.findByText('Enregistré')).toBeTruthy()
		rerender(
			<I18nextProvider i18n={i18n}>
				<TextSettingField
					label="Nom"
					value="Bravo"
					schema={updateOperationInputSchema.innerType().shape.name.unwrap()}
					disabled={false}
					onSave={onSave}
				/>
			</I18nextProvider>,
		)
		await userEvent.tab()
		expect(screen.getByText('Enregistré')).toBeTruthy()
		expect(onSave).toHaveBeenCalledTimes(1)
	})

	it.each(['', '   '])(
		'keeps %j in the field with the reason, and sends nothing',
		async (typed) => {
			const onSave = vi.fn(() => Promise.resolve())
			renderField(onSave)
			const input = screen.getByLabelText('Nom') as HTMLInputElement
			await userEvent.clear(input)
			if (typed) await userEvent.type(input, typed)
			await userEvent.tab()
			expect(onSave).not.toHaveBeenCalled()
			expect(input.value).toBe(typed)
			const reason = screen.getByText('Obligatoire.')
			expect(input.getAttribute('aria-invalid')).toBe('true')
			expect(input.getAttribute('aria-describedby')).toBe(reason.id)
		},
	)

	it('sends nothing when the name is unchanged', async () => {
		const onSave = vi.fn(() => Promise.resolve())
		renderField(onSave)
		const input = screen.getByLabelText('Nom') as HTMLInputElement
		await userEvent.type(input, ' ')
		await userEvent.tab()
		expect(onSave).not.toHaveBeenCalled()
		expect(input.value).toBe('Alpha')
	})

	it('keeps the value and says why when the server refuses it', async () => {
		const onSave = vi.fn(() => Promise.reject(new Error('Failed query')))
		renderField(onSave)
		const input = screen.getByLabelText('Nom') as HTMLInputElement
		await userEvent.clear(input)
		await userEvent.type(input, 'Bravo{Enter}')
		expect(
			await screen.findByText('Non enregistré. Vérifiez la connexion, puis réessayez.'),
		).toBeTruthy()
		expect(input.value).toBe('Bravo')
	})
})
