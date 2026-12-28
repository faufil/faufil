import assert from 'node:assert/strict'
import { test } from 'node:test'
import { mergeReports, summarize } from './e2e-summary.mjs'

// The shape of Playwright's JSON reporter: one suite per file, `describe` blocks nested.
const report = {
	stats: { expected: 2, flaky: 1, unexpected: 1, skipped: 0, duration: 754_300 },
	suites: [
		{
			title: 'auth.spec.ts',
			file: 'auth.spec.ts',
			specs: [
				{ title: 'logs in', file: 'auth.spec.ts', line: 5, tests: [{ status: 'expected' }] },
				{ title: 'logs out', file: 'auth.spec.ts', line: 20, tests: [{ status: 'flaky' }] },
			],
			suites: [
				{
					title: 'by touch',
					file: 'auth.spec.ts',
					specs: [
						{ title: 'taps', file: 'auth.spec.ts', line: 40, tests: [{ status: 'unexpected' }] },
					],
				},
			],
		},
		{
			title: 'map.spec.ts',
			file: 'map.spec.ts',
			specs: [{ title: 'zooms', file: 'map.spec.ts', line: 9, tests: [{ status: 'expected' }] }],
		},
	],
}

test('the counts and the duration come first', () => {
	assert.match(summarize(report), /2 passed, 1 flaky, 1 failed, 0 skipped, in 12 min 34 s\./)
})

test('a failed test is listed with its file, line and describe block', () => {
	assert.match(summarize(report), /### Failed\n\n- `auth\.spec\.ts:40 › by touch › taps`/)
})

test('a test that passed on its second attempt is listed as flaky', () => {
	assert.match(
		summarize(report),
		/### Flaky \(passed on the second attempt\)\n\n- `auth\.spec\.ts:20 › logs out`/,
	)
})

test('a green run lists nothing', () => {
	const green = { stats: { expected: 1, duration: 1000 }, suites: [report.suites[1]] }
	assert.doesNotMatch(summarize(green), /###/)
})

// CI runs the frame-timing project in a second `playwright test`, with its own report.
test('two reports add up into one summary', () => {
	const frameTiming = {
		stats: { expected: 0, flaky: 0, unexpected: 1, skipped: 0, duration: 60_000 },
		suites: [
			{
				title: 'fluidity.spec.ts',
				file: 'fluidity.spec.ts',
				specs: [
					{ title: 'plays', file: 'fluidity.spec.ts', line: 3, tests: [{ status: 'unexpected' }] },
				],
			},
		],
	}
	const summary = summarize(mergeReports([report, frameTiming]))
	assert.match(summary, /2 passed, 1 flaky, 2 failed, 0 skipped, in 13 min 34 s\./)
	assert.match(summary, /- `auth\.spec\.ts:40 › by touch › taps`\n- `fluidity\.spec\.ts:3 › plays`/)
})
