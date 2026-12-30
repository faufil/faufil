// Configuration i18next partagée par les deux apps, en français et en anglais, et notes de
// version courtes.

import i18next from 'i18next'
import type { i18n } from 'i18next'
import en from './locales/en.json'
import fr from './locales/fr.json'

export * from './duration-label'
export * from './release-notes'
export * from './resolve-locale'

export const defaultNamespace = 'translation'

export function createI18nInstance(initialLanguage?: string): i18n {
	const instance = i18next.createInstance()

	void instance.init({
		lng: initialLanguage,
		fallbackLng: 'fr',
		resources: {
			fr: { [defaultNamespace]: fr },
			en: { [defaultNamespace]: en },
		},
		// i18next escapes interpolated values (`{{name}}`) by default,
		// turning `&`/`<`/`>` into HTML entities. Both our renderers escape on
		// their own — React DOM (apps/command) and RN `Text` renders text
		// verbatim (apps/field) — so i18next's escaping only ever double-encodes:
		// "Bobol & Jeanne" showed up as "Bobol &amp; Jeanne". There is no HTML
		// sink here, so disabling it is safe (no XSS) and fixes the display.
		interpolation: { escapeValue: false },
	})

	return instance
}
