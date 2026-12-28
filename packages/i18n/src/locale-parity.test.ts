import { describe, expect, it } from 'vitest'

import en from './locales/en.json'
import fr from './locales/fr.json'

// Requires every string to land in *both* locales in the same
// change ("pas de texte en dur", two locales shipped from day one). That held by
// convention alone: nothing checked it, and nothing would have caught a key added
// to fr.json and forgotten in en.json — i18next would silently fall back to the
// French string for an English reader, which reads as a bug in the app, not in the
// translation.
//
// Deliberately *not* an orphan check. Detecting a key no code references means
// resolving keys built at runtime (`t(`workspace.journal.level.${lvl}`)`, statuses,
// roles…), which is a different and much harder problem, and why that guard was
// left out. Parity has no such ambiguity: it is a pure
// comparison of two files.

type Tree = { [key: string]: string | Tree }

function flatten(node: Tree, prefix = ''): string[] {
	return Object.entries(node).flatMap(([key, value]) => {
		const path = prefix ? `${prefix}.${key}` : key
		return typeof value === 'string' ? [path] : flatten(value, path)
	})
}

function entries(node: Tree, prefix = ''): [string, string][] {
	return Object.entries(node).flatMap(([key, value]): [string, string][] => {
		const path = prefix ? `${prefix}.${key}` : key
		return typeof value === 'string' ? [[path, value]] : entries(value, path)
	})
}

/** Every `[locale, path, value]` of both locale files. */
function localeEntries(): [string, string, string][] {
	const trees: [string, Tree][] = [
		['fr', fr as Tree],
		['en', en as Tree],
	]
	return trees.flatMap(([locale, tree]) =>
		entries(tree).map(([path, value]): [string, string, string] => [locale, path, value]),
	)
}

describe('fr/en locale parity', () => {
	const frKeys = flatten(fr as Tree)
	const enKeys = flatten(en as Tree)

	it('has no key present in fr.json but missing from en.json', () => {
		const missing = frKeys.filter((key) => !enKeys.includes(key)).sort()
		expect(missing).toEqual([])
	})

	it('has no key present in en.json but missing from fr.json', () => {
		const missing = enKeys.filter((key) => !frKeys.includes(key)).sort()
		expect(missing).toEqual([])
	})

	it('has no empty string in either locale', () => {
		const empties = localeEntries()
			.filter(([, , value]) => value.trim().length === 0)
			.map(([locale, path]) => `${locale}:${path}`)
		expect(empties.sort()).toEqual([])
	})

	// « PC » no longer appears in any visible text: the app is "Faufil Coordination".
	it('has no value containing the word "PC" in either locale', () => {
		const offenders = localeEntries()
			.filter(([, , value]) => /\bPC\b/.test(value))
			.map(([locale, path]) => `${locale}:${path}`)
		expect(offenders.sort()).toEqual([])
	})

	// "Coordo" is the everyday French word for the people at the desk; an SOS, an
	// Alerte or an alarm says « la coordination » in full, and English never uses "Coordo".
	it('keeps "Coordo" out of English and out of SOS, Alerte and alarm texts', () => {
		const critical = /(^|\.)(sos|alert|alerts|alarm|alarmBody|alarmTitle)(\.|$)/i
		const offenders = localeEntries()
			.filter(
				([locale, path, value]) =>
					/\bCoordo\b/.test(value) && (locale === 'en' || critical.test(path)),
			)
			.map(([locale, path]) => `${locale}:${path}`)
		expect(offenders.sort()).toEqual([])
	})
})
