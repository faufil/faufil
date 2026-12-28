import { readFileSync } from 'node:fs'
import { join, relative } from 'node:path'

import { type Violation, listSourceFiles, stripComments } from './test-utils/source-scan'

// /Sentry FIELD-2 — this is the guard-rail the ticket asks for: a plain-text scan
// (same idiom as `packages/db/src/migrations-journal.test.ts`'s journal check — no AST
// tooling, just `readFileSync` over the tree) so the next addition can't
// reintroduce a raw background-unsafe timer or animation without either routing it
// through the shared helper or explaining itself.
//
// Three patterns are FIELD-2's own producers, and all three are cheap to reintroduce by
// habit (they're each one line, and RN's own APIs read the same in or out of the
// background):
//   - a raw `setInterval(` — ticks forever regardless of `AppState`, unless it goes
//     through `useIntervalWhenActive`/`useTimeoutWhenActive` (the one file allowed to
//     call it directly, since that's the helper's own implementation).
//   - `Animated.loop(` not gated to `AppState` — an infinite native-driver loop animating
//     nothing nobody can see. Detected by requiring the same file to at least import
//     `useAppStateActive` (real gating belongs in that component's own test — this is the
//     tripwire, not the proof).
//   - `.interpolate(` built inline inside a render/JSX path — the literal FIELD-2 stack
//     (`StyleAnimatedNode.<init>`/`createAnimatedNode`, fresh `AnimatedInterpolation` per
//     render). Detected by requiring a nearby `useMemo(` ahead of any `return (` that
//     would put the call inside JSX instead.
//
// One-shot `setTimeout`s (a toast auto-dismiss, a search debounce, a fetch timeout) are
// deliberately NOT scanned for — see `useIntervalWhenActive.ts`'s own comment for why
// they're a different class of thing.
const SRC_ROOT = join(__dirname)

// The helper's own implementation is the one legitimate `setInterval` call site —
// everything else in `apps/field/src` must route through it.
const INTERVAL_HELPER_RELATIVE_PATH = 'hooks/useIntervalWhenActive.ts'

function findRawSetIntervalLines(source: string): number[] {
	return source
		.split('\n')
		.map((line, i) => (line.includes('setInterval(') ? i + 1 : null))
		.filter((line): line is number => line !== null)
}

function hasUngatedAnimatedLoop(source: string): boolean {
	return source.includes('Animated.loop(') && !source.includes('useAppStateActive')
}

function findAnimatedLoopLine(source: string): number {
	return source.split('\n').findIndex((line) => line.includes('Animated.loop(')) + 1
}

// A `.interpolate(` call is safe when the nearest `useMemo(` ahead of it (within the
// lookback window) comes AFTER the nearest `return (` ahead of it — i.e. we're still
// inside the `useMemo(`'s own callback, not already inside a JSX return block that
// merely happens to contain an unrelated `useMemo(` earlier in the same function.
function isMemoizedInterpolate(source: string, matchIndex: number): boolean {
	const LOOKBACK = 400
	const windowStart = Math.max(0, matchIndex - LOOKBACK)
	const before = source.slice(windowStart, matchIndex)
	const lastMemo = before.lastIndexOf('useMemo(')
	if (lastMemo === -1) return false
	const lastReturn = before.lastIndexOf('return (')
	return lastMemo > lastReturn
}

function findUnmemoizedInterpolateLines(source: string): number[] {
	const lines: number[] = []
	let searchFrom = 0
	for (;;) {
		const index = source.indexOf('.interpolate(', searchFrom)
		if (index === -1) break
		if (!isMemoizedInterpolate(source, index)) {
			lines.push(source.slice(0, index).split('\n').length)
		}
		searchFrom = index + '.interpolate('.length
	}
	return lines
}

function scanFile(relativePath: string, rawSource: string): Violation[] {
	const source = stripComments(rawSource)
	const violations: Violation[] = []

	if (relativePath !== INTERVAL_HELPER_RELATIVE_PATH) {
		for (const line of findRawSetIntervalLines(source)) {
			violations.push({ line, pattern: 'setInterval(' })
		}
	}

	if (hasUngatedAnimatedLoop(source)) {
		violations.push({ line: findAnimatedLoopLine(source), pattern: 'Animated.loop( ungated' })
	}

	for (const line of findUnmemoizedInterpolateLines(source)) {
		violations.push({ line, pattern: '.interpolate( not memoized' })
	}

	return violations
}

describe('background-timer-guard (Sentry FIELD-2)', () => {
	it('finds no raw setInterval, ungated Animated.loop, or inline .interpolate() in apps/field/src', () => {
		const report: string[] = []
		for (const file of listSourceFiles(SRC_ROOT)) {
			const relativePath = relative(SRC_ROOT, file)
			const violations = scanFile(relativePath, readFileSync(file, 'utf-8'))
			for (const v of violations) {
				report.push(`  ${relativePath}:${v.line} — ${v.pattern}`)
			}
		}

		if (report.length > 0) {
			throw new Error(
				`Found ${report.length} background-unsafe timer/animation pattern(s):\n${report.join('\n')}\n\nRoute periodic timers through useIntervalWhenActive/useTimeoutWhenActive (hooks/useIntervalWhenActive.ts), gate an Animated.loop to useAppStateActive, and memoize an .interpolate() call (useMemo) instead of building it inline in render.`,
			)
		}
	})

	// The checker's own building blocks, exercised against synthetic fixtures rather than
	// only the current (already-fixed) tree — so a change to the heuristic that quietly
	// stops catching the bad case would fail loudly here, not silently pass everything.
	describe('scanFile() heuristic', () => {
		it('flags a raw setInterval outside the helper file', () => {
			const source = 'useEffect(() => {\n  const id = setInterval(tick, 1000)\n}, [])'
			expect(scanFile('screens/SomeScreen.tsx', source)).toEqual([
				{ line: 2, pattern: 'setInterval(' },
			])
		})

		it('does not flag setInterval inside the helper implementation itself', () => {
			const source = 'const id = setInterval(() => callbackRef.current(), intervalMs)'
			expect(scanFile(INTERVAL_HELPER_RELATIVE_PATH, source)).toEqual([])
		})

		it('flags an Animated.loop that never imports useAppStateActive', () => {
			const source = [
				"import { Animated } from 'react-native'",
				'const loop = Animated.loop(Animated.timing(v, { toValue: 1, duration: 700 }))',
			].join('\n')
			expect(scanFile('components/Widget.tsx', source)).toEqual([
				{ line: 2, pattern: 'Animated.loop( ungated' },
			])
		})

		it('does not flag an Animated.loop in a file that imports useAppStateActive', () => {
			const source = [
				"import { useAppStateActive } from '../hooks/useAppStateActive'",
				'const loop = Animated.loop(Animated.timing(v, { toValue: 1, duration: 700 }))',
			].join('\n')
			expect(scanFile('components/Widget.tsx', source)).toEqual([])
		})

		it('flags an inline .interpolate() called directly inside a JSX return', () => {
			const source = [
				'function Widget() {',
				'  const pulse = useRef(new Animated.Value(0)).current',
				'  return (',
				'    <Animated.View style={{ opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }) }} />',
				'  )',
				'}',
			].join('\n')
			expect(scanFile('components/Widget.tsx', source)).toEqual([
				{ line: 4, pattern: '.interpolate( not memoized' },
			])
		})

		it('does not flag an .interpolate() built inside a useMemo ahead of the render', () => {
			const source = [
				'function Widget() {',
				'  const pulse = useRef(new Animated.Value(0)).current',
				'  const opacity = useMemo(',
				'    () => pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }),',
				'    [pulse],',
				'  )',
				'  return <Animated.View style={{ opacity }} />',
				'}',
			].join('\n')
			expect(scanFile('components/Widget.tsx', source)).toEqual([])
		})

		it('does not flag a comment merely talking about .interpolate(...) or setInterval(', () => {
			const source = [
				'// pulse.interpolate(...) called inline used to crash; setInterval(x, 1) too.',
				'/* Same story: Animated.loop( needs gating. */',
				'function Widget() { return null }',
			].join('\n')
			expect(scanFile('components/Widget.tsx', source)).toEqual([])
		})

		it('does not flag an .interpolate() built inside a useMemo even in a component that renders unrelated JSX earlier', () => {
			const source = [
				'function Widget() {',
				'  const other = (',
				'    <View>',
				'      <Text>hi</Text>',
				'    </View>',
				'  )',
				'  const pulse = useRef(new Animated.Value(0)).current',
				'  const opacity = useMemo(() => pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }), [pulse])',
				'  return <Animated.View style={{ opacity }} />',
				'}',
			].join('\n')
			expect(scanFile('components/Widget.tsx', source)).toEqual([])
		})
	})
})
