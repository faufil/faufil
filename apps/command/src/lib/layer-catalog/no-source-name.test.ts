import { readFileSync, readdirSync, statSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

// The user never sees where the catalog suggestions come from, and Faufil
// does not name that catalog in its interface, translations or code. Only the
// generation script's source URL (apps/command/scripts) may still carry the name, and
// so may the four Arcep coverage files in snapshot.json, which the catalog publishes as
// release assets of its own repository: those exact addresses are stripped before the
// scan, so the name stays forbidden everywhere else, the rest of snapshot.json included.
// Built from parts so this file does not trip its own scan.
const SOURCE = ['geo', 'strata'].join('')
const SOURCE_NAME = new RegExp(SOURCE, 'i')
const ARCEP_OPERATORS = ['bouygues', 'free', 'orange', 'sfr']
const ALLOWED_URLS = ARCEP_OPERATORS.map(
	(op) =>
		`https://github.com/lambda2/${SOURCE}/releases/download/data-arcep-coverage/arcep-4g-${op}.pmtiles`,
)
const SNAPSHOT = path.resolve(__dirname, 'snapshot.json')

function scannedText(file: string): string {
	const text = readFileSync(file, 'utf8')
	if (file !== SNAPSHOT) return text
	return ALLOWED_URLS.reduce((acc, url) => acc.split(`"${url}"`).join('""'), text)
}

const ROOTS = [
	path.resolve(__dirname, '..', '..'),
	path.resolve(__dirname, '../../../../../packages/i18n/src'),
]

function* walk(dir: string): Generator<string> {
	for (const name of readdirSync(dir)) {
		const full = path.join(dir, name)
		if (statSync(full).isDirectory()) yield* walk(full)
		else yield full
	}
}

describe('layer catalog source name guard', () => {
	it('appears nowhere in apps/command/src or packages/i18n', () => {
		const offenders: string[] = []
		for (const root of ROOTS) {
			for (const file of walk(root)) {
				if (file === __filename) continue
				if (SOURCE_NAME.test(scannedText(file))) offenders.push(path.relative(root, file))
			}
		}
		expect(offenders).toEqual([])
	})
})
