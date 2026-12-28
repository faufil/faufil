import type { ActivityId, ActivityLocale } from '@faufil/domain'
import { createI18nInstance } from '@faufil/i18n'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { I18nextProvider } from 'react-i18next'
import { beforeAll, describe, expect, it } from 'vitest'

import { ActivityPicker } from './activity-picker'
import { activityLocaleOf } from './use-creation-steps'

const i18n = { fr: createI18nInstance('fr'), en: createI18nInstance('en') }

beforeAll(async () => {
	for (const instance of Object.values(i18n)) {
		if (!instance.isInitialized) {
			await new Promise<void>((resolve) => instance.on('initialized', () => resolve()))
		}
	}
})

function Picker({ locale }: { locale: ActivityLocale }) {
	const [value, setValue] = useState<ActivityId>('general')
	return <ActivityPicker value={value} onChange={setValue} locale={locale} />
}

function renderPicker(locale: ActivityLocale = 'fr') {
	return render(
		<I18nextProvider i18n={i18n[locale]}>
			<Picker locale={locale} />
		</I18nextProvider>,
	)
}

// The desktop preview: the phone one, inside the chosen option, is hidden by CSS only.
const preview = (name: string) =>
	screen.getAllByRole('region', { name: `Types de départ : ${name}` })[0]

describe('ActivityPicker', () => {
	it('opens on « Général », its four POI types beside it', () => {
		renderPicker()
		const general = screen.getByRole('radio', { name: 'Général' })
		expect((general as HTMLInputElement).checked).toBe(true)
		expect(general.getAttribute('aria-describedby')).toBeTruthy()
		const list = within(preview('Général')).getByRole('heading', { name: 'Types de POI 4' })
		expect(list).toBeTruthy()
		expect(screen.getByRole('radiogroup', { name: 'Activité' })).toBeTruthy()
	})

	it('changes Activity with the arrows and announces the new preview', async () => {
		const user = userEvent.setup()
		renderPicker()
		await user.click(screen.getByRole('radio', { name: 'Général' }))
		await user.keyboard('{ArrowDown}')

		const mountain = screen.getByRole('radio', { name: 'Secours en montagne' })
		expect((mountain as HTMLInputElement).checked).toBe(true)
		expect(document.activeElement).toBe(mountain)
		const region = preview('Secours en montagne')
		expect(within(region).getByRole('heading', { name: 'Types de POI 8' })).toBeTruthy()
		expect(within(region).getByRole('heading', { name: 'Types de zones 4' })).toBeTruthy()
		expect(within(region).getByRole('heading', { name: 'Types de moyens 5' })).toBeTruthy()
		// « Pente à éviter » is avoided by routes, « Avalanche » is not; « Danger » carries the « ! ».
		expect(within(region).getAllByText('Contournée')).toHaveLength(1)
		expect(within(region).getAllByRole('img', { name: 'Dangereux' })).toHaveLength(1)
		expect(document.querySelector('[aria-live="polite"]')?.textContent).toBe(
			'Types de départ : Secours en montagne',
		)
	})

	it('shows the groups and the Type names in English', () => {
		renderPicker('en')
		expect(screen.getByText('Rescue')).toBeTruthy()
		expect(screen.getByRole('radio', { name: 'General' })).toBeTruthy()
		expect(screen.getAllByRole('region', { name: 'Starting types: General' })).toHaveLength(2)
	})

	it.each([
		['en-GB', 'en'],
		['en', 'en'],
		['fr', 'fr'],
		[undefined, 'fr'],
	])('writes the Type names of a %s interface in %s', (language, locale) => {
		expect(activityLocaleOf(language)).toBe(locale)
	})
})
