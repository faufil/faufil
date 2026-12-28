import { resolveInitialLocale } from '@faufil/i18n'

import { getStoredLanguage } from './language-storage'
import { getStartupLanguageCandidates } from './startup-language-candidates'

// The stored preference is sovereign once set; only an unset preference falls
// back to the link's `?lang=`, the browser's own language, then French.
export function resolveAppLanguage(): string {
	return getStoredLanguage() ?? resolveInitialLocale(getStartupLanguageCandidates())
}
