import { createI18nInstance } from '@faufil/i18n'
import { render, screen } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { beforeAll, describe, expect, it, vi } from 'vitest'

import type { PoiZonesRefusal } from '@/lib/poi-zones-refusal'

import { PoiZonesOption } from './poi-zones-option'

const fr = createI18nInstance('fr')
const en = createI18nInstance('en')

beforeAll(async () => {
	for (const i18n of [fr, en]) {
		if (!i18n.isInitialized) {
			await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
		}
	}
})

function renderOption(i18n: typeof fr, refusal: PoiZonesRefusal | null, count = 48) {
	render(
		<I18nextProvider i18n={i18n}>
			<PoiZonesOption refusal={refusal} count={count} selected={false} onSelect={vi.fn()} />
		</I18nextProvider>,
	)
	return screen.getByRole('radio')
}

describe('PoiZonesOption', () => {
	it('can be picked when the lot takes the source', () => {
		expect(renderOption(fr, null)).toHaveProperty('disabled', false)
		expect(screen.getByText(/forment un lot d'import/)).toBeTruthy()
	})

	it('says in French why it is greyed out', () => {
		expect(renderOption(fr, 'too-many', 4030)).toHaveProperty('disabled', true)
		expect(screen.getByText(/^2 000 objets au plus, cette source en a 4\s030\.$/)).toBeTruthy()
	})

	it.each([
		[fr, 'lines-only', 'Cette source ne contient que des lignes.'],
		[fr, 'pmtiles', "Un fichier PMTiles ne s'ajoute qu'en calque."],
		[en, 'too-many', '2,000 objects at most, this source has 4,030.'],
		[en, 'lines-only', 'This source only has lines.'],
		[en, 'pmtiles', 'A PMTiles file can only be added as a layer.'],
	] as const)('gives its reason (%#)', (i18n, refusal, text) => {
		expect(renderOption(i18n, refusal, 4030)).toHaveProperty('disabled', true)
		expect(screen.getByText(text)).toBeTruthy()
	})
})
