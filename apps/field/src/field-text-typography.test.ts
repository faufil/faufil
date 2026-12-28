import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { listSourceFiles } from './test-utils/source-scan'

// App Terrain texts use the typographic apostrophe (’), never the straight one.
// They are the whole `field.*` namespace plus the shared keys its code reads by name
// (`auth.*`, `common.*` and the like, also shown by App Coordination).
const LOCALES_DIR = join(__dirname, '../../../packages/i18n/src/locales')
const SHARED_KEY = /['"`]((?:auth|common|invitations|operations|assets)\.[A-Za-z0-9_.]+)['"`]/g

function sharedKeysReadByField(): string[] {
	const keys = new Set<string>()
	for (const file of listSourceFiles(__dirname)) {
		if (/\.test\.|test-harness|test-utils/.test(file)) continue
		for (const match of readFileSync(file, 'utf8').matchAll(SHARED_KEY)) keys.add(match[1])
	}
	return [...keys]
}

function leaves(value: unknown, path = ''): Array<[string, string]> {
	if (typeof value === 'string') return [[path, value]]
	return Object.entries(value as Record<string, unknown>).flatMap(([key, child]) =>
		leaves(child, path ? `${path}.${key}` : key),
	)
}

function straightApostrophes(locale: unknown, sharedKeys: string[]): string[] {
	const readByField = (path: string) =>
		path.startsWith('field.') ||
		sharedKeys.some(
			(key) => path === key || path.startsWith(`${key}.`) || path.startsWith(`${key}_`),
		)
	return leaves(locale)
		.filter(([path, value]) => readByField(path) && value.includes("'"))
		.map(([path]) => path)
}

describe('App Terrain typography', () => {
	const sharedKeys = sharedKeysReadByField()

	it('finds the shared keys the app reads', () => {
		expect(sharedKeys).toContain('auth.needHelp')
	})

	it.each(['fr', 'en'])('no %s App Terrain text has a straight apostrophe', (locale) => {
		const messages = JSON.parse(readFileSync(join(LOCALES_DIR, `${locale}.json`), 'utf8'))
		expect(straightApostrophes(messages, sharedKeys)).toEqual([])
	})

	// The notification channels named from the locales; the location SDK's own channel is
	// checked in lib/location/sdk-config.test.ts.
	it.each(['fr', 'en'])('no %s notification channel name has an em dash', (locale) => {
		const messages = JSON.parse(readFileSync(join(LOCALES_DIR, `${locale}.json`), 'utf8'))
		const names = leaves(messages).filter(
			([path]) => path.startsWith('field.notifications.channels.') || path.endsWith('.channelName'),
		)
		expect(names.length).toBeGreaterThan(3)
		expect(names.filter(([, name]) => name.includes('—'))).toEqual([])
	})

	it('checks field texts and the shared keys read by name, nothing else', () => {
		const locale = {
			field: { a: 'l’app', b: "l'app" },
			auth: { needHelp: "Besoin d'aide ?", other: "d'ailleurs" },
		}
		expect(straightApostrophes(locale, ['auth.needHelp'])).toEqual(['field.b', 'auth.needHelp'])
	})
})
