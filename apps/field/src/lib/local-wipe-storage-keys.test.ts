import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'

import { SURVIVING_STORAGE_KEYS, WIPED_STORAGE_KEYS } from './local-wipe-storage-keys'

// The exhaustiveness net this ticket asks for: "a test that fails when a
// STORAGE_KEY literal appears in the source without being in the table". Every module
// storing a value in AsyncStorage names its key in a constant ending in `_KEY` (see
// `active-operation.ts`'s `STORAGE_KEY`/`NAME_STORAGE_KEY`, `map-preferences.ts`'s three,
// `query-persistence.ts`'s `QUERY_CACHE_STORAGE_KEY`, …) — scanning for that shape finds
// every declared key without requiring each of the 16 modules to export it just for this
// test. `KEYCHAIN_SERVICE` (auth-client.ts) deliberately does not match: it names a
// Keychain service, not an AsyncStorage key, and is out of scope here (see
// `wipe-local-data.ts`'s `clearKeychainSession` step instead).
const KEY_DECLARATION = /const [A-Z_]+_KEY = '([^']+)'/g

function findDeclaredStorageKeys(root: string): Set<string> {
	const found = new Set<string>()
	for (const entry of readdirSync(root)) {
		if (entry.startsWith('.')) continue
		const full = join(root, entry)
		const stats = statSync(full)
		if (stats.isDirectory()) {
			for (const key of findDeclaredStorageKeys(full)) found.add(key)
			continue
		}
		if (!/\.tsx?$/.test(entry) || entry.endsWith('.test.ts') || entry.endsWith('.test.tsx'))
			continue
		const content = readFileSync(full, 'utf8')
		for (const match of content.matchAll(KEY_DECLARATION)) found.add(match[1])
	}
	return found
}

describe('local wipe storage key registry', () => {
	it('the wiped + surviving lists cover exactly every declared AsyncStorage key in apps/field/src', () => {
		const declared = findDeclaredStorageKeys(join(__dirname, '..'))
		const registered = new Set<string>([...WIPED_STORAGE_KEYS, ...SURVIVING_STORAGE_KEYS])

		// A key declared in source but missing from the registry — the exact case this
		// test exists to catch: a future AsyncStorage key added without deciding whether
		// a local wipe destroys it.
		const unregistered = [...declared].filter((key) => !registered.has(key))
		expect(unregistered).toEqual([])

		// The reverse — a stale registry entry for a key no module declares anymore —
		// would silently `removeItem` a key that no longer exists (harmless) but is a
		// sign the table has drifted from the code; worth catching too.
		const stale = [...registered].filter((key) => !declared.has(key))
		expect(stale).toEqual([])
	})

	it('WIPED_STORAGE_KEYS and SURVIVING_STORAGE_KEYS never overlap', () => {
		const overlap = WIPED_STORAGE_KEYS.filter((key) =>
			(SURVIVING_STORAGE_KEYS as readonly string[]).includes(key),
		)
		expect(overlap).toEqual([])
	})

	// Only the server profile, language and theme survive — a deliberate three, not an
	// under-populated wipe list. Pinned by value, beyond the count, so a future PR that
	// swaps one survivor for a different key still gets caught by name.
	it('only the server profile, language and theme configuration survive a wipe', () => {
		expect([...SURVIVING_STORAGE_KEYS].sort()).toEqual(
			['faufil-field-language', 'faufil-field-server-profile', 'faufil-field-theme'].sort(),
		)
	})
})
