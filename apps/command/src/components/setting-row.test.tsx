import { createI18nInstance } from '@faufil/i18n'
import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nextProvider } from 'react-i18next'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { z } from 'zod'

import {
	NumberSettingRow,
	SAVED_VISIBLE_MS,
	SwitchSettingRow,
	parseSettingNumber,
} from './setting-row'

const i18n = createI18nInstance('fr')

beforeAll(async () => {
	if (!i18n.isInitialized) {
		await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
	}
})

const checkInSchema = z.number().int().min(1).max(1440)

function renderNumber(onSave: (value: number) => Promise<unknown>, value = 60) {
	return render(
		<I18nextProvider i18n={i18n}>
			<NumberSettingRow
				label="Check-in toutes les"
				value={value}
				schema={checkInSchema}
				unit="min"
				disabled={false}
				onSave={onSave}
			/>
		</I18nextProvider>,
	)
}

function renderSwitch(onSave: (checked: boolean) => Promise<unknown>, checked = false) {
	return render(
		<I18nextProvider i18n={i18n}>
			<SwitchSettingRow label="Bouton SOS" checked={checked} disabled={false} onSave={onSave} />
		</I18nextProvider>,
	)
}

// A 500 as the tRPC client rejects it.
const serverError = () => Promise.reject(new Error('Failed query: update operations'))

describe('parseSettingNumber', () => {
	it.each([
		['60', 60],
		[' 45 ', 45],
		['0', null],
		['5000', null],
		['12,5', null],
		['12.5', null],
		['', null],
		['-5', null],
	])('reads %j as %j', (draft, expected) => {
		expect(parseSettingNumber(draft, checkInSchema)).toBe(expected)
	})
})

describe('NumberSettingRow', () => {
	it.each(['0', '5000', '12,5', ''])(
		'keeps %j in the field with the reason, and sends nothing',
		async (typed) => {
			const onSave = vi.fn(() => Promise.resolve())
			renderNumber(onSave)
			const input = screen.getByLabelText('Check-in toutes les')
			await userEvent.clear(input)
			if (typed) await userEvent.type(input, typed)
			await userEvent.tab()
			expect(onSave).not.toHaveBeenCalled()
			expect((input as HTMLInputElement).value).toBe(typed)
			expect(input.getAttribute('aria-invalid')).toBe('true')
			const reason = screen.getByText(/Entre 1 et 1\s440 min\./)
			expect(input.getAttribute('aria-describedby')).toBe(reason.id)
		},
	)

	it('sends nothing when the field is left unchanged', async () => {
		const onSave = vi.fn(() => Promise.resolve())
		renderNumber(onSave)
		await userEvent.click(screen.getByLabelText('Check-in toutes les'))
		await userEvent.tab()
		expect(onSave).not.toHaveBeenCalled()
		expect(screen.queryByText('Enregistré')).toBeNull()
	})

	it('sends once on Enter then leaving the field, before the saved value comes back', async () => {
		const onSave = vi.fn(() => Promise.resolve())
		renderNumber(onSave)
		const input = screen.getByLabelText('Check-in toutes les')
		await userEvent.clear(input)
		await userEvent.type(input, '45{Enter}')
		await userEvent.tab()
		expect(onSave).toHaveBeenCalledTimes(1)
	})

	it('shows « Enregistré » once the server answers, then hides it', async () => {
		vi.useFakeTimers({ shouldAdvanceTime: true })
		try {
			const onSave = vi.fn(() => Promise.resolve())
			renderNumber(onSave)
			const input = screen.getByLabelText('Check-in toutes les')
			await userEvent.clear(input)
			await userEvent.type(input, '45{Enter}')
			expect(onSave).toHaveBeenCalledWith(45)
			expect(await screen.findByText('Enregistré')).toBeTruthy()
			expect(screen.getByRole('status').textContent).toBe('Enregistré')
			expect(document.activeElement).toBe(input)
			act(() => vi.advanceTimersByTime(SAVED_VISIBLE_MS))
			expect(screen.queryByText('Enregistré')).toBeNull()
		} finally {
			vi.useRealTimers()
		}
	})

	it('writes a server error under the setting and keeps the value typed', async () => {
		renderNumber(serverError)
		const input = screen.getByLabelText('Check-in toutes les')
		await userEvent.clear(input)
		await userEvent.type(input, '45')
		await userEvent.tab()
		expect(
			await screen.findByText('Non enregistré. Vérifiez la connexion, puis réessayez.'),
		).toBeTruthy()
		expect((input as HTMLInputElement).value).toBe('45')
		expect(screen.queryByText(/Failed query/)).toBeNull()
	})
})

describe('SwitchSettingRow', () => {
	it('puts the switch back on its real value when the server refuses', async () => {
		renderSwitch(serverError, false)
		const toggle = screen.getByRole('switch', { name: 'Bouton SOS' })
		await userEvent.click(toggle)
		expect(
			await screen.findByText('Non enregistré. Vérifiez la connexion, puis réessayez.'),
		).toBeTruthy()
		expect(toggle.getAttribute('aria-checked')).toBe('false')
	})

	it('toggles twice from the keyboard while the first save is still pending', async () => {
		const pending: ((value?: unknown) => void)[] = []
		const onSave = vi.fn(() => new Promise((resolve) => pending.push(resolve)))
		renderSwitch(onSave, false)
		const toggle = screen.getByRole('switch', { name: 'Bouton SOS' })
		toggle.focus()
		await userEvent.keyboard(' ')
		expect(toggle.getAttribute('aria-checked')).toBe('true')
		expect(document.activeElement).toBe(toggle)
		expect(toggle.hasAttribute('disabled')).toBe(false)
		await userEvent.keyboard(' ')
		expect(onSave.mock.calls).toEqual([[true], [false]])
		expect(toggle.getAttribute('aria-checked')).toBe('false')
		expect(document.activeElement).toBe(toggle)
		await act(async () => {
			for (const resolve of pending) resolve()
		})
		expect(screen.getByText('Enregistré')).toBeTruthy()
	})
})
