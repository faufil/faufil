// The React Native Gradle plugin rewrites `usesCleartextTraffic` to "false" for
// release builds, which silently cut the "Boîtier local" profile off in the published APK.
// The network security config replaces it. Plain-text scan of the source files (same
// idiom as android-manifest-deep-links.test.ts); the Android workflow checks the built
// APK's own manifest.

import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const ANDROID_MAIN = join(__dirname, '../android/app/src/main')
const manifest = readFileSync(join(ANDROID_MAIN, 'AndroidManifest.xml'), 'utf-8')
const config = readFileSync(join(ANDROID_MAIN, 'res/xml/network_security_config.xml'), 'utf-8')
const gradle = readFileSync(join(__dirname, '../android/app/build.gradle'), 'utf-8')

describe('Android network security config', () => {
	it('is declared by the manifest, in place of usesCleartextTraffic', () => {
		expect(manifest).toContain('android:networkSecurityConfig="@xml/network_security_config"')
		expect(manifest).not.toContain('usesCleartextTraffic')
		expect(gradle).not.toMatch(/manifestPlaceholders.*usesCleartextTraffic/)
	})

	it('allows plain HTTP by default, for a box whose address changes', () => {
		expect(config).toMatch(/<base-config cleartextTrafficPermitted="true">/)
	})

	it.each(['navis.earth', 'faufil.app', 'faufil.org'])(
		'keeps %s and its subdomains on HTTPS',
		(domain) => {
			const block = config.match(
				/<domain-config cleartextTrafficPermitted="false">([\s\S]*?)<\/domain-config>/,
			)
			expect(block?.[1]).toContain(`<domain includeSubdomains="true">${domain}</domain>`)
		},
	)
})
