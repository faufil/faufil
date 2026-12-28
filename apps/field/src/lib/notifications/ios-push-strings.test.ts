import { readFileSync } from 'node:fs'

// iOS resolves a closed app's push text from Localizable.strings. These files
// are written from the JavaScript strings by scripts/ios-push-strings.js; a drift between the
// two would only show as a raw key on a tester's iPhone.
const generator = require('../../../scripts/ios-push-strings.js') as {
	LOCALES: string[]
	readMessages(locale: string): unknown
	pushStrings(messages: unknown): [string, string][]
	renderPushStrings(messages: unknown): string
	stringsPath(locale: string): string
}

const REGENERATE = 'node apps/field/scripts/ios-push-strings.js'

describe('iOS Localizable.strings for push', () => {
	it.each(generator.LOCALES)('%s matches field.notifications.push', (locale) => {
		const committed = readFileSync(generator.stringsPath(locale), 'utf8')
		const expected = generator.renderPushStrings(generator.readMessages(locale))
		if (committed !== expected) {
			throw new Error(`${locale}.lproj/Localizable.strings is out of date: run ${REGENERATE}`)
		}
	})

	it('has the same keys in every language', () => {
		const keySets = generator.LOCALES.map((locale) =>
			generator.pushStrings(generator.readMessages(locale)).map(([key]) => key),
		)
		for (const keys of keySets) expect(keys).toEqual(keySets[0])
	})
	// That the server only sends keys present here: packages/shared apns-loc-keys.test.ts.
})
