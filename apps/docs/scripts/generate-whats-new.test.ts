import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { ICONS } from '../src/icons/lucide'
import { parseReleaseNotes, shortVersion, whatsNewPage } from './generate-whats-new.mjs'

const SOURCE = join(__dirname, '../../../packages/i18n/src/release-notes')
const realIcons = readFileSync(join(SOURCE, 'icons.json'), 'utf8')

const line = (icon: string, fr = 'Joignez un lieu', en = 'Attach a place') => ({ icon, fr, en })
const files = (field: unknown, command: unknown = []) => ({
	field: JSON.stringify(field),
	command: JSON.stringify(command),
	icons: JSON.stringify(['map-pin', 'wrench']),
})

const sample = files(
	[
		{ version: 'next', lines: [line('map-pin', 'Pas encore publiée', 'Not yet out')] },
		{
			version: '1.65.0',
			date: '2026-12-29',
			lines: [line('map-pin'), line('wrench', 'Corrigé : {a}')],
		},
	],
	[{ week: '2026-12-28', lines: [line('map-pin', 'Mesurez', 'Measure')] }],
)

describe('parseReleaseNotes', () => {
	it('keeps every published entry and drops `next`', () => {
		const notes = parseReleaseNotes(sample)
		expect(notes.field.map((n: { version: string }) => n.version)).toEqual(['1.65.0'])
		expect(notes.command).toHaveLength(1)
	})

	it.each([
		['invalid JSON', { ...files([]), field: '{' }],
		['a file that is not a list', { ...files([]), command: '{}' }],
		['an unknown icon', files([{ version: '1.0.0', date: '2026-12-29', lines: [line('bell')] }])],
		['a missing date', files([{ version: '1.0.0', lines: [line('map-pin')] }])],
		['a bad version', files([{ version: 'v1', date: '2026-12-29', lines: [line('map-pin')] }])],
		['no lines', files([{ version: '1.0.0', date: '2026-12-29', lines: [] }])],
		[
			'an empty English text',
			files([{ version: '1.0.0', date: '2026-12-29', lines: [line('map-pin', 'x', ' ')] }]),
		],
		['a bad week', files([], [{ week: '28/12', lines: [line('map-pin')] }])],
	])('refuses %s', (_, input) => {
		expect(() => parseReleaseNotes(input)).toThrow()
	})

	it('accepts the real files', () => {
		const read = (name: string) => readFileSync(join(SOURCE, `${name}.json`), 'utf8')
		expect(() =>
			parseReleaseNotes({ field: read('field'), command: read('command'), icons: realIcons }),
		).not.toThrow()
	})
})

describe('whatsNewPage', () => {
	const notes = parseReleaseNotes(sample)
	const fr = whatsNewPage('fr', notes)
	const en = whatsNewPage('en', notes)

	it('has the page header of every other page, with no mention of how it is made', () => {
		expect(fr).toMatch(/^---\ntitle: Nouveautés\nicon: megaphone\ndescription: \S/)
		expect(en).toMatch(/^---\ntitle: What's new\nicon: megaphone\ndescription: \S/)
		for (const page of [fr, en]) {
			expect(page).toContain('share_description: ')
			expect(page).not.toMatch(/release-notes|généré|generated/i)
		}
	})

	it('has one tab per app, the same anchors in both languages', () => {
		for (const page of [fr, en]) {
			expect(page).toContain('<JourneyTab id="app-terrain"')
			expect(page).toContain('<JourneyTab id="app-coordination"')
		}
		expect(fr).toContain('label="App Terrain"')
		expect(en).toContain('label="Field App"')
	})

	it('shows the short version, the day, and the week in each language', () => {
		expect(fr).toContain('title="1.65" date="29 décembre 2026"')
		expect(en).toContain('title="1.65" date="December 29, 2026"')
		expect(fr).toContain('title="Semaine du 28 décembre 2026"')
		expect(en).toContain('title="Week of December 28, 2026"')
	})

	it('never publishes `next`, and writes each text as a string MDX cannot read as code', () => {
		expect(fr).not.toContain('Pas encore publiée')
		expect(en).not.toContain('Not yet out')
		expect(fr).toContain('{"Corrigé : {a}"}')
	})

	it('links to the full release notes', () => {
		expect(fr).toContain('[Lire les notes de version complètes](/ressources/notes-de-version)')
		expect(en).toContain('[Read the full release notes](/ressources/notes-de-version)')
	})
})

describe('shortVersion', () => {
	it('drops a zero patch number only', () => {
		expect(shortVersion('1.65.0')).toBe('1.65')
		expect(shortVersion('1.65.2')).toBe('1.65.2')
		expect(shortVersion('2.0.0')).toBe('2.0')
	})
})

it('every short release note icon is drawn by the site', () => {
	expect((JSON.parse(realIcons) as string[]).filter((name) => !ICONS[name])).toEqual([])
})
