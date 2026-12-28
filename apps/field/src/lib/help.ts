import type { HelpLanguage } from './help/help-content'
// « Voir la doc en ligne », at the bottom of the embedded help.
export function onlineHelpUrl(language: HelpLanguage): string {
	return `https://docs.faufil.org${language === 'en' ? '/en' : ''}/app-terrain`
}
