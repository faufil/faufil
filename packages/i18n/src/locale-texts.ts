import en from './locales/en.json'
import fr from './locales/fr.json'
// What a person reads, by language: the app texts and the short release notes, shaped as one
// locale tree so the style tests check both.
import { commandReleaseNotes, fieldReleaseNotesWithNext } from './release-notes'

function releaseNotes(lang: 'fr' | 'en') {
	const texts = (lines: { fr: string; en: string }[]) => lines.map((line) => line[lang])
	return {
		field: Object.fromEntries(fieldReleaseNotesWithNext.map((n) => [n.version, texts(n.lines)])),
		command: Object.fromEntries(commandReleaseNotes.map((n) => [n.week, texts(n.lines)])),
	}
}

export const frTexts = { ...fr, releaseNotes: releaseNotes('fr') }
export const enTexts = { ...en, releaseNotes: releaseNotes('en') }
