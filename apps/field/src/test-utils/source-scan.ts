import { readdirSync } from 'node:fs'
import { join } from 'node:path'

// Plain-text scans over `apps/field/src` (background-timer-guard.test.ts and
// sensor-background-guard.test.ts): no AST tooling, just the source text.

export interface Violation {
	line: number
	pattern: string
}

// Comments routinely *talk about* the scanned patterns (the guards' own headers do, and
// so does the explanatory comment left on every fix) — scanning literal text would flag
// that prose. Blank out comment bodies char-for-char (keeping newlines, so line numbers
// in a reported violation still point at the right place) before any pattern search.
export function stripComments(source: string): string {
	const blankRun = (match: string) => match.replace(/[^\n]/g, ' ')
	return source.replace(/\/\*[\s\S]*?\*\//g, blankRun).replace(/\/\/[^\n]*/g, blankRun)
}

// Every `.ts`/`.tsx` file under `dir`, tests aside.
export function listSourceFiles(dir: string): string[] {
	const files: string[] = []
	for (const entry of readdirSync(dir, { withFileTypes: true })) {
		const fullPath = join(dir, entry.name)
		if (entry.isDirectory()) {
			files.push(...listSourceFiles(fullPath))
			continue
		}
		if (!/\.tsx?$/.test(entry.name)) continue
		if (/\.test\.tsx?$/.test(entry.name)) continue
		files.push(fullPath)
	}
	return files
}

// 1-based numbers of the lines matching `needle` (no `g` flag: `test` must not keep state).
export function findLines(source: string, needle: RegExp): number[] {
	return source
		.split('\n')
		.map((line, i) => (needle.test(line) ? i + 1 : null))
		.filter((line): line is number => line !== null)
}
