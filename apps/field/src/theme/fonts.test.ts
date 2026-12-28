// Every `fontFamily` name must be a font both native projects ship. A name with no
// file behind it falls back to the system font without any error, on one platform or both,
// so only a test catches it. Plain-text scan of the native files (same idiom as
// android-manifest-deep-links.test.ts): it proves the declarations, not the rendering.

import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

import { fontFamily } from '.'

const APP = join(__dirname, '../..')
const FONTS_DIR = join(APP, 'assets/fonts')
const ANDROID_FONTS_DIR = join(APP, 'android/app/src/main/assets/fonts')

function leafNames(value: unknown): string[] {
	if (typeof value === 'string') return [value]
	return Object.values(value as Record<string, unknown>).flatMap(leafNames)
}

const names = [...new Set(leafNames(fontFamily))]

// iOS resolves `fontFamily` by PostScript name (name ID 6 of the font's `name` table),
// Android by file name: the two must be the same.
function postScriptName(file: string): string | undefined {
	const data = readFileSync(file)
	const tableCount = data.readUInt16BE(4)
	for (let i = 0; i < tableCount; i++) {
		const record = 12 + 16 * i
		if (data.toString('latin1', record, record + 4) !== 'name') continue
		const table = data.readUInt32BE(record + 8)
		const count = data.readUInt16BE(table + 2)
		const strings = table + data.readUInt16BE(table + 4)
		for (let j = 0; j < count; j++) {
			const entry = table + 6 + 12 * j
			if (data.readUInt16BE(entry + 6) !== 6) continue
			const start = strings + data.readUInt16BE(entry + 10)
			const raw = data.subarray(start, start + data.readUInt16BE(entry + 8))
			// Platform 3 (Windows) stores UTF-16BE, platform 1 (Mac) single bytes.
			return data.readUInt16BE(entry) === 3
				? raw.swap16().toString('utf16le')
				: raw.toString('latin1')
		}
	}
	return undefined
}

function manifestPaths(platform: 'ios' | 'android'): string[] {
	const manifest = JSON.parse(
		readFileSync(join(APP, platform, 'link-assets-manifest.json'), 'utf-8'),
	)
	return manifest.data.map((entry: { path: string }) => entry.path)
}

describe('fontFamily names', () => {
	const plist = readFileSync(join(APP, 'ios/NavisField/Info.plist'), 'utf-8')
	const pbxproj = readFileSync(join(APP, 'ios/NavisField.xcodeproj/project.pbxproj'), 'utf-8')
	const androidFiles = readdirSync(ANDROID_FONTS_DIR)

	it.each(names)('%s is a bundled font file whose PostScript name matches', (name) => {
		expect(postScriptName(join(FONTS_DIR, `${name}.ttf`))).toBe(name)
	})

	it.each(names)('%s ships in the iOS project', (name) => {
		expect(plist).toContain(`<string>${name}.ttf</string>`)
		expect(pbxproj).toContain(`/* ${name}.ttf in Resources */,`)
		expect(pbxproj).toContain(`path = "../assets/fonts/${name}.ttf"`)
		expect(manifestPaths('ios')).toContain(`assets/fonts/${name}.ttf`)
	})

	it.each(names)('%s ships in the Android project', (name) => {
		expect(androidFiles).toContain(`${name}.ttf`)
		expect(manifestPaths('android')).toContain(`assets/fonts/${name}.ttf`)
	})

	it('ships no font file the app does not use', () => {
		const shipped = readdirSync(FONTS_DIR).filter((file) => file.endsWith('.ttf'))
		expect(shipped.sort()).toEqual(names.map((name) => `${name}.ttf`).sort())
		expect(androidFiles.filter((file) => file.endsWith('.ttf')).sort()).toEqual(shipped.sort())
	})
})
