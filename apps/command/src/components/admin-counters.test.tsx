import { createI18nInstance } from '@faufil/i18n'
import { render as baseRender, screen } from '@testing-library/react'
import type { ReactElement } from 'react'
import { I18nextProvider } from 'react-i18next'
import { describe, expect, it } from 'vitest'

import { FreshAssetsBar } from './fresh-assets-bar'
import { ParticipantStack } from './participant-stack'

const i18n = createI18nInstance('fr')
const render = (ui: ReactElement) => baseRender(<I18nextProvider i18n={i18n}>{ui}</I18nextProvider>)

describe('FreshAssetsBar', () => {
	it('reads the whole ratio once, green from half of the Moyens fresh', () => {
		const { container } = render(<FreshAssetsBar fresh={2} total={4} />)
		expect(screen.getByRole('meter', { name: 'Moyens à jour : 2 sur 4' })).toBeTruthy()
		expect(screen.getByText('2 sur 4')).toBeTruthy()
		expect(container.querySelector('.bg-primary')).not.toBeNull()
	})

	it('turns amber below half', () => {
		const { container } = render(<FreshAssetsBar fresh={4} total={9} />)
		expect(container.querySelector('.bg-warning')).not.toBeNull()
		expect(container.querySelector('.bg-primary')).toBeNull()
	})

	it('says « aucun » without any Moyen, and draws no bar', () => {
		render(<FreshAssetsBar fresh={0} total={0} />)
		expect(screen.getByText('aucun')).toBeTruthy()
		expect(screen.queryByRole('meter')).toBeNull()
	})
})

describe('ParticipantStack', () => {
	it('says the total once, the faces being decorative', () => {
		const people = [
			{ id: 'a', name: 'Lina Martin', image: null },
			{ id: 'b', name: 'Marc Petit', image: null },
		]
		render(<ParticipantStack people={people} total={18} />)
		expect(screen.getByRole('img', { name: '18 participants' })).toBeTruthy()
		expect(screen.getByText('18')).toBeTruthy()
		expect(screen.getAllByTestId('person-avatar')).toHaveLength(2)
	})

	it('shows the number alone without anyone to show', () => {
		render(<ParticipantStack people={[]} total={1} />)
		expect(screen.getByRole('img', { name: '1 participant' })).toBeTruthy()
		expect(screen.queryByTestId('person-avatar')).toBeNull()
	})
})
