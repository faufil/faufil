import type { i18n } from 'i18next'
import { describe, expect, it } from 'vitest'

import { createI18nInstance } from './index'

// createI18nInstance kicks off init() without awaiting it; resources are inline
// so it settles almost immediately, but wait for `initialized` to be safe.
async function ready(instance: i18n): Promise<void> {
	if (instance.isInitialized) return
	await new Promise<void>((resolve) => {
		instance.on('initialized', () => resolve())
	})
}

// i18next's default `escapeValue: true` HTML-escaped interpolated values,
// which our renderers (React DOM / RN Text) then showed literally, so a name
// with `&` double-encoded ("Bobol & Jeanne" → "Bobol &amp; Jeanne").
describe('createI18nInstance interpolation', () => {
	it('renders & in an interpolated value literally, without HTML-escaping', async () => {
		const i18n = createI18nInstance('fr')
		await ready(i18n)

		expect(i18n.t('common.deleteConfirmTitle', { name: 'Bobol & Jeanne' })).toBe(
			'Supprimer Bobol & Jeanne ?',
		)
	})

	it('leaves < and > untouched in interpolated values too', async () => {
		const i18n = createI18nInstance('fr')
		await ready(i18n)

		expect(i18n.t('common.deleteConfirmTitle', { name: 'A <> B' })).toBe('Supprimer A <> B ?')
	})
})
