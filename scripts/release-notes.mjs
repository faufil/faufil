#!/usr/bin/env node
// Short release notes of both apps: packages/i18n/src/release-notes/field.json (App Terrain, one
// note per published version) and command.json (App Coordination, one note per week). This
// script is the only writer of the two files, and it refuses a text outside the rules without
// writing anything.
//
//   node scripts/release-notes.mjs check
//   node scripts/release-notes.mjs set field < note.json
//   node scripts/release-notes.mjs set command --week <monday> < note.json
//   node scripts/release-notes.mjs stamp <version> <date>
//   node scripts/release-notes.mjs text <version> --lang fr|en
//
// `set` reads `{ "lines": [{ "icon": "bell", "fr": "…", "en": "…" }] }` on standard input. For
// App Terrain it replaces the `next` entry, the text of the coming version; for App Coordination
// it replaces the entry of that week. `stamp` gives the `next` entry its version and date.
// `text` prints the store text of a version, one "•" bullet per line.

import { readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
// RELEASE_NOTES_DIR points the tests at a throwaway copy.
const NOTES_DIR =
	process.env.RELEASE_NOTES_DIR ?? path.join(REPO_ROOT, 'packages/i18n/src/release-notes')

export const FILES = { field: 'field.json', command: 'command.json' }
export const MAX_LINES = 4
export const MAX_LINE_LENGTH = 80
export const MAX_STORE_TEXT = 500
export const LANGS = ['fr', 'en']
export const NEXT = 'next'
const EM_DASH = '—'
const LINE_KEYS = ['icon', ...LANGS]
const VERSION = /^(\d+)\.(\d+)\.(\d+)$/
const DAY = /^\d{4}-\d{2}-\d{2}$/

export function readIcons(dir = NOTES_DIR) {
	return JSON.parse(readFileSync(path.join(dir, 'icons.json'), 'utf8'))
}

export function readNotes(app, dir = NOTES_DIR) {
	return JSON.parse(readFileSync(path.join(dir, FILES[app]), 'utf8'))
}

function writeNotes(app, notes, dir = NOTES_DIR) {
	writeFileSync(path.join(dir, FILES[app]), `${JSON.stringify(notes, null, '\t')}\n`)
}

function length(text) {
	return [...text].length
}

function isDay(value) {
	if (typeof value !== 'string' || !DAY.test(value)) return false
	const date = new Date(`${value}T00:00:00Z`)
	return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value)
}

function isMonday(value) {
	return isDay(value) && new Date(`${value}T00:00:00Z`).getUTCDay() === 1
}

function unknownKeys(object, allowed) {
	return Object.keys(object).filter((key) => !allowed.includes(key))
}

function checkText(where, lang, text) {
	if (typeof text !== 'string' || text.trim() === '') return [`${where}: "${lang}" text missing`]
	const errors = []
	if (length(text) > MAX_LINE_LENGTH) {
		errors.push(`${where}: "${lang}" is ${length(text)} characters (max ${MAX_LINE_LENGTH})`)
	}
	if (text.includes(EM_DASH)) errors.push(`${where}: "${lang}" uses an em dash`)
	return errors
}

function checkLine(where, line, icons) {
	if (line === null || typeof line !== 'object') return [`${where}: not an object`]
	const errors = unknownKeys(line, LINE_KEYS).map((key) => `${where}: unknown key "${key}"`)
	if (!icons.includes(line.icon)) errors.push(`${where}: unknown icon "${line.icon}"`)
	for (const lang of LANGS) errors.push(...checkText(where, lang, line[lang]))
	return errors
}

/** Rules every note shares: 1 to 4 lines, both languages, known icons, no em dash. */
export function checkLines(label, lines, icons) {
	if (!Array.isArray(lines) || lines.length === 0) return [`${label}: no lines`]
	const errors = []
	if (lines.length > MAX_LINES) {
		errors.push(`${label}: ${lines.length} lines (max ${MAX_LINES})`)
	}
	lines.forEach((line, i) => errors.push(...checkLine(`${label}, line ${i + 1}`, line, icons)))
	return errors
}

function compareVersions(a, b) {
	const [, ...x] = VERSION.exec(a).map(Number)
	const [, ...y] = VERSION.exec(b).map(Number)
	for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] - y[i]
	return 0
}

function checkFieldEntry(note, index, icons) {
	const label = `${FILES.field}, version ${note.version}`
	const errors = unknownKeys(note, ['version', 'date', 'lines']).map(
		(key) => `${label}: unknown key "${key}"`,
	)
	if (note.version === NEXT) {
		if (index !== 0) errors.push(`${label}: only the first entry can wait as "${NEXT}"`)
		if (note.date !== undefined) errors.push(`${label}: "${NEXT}" has no date`)
	} else {
		if (!VERSION.test(note.version ?? '')) errors.push(`${label}: version is not x.y.z`)
		if (!isDay(note.date)) errors.push(`${label}: date is not YYYY-MM-DD`)
	}
	return [...errors, ...checkLines(label, note.lines, icons)]
}

function checkFieldOrder(published) {
	const errors = []
	const seen = new Set()
	published.forEach((note, i) => {
		const label = `${FILES.field}, version ${note.version}`
		if (seen.has(note.version)) errors.push(`${label}: version appears twice`)
		seen.add(note.version)
		const newer = published[i - 1]
		if (newer && compareVersions(newer.version, note.version) <= 0) {
			errors.push(`${label}: must come after ${newer.version}, not before (newest first)`)
		} else if (newer && newer.date < note.date) {
			errors.push(`${label}: dated after ${newer.version}, which is newer`)
		}
	})
	return errors
}

/** App Terrain notes: newest version first, at most one `next` entry, on top. */
export function checkField(notes, icons) {
	if (!Array.isArray(notes)) return [`${FILES.field}: not a list`]
	const errors = notes.flatMap((note, i) => checkFieldEntry(note, i, icons))
	if (errors.length > 0) return errors
	return checkFieldOrder(notes.filter((note) => note.version !== NEXT))
}

function checkCommandEntry(note, icons) {
	const label = `${FILES.command}, week ${note.week}`
	const errors = unknownKeys(note, ['week', 'lines']).map((key) => `${label}: unknown key "${key}"`)
	if (!isMonday(note.week)) errors.push(`${label}: a week starts on a Monday (YYYY-MM-DD)`)
	return [...errors, ...checkLines(label, note.lines, icons)]
}

/** App Coordination notes: one per week, newest first, each week on its Monday. */
export function checkCommand(notes, icons) {
	if (!Array.isArray(notes)) return [`${FILES.command}: not a list`]
	const errors = notes.flatMap((note) => checkCommandEntry(note, icons))
	notes.forEach((note, i) => {
		const newer = notes[i - 1]
		if (!newer) return
		const label = `${FILES.command}, week ${note.week}`
		if (newer.week === note.week) errors.push(`${label}: week appears twice`)
		else if (newer.week < note.week) errors.push(`${label}: must come before ${newer.week}`)
	})
	return errors
}

function linesOf(input) {
	return Array.isArray(input) ? input : input?.lines
}

/** Replaces the `next` entry, or adds it on top. */
export function setField(notes, input) {
	const rest = notes[0]?.version === NEXT ? notes.slice(1) : notes
	return [{ version: NEXT, lines: linesOf(input) }, ...rest]
}

/** Replaces the entry of `week`, or adds it in its place. */
export function setCommand(notes, week, input) {
	const rest = notes.filter((note) => note.week !== week)
	const entry = { week, lines: linesOf(input) }
	const at = rest.findIndex((note) => note.week < week)
	return at === -1 ? [...rest, entry] : [...rest.slice(0, at), entry, ...rest.slice(at)]
}

/** Gives the `next` entry its version and date. Throws when there is none or the version exists. */
export function stamp(notes, version, date) {
	if (notes[0]?.version !== NEXT) throw new Error(`${FILES.field}: no "${NEXT}" entry to stamp`)
	if (notes.some((note) => note.version === version)) {
		throw new Error(`${FILES.field}: version ${version} already exists`)
	}
	return [{ version, date, lines: notes[0].lines }, ...notes.slice(1)]
}

/** Store text of a version, one bullet per line. */
export function storeText(notes, version, lang) {
	if (!LANGS.includes(lang)) throw new Error(`unknown language "${lang}" (fr or en)`)
	const note = notes.find((entry) => entry.version === version)
	if (!note) throw new Error(`${FILES.field}: no version ${version}`)
	const text = note.lines.map((line) => `• ${line[lang]}`).join('\n')
	if (length(text) > MAX_STORE_TEXT) {
		throw new Error(
			`${FILES.field}, version ${version}: store text over ${MAX_STORE_TEXT} characters`,
		)
	}
	return text
}

export function checkAll(dir = NOTES_DIR) {
	const icons = readIcons(dir)
	return [
		...checkField(readNotes('field', dir), icons),
		...checkCommand(readNotes('command', dir), icons),
	]
}

function option(args, name) {
	const at = args.indexOf(name)
	return at === -1 ? undefined : args[at + 1]
}

function fail(errors) {
	for (const error of [errors].flat()) console.error(error)
	process.exit(1)
}

/** Writes `notes` only when the result passes `check`. */
function save(app, notes, dir = NOTES_DIR) {
	const icons = readIcons(dir)
	const errors = app === 'field' ? checkField(notes, icons) : checkCommand(notes, icons)
	if (errors.length > 0) fail(errors)
	writeNotes(app, notes, dir)
}

function runSet(args) {
	const app = args[0]
	if (app !== 'field' && app !== 'command') fail('usage: set field | set command --week <monday>')
	const week = option(args, '--week')
	if (app === 'command' && !isMonday(week)) {
		fail(`--week ${week}: a week starts on a Monday (YYYY-MM-DD)`)
	}
	const input = JSON.parse(readFileSync(0, 'utf8'))
	if (app === 'field') return save('field', setField(readNotes('field'), input))
	save('command', setCommand(readNotes('command'), week, input))
}

function run([command, ...args]) {
	try {
		if (command === 'check') {
			const errors = checkAll()
			if (errors.length > 0) fail(errors)
			return console.log('Release notes follow the rules.')
		}
		if (command === 'set') return runSet(args)
		if (command === 'stamp') return save('field', stamp(readNotes('field'), args[0], args[1]))
		if (command === 'text') {
			return console.log(storeText(readNotes('field'), args[0], option(args, '--lang')))
		}
		fail(
			'usage: check | set field | set command --week <monday> | stamp <version> <date> | text <version> --lang fr|en',
		)
	} catch (error) {
		fail(error.message)
	}
}

if (process.argv[1] === fileURLToPath(import.meta.url)) run(process.argv.slice(2))
