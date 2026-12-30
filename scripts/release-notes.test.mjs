import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, test } from 'node:test'
import { fileURLToPath } from 'node:url'
import {
	MAX_LINES,
	MAX_LINE_LENGTH,
	MAX_STORE_TEXT,
	checkAll,
	checkCommand,
	checkField,
	readIcons,
	setCommand,
	setField,
	stamp,
	storeText,
} from './release-notes.mjs'

const SCRIPT = fileURLToPath(new URL('./release-notes.mjs', import.meta.url))
const REPO_ROOT = path.resolve(path.dirname(SCRIPT), '..')
const NOTES_DIR = path.join(REPO_ROOT, 'packages/i18n/src/release-notes')
const icons = readIcons()

const line = (fr = 'Prolongez une sortie en solo', en = 'Extend a solo outing') => ({
	icon: 'user',
	fr,
	en,
})
const published = (version, date, lines = [line()]) => ({ version, date, lines })
const week = (monday, lines = [line()]) => ({ week: monday, lines })

test('the committed notes follow the rules', () => {
	assert.deepEqual(checkAll(), [])
})

test('refuses more than 4 lines and names the entry', () => {
	const lines = Array.from({ length: MAX_LINES + 1 }, () => line())
	assert.deepEqual(checkField([published('1.0.0', '2026-12-01', lines)], icons), [
		'field.json, version 1.0.0: 5 lines (max 4)',
	])
})

test('refuses a line over 80 characters, in either language', () => {
	const long = 'a'.repeat(MAX_LINE_LENGTH + 1)
	assert.deepEqual(checkCommand([week('2026-12-28', [line(long)])], icons), [
		'command.json, week 2026-12-28, line 1: "fr" is 81 characters (max 80)',
	])
	assert.deepEqual(checkCommand([week('2026-12-28', [line('a'.repeat(80), long)])], icons), [
		'command.json, week 2026-12-28, line 1: "en" is 81 characters (max 80)',
	])
})

test('counts characters, not bytes', () => {
	const accented = 'é'.repeat(MAX_LINE_LENGTH)
	assert.deepEqual(checkCommand([week('2026-12-28', [line(accented)])], icons), [])
})

test('refuses a missing language', () => {
	const { en, ...frOnly } = line()
	assert.deepEqual(checkField([published('1.0.0', '2026-12-01', [frOnly])], icons), [
		'field.json, version 1.0.0, line 1: "en" text missing',
	])
})

test('refuses an unknown icon', () => {
	const lines = [{ ...line(), icon: 'rocket' }]
	assert.deepEqual(checkField([published('1.0.0', '2026-12-01', lines)], icons), [
		'field.json, version 1.0.0, line 1: unknown icon "rocket"',
	])
})

test('refuses an em dash', () => {
	const lines = [line('Prolongez — une sortie')]
	assert.deepEqual(checkField([published('1.0.0', '2026-12-01', lines)], icons), [
		'field.json, version 1.0.0, line 1: "fr" uses an em dash',
	])
})

test('refuses a version or a week that appears twice', () => {
	const notes = [published('1.1.0', '2026-12-02'), published('1.1.0', '2026-12-02')]
	assert.ok(checkField(notes, icons).includes('field.json, version 1.1.0: version appears twice'))
	assert.deepEqual(checkCommand([week('2026-12-28'), week('2026-12-28')], icons), [
		'command.json, week 2026-12-28: week appears twice',
	])
})

test('refuses the wrong order', () => {
	const versions = [published('1.9.0', '2026-12-01'), published('1.10.0', '2026-12-02')]
	assert.deepEqual(checkField(versions, icons), [
		'field.json, version 1.10.0: must come after 1.9.0, not before (newest first)',
	])
	const dates = [published('1.2.0', '2026-12-01'), published('1.1.0', '2026-12-05')]
	assert.deepEqual(checkField(dates, icons), [
		'field.json, version 1.1.0: dated after 1.2.0, which is newer',
	])
	assert.deepEqual(checkCommand([week('2026-12-21'), week('2026-12-28')], icons), [
		'command.json, week 2026-12-28: must come before 2026-12-21',
	])
})

test('refuses a week that does not start on a Monday', () => {
	assert.deepEqual(checkCommand([week('2026-12-29')], icons), [
		'command.json, week 2026-12-29: a week starts on a Monday (YYYY-MM-DD)',
	])
})

test('keeps "next" on top, alone and without a date', () => {
	const next = { version: 'next', lines: [line()] }
	assert.deepEqual(checkField([next, published('1.0.0', '2026-12-01')], icons), [])
	assert.deepEqual(checkField([published('1.0.0', '2026-12-01'), next], icons), [
		'field.json, version next: only the first entry can wait as "next"',
	])
	assert.deepEqual(checkField([next, next], icons), [
		'field.json, version next: only the first entry can wait as "next"',
	])
	assert.deepEqual(checkField([{ ...next, date: '2026-12-01' }], icons), [
		'field.json, version next: "next" has no date',
	])
})

test('a store text at the maximum allowed fits in 500 characters', () => {
	const longest = Array.from({ length: MAX_LINES }, () =>
		line('é'.repeat(MAX_LINE_LENGTH), 'e'.repeat(MAX_LINE_LENGTH)),
	)
	const notes = [published('1.0.0', '2026-12-01', longest)]
	assert.deepEqual(checkField(notes, icons), [])
	for (const lang of ['fr', 'en']) {
		const text = storeText(notes, '1.0.0', lang)
		assert.ok([...text].length <= MAX_STORE_TEXT, `${lang}: ${[...text].length}`)
	}
})

test('store text has one bullet per line', () => {
	const notes = [published('1.0.0', '2026-12-01', [line(), line('Lisez l’aide', 'Read help')])]
	assert.equal(storeText(notes, '1.0.0', 'en'), '• Extend a solo outing\n• Read help')
	assert.throws(() => storeText(notes, '2.0.0', 'fr'), /no version 2.0.0/)
})

test('set field replaces "next" instead of adding a second one', () => {
	const once = setField([published('1.0.0', '2026-12-01')], { lines: [line()] })
	const twice = setField(once, { lines: [line('Lisez l’aide', 'Read help')] })
	assert.equal(twice.length, 2)
	assert.equal(twice[0].version, 'next')
	assert.equal(twice[0].lines[0].en, 'Read help')
})

test('set command replaces its week and keeps the order', () => {
	const notes = [week('2026-12-28'), week('2026-12-14')]
	const between = setCommand(notes, '2026-12-21', { lines: [line()] })
	assert.deepEqual(
		between.map((n) => n.week),
		['2026-12-28', '2026-12-21', '2026-12-14'],
	)
	const again = setCommand(between, '2026-12-21', { lines: [line('Lisez l’aide', 'Read help')] })
	assert.equal(again.length, 3)
	assert.equal(again[1].lines[0].en, 'Read help')
})

test('stamp names the waiting entry, and refuses without "next" or on a taken version', () => {
	const notes = [{ version: 'next', lines: [line()] }, published('1.0.0', '2026-12-01')]
	assert.deepEqual(stamp(notes, '1.1.0', '2026-12-02')[0], published('1.1.0', '2026-12-02'))
	assert.throws(() => stamp(notes.slice(1), '1.1.0', '2026-12-02'), /no "next" entry/)
	assert.throws(() => stamp(notes, '1.0.0', '2026-12-02'), /1.0.0 already exists/)
})

let dir
afterEach(() => {
	if (dir) rmSync(dir, { recursive: true, force: true })
	dir = undefined
})

function cli(args, input) {
	return spawnSync(process.execPath, [SCRIPT, ...args], {
		input,
		encoding: 'utf8',
		env: { ...process.env, RELEASE_NOTES_DIR: dir },
	})
}

function copyNotes() {
	dir = mkdtempSync(path.join(tmpdir(), 'release-notes-'))
	cpSync(NOTES_DIR, dir, { recursive: true })
	const files = { field: path.join(dir, 'field.json'), command: path.join(dir, 'command.json') }
	writeFileSync(files.field, `${JSON.stringify([published('1.0.0', '2026-12-01')], null, '\t')}\n`)
	return files
}

test('cli: set field twice the same day leaves one "next"', () => {
	const files = copyNotes()
	const note = JSON.stringify({ lines: [line()] })
	assert.equal(cli(['set', 'field'], note).status, 0)
	assert.equal(cli(['set', 'field'], note).status, 0)
	const notes = JSON.parse(readFileSync(files.field, 'utf8'))
	assert.deepEqual(
		notes.map((n) => n.version),
		['next', '1.0.0'],
	)
})

test('cli: set refuses a text outside the rules and writes nothing', () => {
	const files = copyNotes()
	const before = readFileSync(files.command, 'utf8')
	const bad = JSON.stringify({ lines: [line('a'.repeat(81))] })
	const result = cli(['set', 'command', '--week', '2026-12-28'], bad)
	assert.equal(result.status, 1)
	assert.match(result.stderr, /week 2026-12-28, line 1: "fr" is 81 characters/)
	assert.equal(readFileSync(files.command, 'utf8'), before)
})

test('cli: stamp fails without "next" and writes nothing', () => {
	const files = copyNotes()
	const before = readFileSync(files.field, 'utf8')
	const result = cli(['stamp', '1.1.0', '2026-12-02'])
	assert.equal(result.status, 1)
	assert.match(result.stderr, /no "next" entry/)
	assert.equal(readFileSync(files.field, 'utf8'), before)
})

test('cli: stamp then text gives the store text of the new version', () => {
	copyNotes()
	assert.equal(cli(['set', 'field'], JSON.stringify({ lines: [line()] })).status, 0)
	assert.equal(cli(['stamp', '1.1.0', '2026-12-02']).status, 0)
	const result = cli(['text', '1.1.0', '--lang', 'fr'])
	assert.equal(result.status, 0)
	assert.equal(result.stdout, '• Prolongez une sortie en solo\n')
})

test('both files are part of the public export', () => {
	const files = ['field.json', 'command.json', 'icons.json'].map(
		(file) => `packages/i18n/src/release-notes/${file}`,
	)
	// Same matching as the export: a scratch repository where only the ignore file applies.
	dir = mkdtempSync(path.join(tmpdir(), 'release-notes-export-'))
	spawnSync('git', ['init', '-q'], { cwd: dir })
	const ignore = `core.excludesFile=${path.join(REPO_ROOT, '.public-export-ignore')}`
	const result = spawnSync('git', ['-c', ignore, 'check-ignore', '--no-index', ...files], {
		cwd: dir,
		encoding: 'utf8',
	})
	// check-ignore exits 1 when no path is excluded.
	assert.equal(result.status, 1, result.stdout)
})
