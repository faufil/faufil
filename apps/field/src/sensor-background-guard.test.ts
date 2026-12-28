import { readFileSync } from 'node:fs'
import { join, relative } from 'node:path'

import { type Violation, findLines, listSourceFiles, stripComments } from './test-utils/source-scan'

// A sensor subscription is the same class of producer as background-timer-guard's:
// each reading the OS still delivers in the background queues a render nobody
// sees. The compass is the one sensor the app reads, through `useCompassHeading(enabled)`;
// two patterns would bring the bug back:
//   - `useCompassHeading(true)` — always on, the foreground condition dropped (the
//     self marker passes `useAppStateActive()`).
//   - `CompassHeading.start(` anywhere but the hook (and the wrapper defining it), which
//     would skip the hook's `enabled` gate altogether.
const SRC_ROOT = join(__dirname)

// The compass subscription's own hook, and the native wrapper it calls.
const COMPASS_SUBSCRIBERS = new Set(['hooks/useCompassHeading.ts', 'lib/compass-heading.ts'])

function scanFile(relativePath: string, rawSource: string): Violation[] {
	const source = stripComments(rawSource)
	const violations = findLines(source, /useCompassHeading\(\s*true\s*\)/).map((line) => ({
		line,
		pattern: 'useCompassHeading(true)',
	}))
	if (!COMPASS_SUBSCRIBERS.has(relativePath)) {
		for (const line of findLines(source, /(^|[^\w.])CompassHeading\.start\(/)) {
			violations.push({ line, pattern: 'CompassHeading.start( outside useCompassHeading' })
		}
	}
	return violations
}

describe('sensor-background-guard', () => {
	it('finds no always-on sensor in apps/field/src', () => {
		const report: string[] = []
		for (const file of listSourceFiles(SRC_ROOT)) {
			const relativePath = relative(SRC_ROOT, file)
			for (const v of scanFile(relativePath, readFileSync(file, 'utf8'))) {
				report.push(`  ${relativePath}:${v.line} — ${v.pattern}`)
			}
		}

		if (report.length > 0) {
			throw new Error(
				`Found ${report.length} sensor subscription(s) left on in the background:\n${report.join('\n')}\n\nGate a sensor on the foreground: useCompassHeading(useAppStateActive()), and subscribe only through that hook.`,
			)
		}
	})

	describe('scanFile() heuristic', () => {
		it('flags a compass subscription kept on in the background', () => {
			const source = 'const heading = useCompassHeading(true)'
			expect(scanFile('hooks/useSelfMarkerAnimation.ts', source)).toEqual([
				{ line: 1, pattern: 'useCompassHeading(true)' },
			])
		})

		it('does not flag a compass subscription gated on the foreground', () => {
			const source = 'const heading = useCompassHeading(useAppStateActive())'
			expect(scanFile('hooks/useSelfMarkerAnimation.ts', source)).toEqual([])
		})

		it('flags CompassHeading.start( outside the hook, not inside it', () => {
			const source = 'CompassHeading.start(3, (reading) => setHeading(reading.heading))'
			expect(scanFile('screens/MapScreen.tsx', source)).toEqual([
				{ line: 1, pattern: 'CompassHeading.start( outside useCompassHeading' },
			])
			expect(scanFile('hooks/useCompassHeading.ts', source)).toEqual([])
		})

		it('does not flag a comment merely mentioning useCompassHeading(true)', () => {
			const source = '// useCompassHeading(true) used to run in the background.'
			expect(scanFile('hooks/useSelfMarkerAnimation.ts', source)).toEqual([])
		})
	})
})
