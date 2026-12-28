import type { i18n as I18n } from 'i18next'

import { setStoredLanguage } from './language-storage'

/** Switches the interface language and keeps the choice for the next visit. */
export function chooseLanguage(i18n: I18n, code: string): void {
	void i18n.changeLanguage(code)
	setStoredLanguage(code)
}
