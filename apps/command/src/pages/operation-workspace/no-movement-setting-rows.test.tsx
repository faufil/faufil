import { createI18nInstance } from '@faufil/i18n'
import { render, screen } from '@testing-library/react'
import { beforeAll, describe, expect, it, vi } from 'vitest'

import type { OperationRow } from './dialogs'
import { NoMovementSettingRows } from './no-movement-setting-rows'

const { I18nextProvider } = await import('react-i18next')

const i18n = createI18nInstance('fr')

beforeAll(async () => {
	if (!i18n.isInitialized) {
		await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
	}
})

function renderRows(soloNoMovementEnabled: boolean, disabled = false) {
	render(
		<I18nextProvider i18n={i18n}>
			<NoMovementSettingRows
				operation={{ soloNoMovementEnabled, soloNoMovementMinutes: 15 } as OperationRow}
				disabled={disabled}
				save={vi.fn()}
			/>
		</I18nextProvider>,
	)
}

// The rows stay tested while NO_MOVEMENT_DETECTION_AVAILABLE keeps them out of the page.
describe('NoMovementSettingRows', () => {
	// The delay only exists once the detection is on.
	it.each([
		[false, false],
		[true, true],
	])('with detection %s shows the delay %s', (soloNoMovementEnabled, showsDelay) => {
		renderRows(soloNoMovementEnabled)
		expect(screen.getByRole('switch', { name: "Détecter l'immobilité" })).toBeTruthy()
		const delay = screen.queryByLabelText('Immobile depuis')
		expect(Boolean(delay)).toBe(showsDelay)
		if (delay) expect((delay as HTMLInputElement).value).toBe('15')
	})

	// The parent passes `disabled` for an Observateur.
	it('locks the detection and its delay when disabled', () => {
		renderRows(true, true)
		expect(screen.getByRole('switch', { name: "Détecter l'immobilité" })).toHaveProperty(
			'disabled',
			true,
		)
		expect(screen.getByLabelText('Immobile depuis')).toHaveProperty('disabled', true)
	})
})
