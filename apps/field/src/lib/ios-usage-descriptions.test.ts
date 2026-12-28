import { readFileSync } from 'node:fs'
import { join } from 'node:path'

// iOS shows a permission prompt's explanation from <lang>.lproj/InfoPlist.strings and
// falls back to Info.plist, which is in French. A key missing from one language's file shows
// French text on an iPhone in that language.
const IOS = join(__dirname, '../../ios/NavisField')
const LOCALES = ['en', 'fr']

function usageKeysInInfoPlist(): string[] {
	const plist = readFileSync(join(IOS, 'Info.plist'), 'utf8')
	return [...plist.matchAll(/<key>(NS\w+UsageDescription)<\/key>/g)].map((match) => match[1])
}

function stringsKeys(locale: string): Map<string, string> {
	const strings = readFileSync(join(IOS, `${locale}.lproj/InfoPlist.strings`), 'utf8')
	const entries = [...strings.matchAll(/^"(\w+)"\s*=\s*"((?:[^"\\]|\\.)*)";$/gm)]
	return new Map(entries.map((match) => [match[1], match[2]]))
}

describe('iOS permission texts', () => {
	it('finds the usage descriptions in Info.plist', () => {
		expect(usageKeysInInfoPlist()).toEqual(
			expect.arrayContaining([
				'NSCameraUsageDescription',
				'NSLocationWhenInUseUsageDescription',
				'NSLocationAlwaysAndWhenInUseUsageDescription',
				'NSMotionUsageDescription',
			]),
		)
	})

	it.each(LOCALES)('translates every usage description in %s.lproj', (locale) => {
		const strings = stringsKeys(locale)
		for (const key of usageKeysInInfoPlist()) {
			expect({ key, text: strings.get(key)?.trim() || undefined }).toEqual({
				key,
				text: expect.any(String),
			})
		}
	})
})
