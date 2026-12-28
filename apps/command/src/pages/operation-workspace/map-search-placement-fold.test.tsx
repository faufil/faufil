import { createI18nInstance } from '@faufil/i18n'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { I18nextProvider } from 'react-i18next'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import { MapSearchPlacement } from './map-search-placement'

// The map search button opens its field with the cursor in it. The field folds back on a
// chosen result, a click elsewhere, or a second Escape (the first one clears the text).

const i18n = createI18nInstance('fr')
const OPEN = 'Rechercher sur la carte'

beforeAll(async () => {
	if (!i18n.isInitialized) {
		await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
	}
})

afterEach(() => vi.restoreAllMocks())

// Stands in for MapSearchBar: its own Escape clears a typed query, and its « choose » button
// reports a chosen result.
function FakeSearchBar({ onChoose }: { onChoose: () => void }) {
	const [value, setValue] = useState('')
	return (
		<>
			<input
				aria-label="search input"
				value={value}
				onChange={(event) => setValue(event.target.value)}
				onKeyDown={(event) => {
					if (event.key === 'Escape') setValue('')
				}}
			/>
			<button type="button" onClick={onChoose}>
				choose
			</button>
		</>
	)
}

function renderOnMap() {
	vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
		width: 900,
		height: 600,
	} as DOMRect)
	return render(
		<I18nextProvider i18n={i18n}>
			<div>
				<MapSearchPlacement>{(fold) => <FakeSearchBar onChoose={fold} />}</MapSearchPlacement>
				<button type="button">elsewhere</button>
			</div>
		</I18nextProvider>,
	)
}

describe('MapSearchPlacement opening and folding', () => {
	it('opens from the keyboard with the cursor in the field, and Escape folds it back', async () => {
		const user = userEvent.setup()
		renderOnMap()

		await user.tab()
		expect(document.activeElement).toBe(screen.getByRole('button', { name: OPEN }))
		await user.keyboard('{Enter}')
		expect(document.activeElement).toBe(screen.getByLabelText('search input'))

		await user.keyboard('{Escape}')
		expect(screen.queryByLabelText('search input')).toBeNull()
		await vi.waitFor(() =>
			expect(document.activeElement).toBe(screen.getByRole('button', { name: OPEN })),
		)
	})

	it('clears the text on the first Escape and folds on the second', async () => {
		const user = userEvent.setup()
		renderOnMap()
		await user.click(screen.getByRole('button', { name: OPEN }))
		expect(document.activeElement).toBe(screen.getByLabelText('search input'))
		await user.keyboard('ab{Escape}')
		expect(screen.getByLabelText('search input')).toBeTruthy()
		await user.keyboard('{Escape}')
		expect(screen.queryByLabelText('search input')).toBeNull()
	})

	it('folds when a result is chosen', async () => {
		const user = userEvent.setup()
		renderOnMap()
		await user.click(screen.getByRole('button', { name: OPEN }))
		await user.click(screen.getByRole('button', { name: 'choose' }))
		expect(screen.queryByLabelText('search input')).toBeNull()
		expect(screen.getByRole('button', { name: OPEN })).toBeTruthy()
	})

	it('folds on a click elsewhere', async () => {
		const user = userEvent.setup()
		renderOnMap()
		await user.click(screen.getByRole('button', { name: OPEN }))
		await user.click(screen.getByRole('button', { name: 'elsewhere' }))
		expect(screen.queryByLabelText('search input')).toBeNull()
	})
})
