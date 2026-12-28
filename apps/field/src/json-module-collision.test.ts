import { readdirSync } from 'node:fs'
import { join, relative } from 'node:path'

// Metro tries `.json` before `.ts` when an import has no extension (its
// `sourceExts` order), Jest the other way round. With `help-content.json` next to
// `help-content.ts`, `import … from './help-content'` loaded the data in the release
// bundle, so `RUBRIC_TONES` was undefined and opening the Aide crashed the app, while
// every Jest test passed. A data file must never share its name with a module.

const CODE_EXTENSIONS = ['.ts', '.tsx', '.js', '.jsx']

function jsonFilesShadowingModules(dir: string): string[] {
	const entries = readdirSync(dir, { withFileTypes: true })
	const names = new Set(entries.filter((e) => e.isFile()).map((e) => e.name))
	const found: string[] = []
	for (const entry of entries) {
		const fullPath = join(dir, entry.name)
		if (entry.isDirectory()) {
			found.push(...jsonFilesShadowingModules(fullPath))
			continue
		}
		if (!entry.name.endsWith('.json')) continue
		const base = entry.name.slice(0, -'.json'.length)
		if (CODE_EXTENSIONS.some((ext) => names.has(base + ext))) found.push(fullPath)
	}
	return found
}

describe('a .json file next to a module of the same name', () => {
	it('does not exist in apps/field/src', () => {
		const offenders = jsonFilesShadowingModules(__dirname).map((path) => relative(__dirname, path))
		expect(offenders).toEqual([])
	})
})
