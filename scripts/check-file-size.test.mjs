import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
	countPullRequestAdditions,
	findSizeViolations,
	judge,
	parseSizeLines,
} from './check-file-size.mjs'

test('reads one exception per Taille: line, bold or not, any case, CRLF', () => {
	const body = [
		'## What',
		'Taille: apps/command/src/a.tsx : one indivisible table\r',
		'**Taille:** `packages/shared/src/b.ts`: generated',
		'taille: pr : code moved to split a file',
	].join('\n')
	assert.deepEqual(
		[...parseSizeLines(body)],
		[
			['apps/command/src/a.tsx', 'one indivisible table'],
			['packages/shared/src/b.ts', 'generated'],
			['PR', 'code moved to split a file'],
		],
	)
})

test('a line without a reason is no exception, even with text on the next line', () => {
	const body =
		'Taille: apps/a.ts :\nsome other paragraph\nTaille: apps/b.ts :   \nTaille: apps/c.ts'
	assert.equal(parseSizeLines(body).size, 0)
})

test('ignores examples left inside HTML comments of the PR template', () => {
	const body = '<!-- Example:\nTaille: apps/a.ts : why\n-->\nDoc: aucune'
	assert.equal(parseSizeLines(body).size, 0)
	assert.equal(parseSizeLines('<!-- never closed\nTaille: apps/a.ts : why').size, 0)
})

test('a tracked file may not grow; shrinking or staying put passes', () => {
	const violations = findSizeViolations([
		{ file: 'apps/a.ts', lines: 901, baseLines: 900 },
		{ file: 'apps/b.ts', lines: 900, baseLines: 900 },
		{ file: 'apps/c.ts', lines: 100, baseLines: 900 },
	])
	assert.deepEqual(
		violations.map((v) => v.file),
		['apps/a.ts'],
	)
})

test('a new file is held to 600 lines, 1000 for a test', () => {
	const violations = findSizeViolations([
		{ file: 'apps/a.ts', lines: 601, baseLines: null },
		{ file: 'apps/b.ts', lines: 600, baseLines: null },
		{ file: 'apps/a.test.tsx', lines: 1000, baseLines: null },
		{ file: 'apps/b.spec.ts', lines: 1001, baseLines: null },
	])
	assert.deepEqual(
		violations.map((v) => v.file),
		['apps/a.ts', 'apps/b.spec.ts'],
	)
})

test('PR size counts added app and package code only', () => {
	const numstat = [
		'10\t2\tapps/api/src/a.ts',
		'20\t0\tpackages/shared/src/b.tsx',
		'5000\t0\tapps/api/src/a.test.ts',
		'5000\t0\tapps/command/e2e/helpers.ts',
		'5000\t0\tpackages/db/migrations/0001.ts',
		'5000\t0\tpackages/i18n/src/locales/fr.ts',
		'5000\t0\tapps/field/ios/x.ts',
		'5000\t0\tscripts/tool.ts',
		'5000\t0\tapps/docs/page.md',
		'-\t-\tapps/api/logo.ts',
		// A rename carries its two paths as separate NUL-terminated fields.
		'3\t3\t',
		'apps/api/src/old.ts',
		'apps/api/src/new.ts',
		'',
	].join('\0')
	assert.equal(countPullRequestAdditions(numstat, ['migrations', 'apps/field/ios']), 33)
})

const oversized = { file: 'apps/a.ts', lines: 901, baseLines: 900, limit: 900 }

test('a reasoned line for the file lifts its violation, another file does not', () => {
	const accepted = judge([oversized], 0, parseSizeLines('Taille: apps/a.ts : indivisible'))
	assert.deepEqual(accepted, { files: [], prTooBig: false, unused: [] })

	const refused = judge([oversized], 0, parseSizeLines('Taille: apps/z.ts : indivisible'))
	assert.deepEqual(refused.files, [oversized])
	assert.deepEqual(refused.unused, ['apps/z.ts'])
})

test('a PR over 600 added lines needs Taille: PR', () => {
	assert.equal(judge([], 600, new Map()).prTooBig, false)
	assert.equal(judge([], 601, new Map()).prTooBig, true)
	assert.equal(judge([], 601, parseSizeLines('Taille: PR : pure move')).prTooBig, false)
})
