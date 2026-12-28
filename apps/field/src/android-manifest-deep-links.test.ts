// (pre-testers audit constat D1) — the forgot-password deep link
// (then `faufil://reset-password`, now https only) silently failed to resolve on Android because
// `AndroidManifest.xml` never declared a host filter for it, unlike `verify`/`join`.
// Nothing caught that: the manifest is native config, outside this app's TypeScript
// source tree, so no test ever read it. This is a plain-text scan of the manifest
// itself (same idiom as background-timer-guard.test.ts), not a build/install check —
// it can't prove Android actually resolves the intent (no device farm in CI, see
// universal-link/README.md's own accepted limitation for the sibling association
// files), but it does prove the declaration exists and stays in sync with its two
// siblings, which is exactly the gap that let this regress unnoticed.

import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const MANIFEST_PATH = join(__dirname, '../android/app/src/main/AndroidManifest.xml')

function readManifest(): string {
	return readFileSync(MANIFEST_PATH, 'utf-8')
}

// A deep link's custom-scheme and App Link pair sit in two adjacent <intent-filter>
// blocks — matched loosely (host on either the custom-scheme <data> or the App Link's
// pathPrefix) rather than parsing the XML, consistent with this file's own "plain-text
// scan" scope.
function hasCustomSchemeFilter(xml: string, host: string): boolean {
	return new RegExp(`<data android:scheme="faufil" android:host="${host}"\\s*/>`).test(xml)
}

function hasAppLinkFilter(xml: string, path: string): boolean {
	return new RegExp(
		`android:host="field\\.faufil\\.org"\\s*\\n\\s*android:pathPrefix="/${path}"`,
	).test(xml)
}

describe('AndroidManifest.xml deep-link intent-filters', () => {
	const xml = readManifest()

	it.each(['verify', 'join'])('declares the faufil://%s custom-scheme fallback', (host) => {
		expect(hasCustomSchemeFilter(xml, host)).toBe(true)
	})

	it.each(['verify', 'join', 'reset-password'])(
		'declares the https://field.faufil.org/%s App Link, auto-verified',
		(path) => {
			expect(hasAppLinkFilter(xml, path)).toBe(true)
		},
	)

	// Any app can declare `faufil://`: it must not receive a reset token.
	it('does not declare a faufil://reset-password filter', () => {
		expect(hasCustomSchemeFilter(xml, 'reset-password')).toBe(false)
		expect(xml).not.toMatch(/android:scheme="faufil"[^>]*android:host="reset-password"/)
	})

	it('the reset-password App Link intent-filter is auto-verified', () => {
		const filters = xml.split('<intent-filter').slice(1)
		const resetPasswordFilter = filters.find((f) =>
			f.includes('android:pathPrefix="/reset-password"'),
		)
		expect(resetPasswordFilter).toMatch(/^ android:autoVerify="true">/)
	})
})
