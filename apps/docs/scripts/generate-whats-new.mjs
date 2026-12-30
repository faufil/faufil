#!/usr/bin/env node
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

// Page Nouveautés, en français et en anglais, écrite avant chaque `start`/`build` depuis les
// nouveautés courtes des deux apps. Les pages produites ne sont pas commitées : on modifie les
// fichiers de `packages/i18n/src/release-notes/`, jamais elles. Un fichier absent ou invalide
// arrête la construction. L'entrée `next` (version pas encore publiée) n'est jamais montrée.

export const SOURCE_DIR = '../../../packages/i18n/src/release-notes'
export const OUTPUTS = {
	fr: '../docs/ressources/nouveautes.mdx',
	en: '../i18n/en/docusaurus-plugin-content-docs/current/ressources/nouveautes.mdx',
}
export const NEXT_VERSION = 'next'

const TEXT = {
	fr: {
		title: 'Nouveautés',
		description: 'Ce qui change dans les deux apps.',
		share:
			"Les nouveautés de l'App Terrain, version par version, et de l'App Coordination, semaine par semaine.",
		field: 'App Terrain',
		command: 'App Coordination',
		week: (day) => `Semaine du ${day}`,
		full: 'Lire les notes de version complètes',
	},
	en: {
		title: "What's new",
		description: 'What changes in both apps.',
		share:
			"What's new in the Field App, release by release, and in Faufil Coordination, week by week.",
		field: 'Field App',
		command: 'Faufil Coordination',
		week: (day) => `Week of ${day}`,
		full: 'Read the full release notes',
	},
}

const DAY = /^\d{4}-\d{2}-\d{2}$/
const VERSION = /^\d+\.\d+\.\d+$/

function fail(file, index, problem) {
	throw new Error(`release-notes/${file}, entrée ${index + 1} : ${problem}`)
}

function checkDay(file, index, value, key) {
	if (typeof value !== 'string' || !DAY.test(value) || Number.isNaN(Date.parse(value)))
		fail(file, index, `« ${key} » doit être une date AAAA-MM-JJ`)
}

function checkLines(file, index, lines, icons) {
	if (!Array.isArray(lines) || lines.length === 0) fail(file, index, 'aucune ligne')
	for (const line of lines) {
		if (!icons.includes(line?.icon)) fail(file, index, `icône inconnue : ${line?.icon}`)
		for (const lang of ['fr', 'en'])
			if (typeof line[lang] !== 'string' || !line[lang].trim())
				fail(file, index, `texte ${lang} vide`)
	}
}

/** Lit et vérifie les trois fichiers ; renvoie les nouveautés publiées, `next` retirée. */
export function parseReleaseNotes({ field, command, icons }) {
	const iconList = JSON.parse(icons)
	const fieldNotes = JSON.parse(field)
	const commandNotes = JSON.parse(command)
	if (!Array.isArray(iconList) || !Array.isArray(fieldNotes) || !Array.isArray(commandNotes))
		throw new Error('release-notes : chaque fichier doit contenir une liste')
	fieldNotes.forEach((note, i) => {
		if (note?.version === NEXT_VERSION) return checkLines('field.json', i, note.lines, iconList)
		if (typeof note?.version !== 'string' || !VERSION.test(note.version))
			fail('field.json', i, `version invalide : ${note?.version}`)
		checkDay('field.json', i, note.date, 'date')
		checkLines('field.json', i, note.lines, iconList)
	})
	commandNotes.forEach((note, i) => {
		checkDay('command.json', i, note?.week, 'week')
		checkLines('command.json', i, note.lines, iconList)
	})
	return {
		field: fieldNotes.filter((note) => note.version !== NEXT_VERSION),
		command: commandNotes,
	}
}

/** `1.65.0` s'affiche `1.65` ; un correctif garde son troisième chiffre. */
export function shortVersion(version) {
	return version.replace(/\.0$/, '')
}

function longDate(day, locale) {
	return new Intl.DateTimeFormat(locale, { dateStyle: 'long', timeZone: 'UTC' }).format(
		new Date(`${day}T00:00:00Z`),
	)
}

function release(lang, title, date, lines) {
	const attrs = `title=${JSON.stringify(title)}${date ? ` date=${JSON.stringify(date)}` : ''}`
	const items = lines.map(
		(line) =>
			`<WhatsNewLine icon=${JSON.stringify(line.icon)}>{${JSON.stringify(line[lang])}}</WhatsNewLine>`,
	)
	return [`<WhatsNewRelease ${attrs}>`, ...items, '</WhatsNewRelease>'].join('\n')
}

/** La page d'une langue, en MDX. */
export function whatsNewPage(lang, { field, command }) {
	const t = TEXT[lang]
	const fieldReleases = field.map((note) =>
		release(lang, shortVersion(note.version), longDate(note.date, lang), note.lines),
	)
	const commandReleases = command.map((note) =>
		release(lang, t.week(longDate(note.week, lang)), undefined, note.lines),
	)
	return `---
title: ${t.title}
icon: megaphone
description: ${t.description}
share_description: ${JSON.stringify(t.share)}
hide_table_of_contents: true
---

import { WhatsNewLine, WhatsNewRelease } from '@site/src/components/WhatsNew'

# ${t.title}

<div className="whats-new">
<JourneyTabs>
<JourneyTab id="app-terrain" label=${JSON.stringify(t.field)}>

${fieldReleases.join('\n\n')}

</JourneyTab>
<JourneyTab id="app-coordination" label=${JSON.stringify(t.command)}>

${commandReleases.join('\n\n')}

</JourneyTab>
</JourneyTabs>
</div>

<div className="whats-new-full">

[${t.full}](/ressources/notes-de-version)

</div>
`
}

function main() {
	const scriptDir = dirname(fileURLToPath(import.meta.url))
	const read = (name) => readFileSync(resolve(scriptDir, SOURCE_DIR, `${name}.json`), 'utf-8')
	const notes = parseReleaseNotes({
		field: read('field'),
		command: read('command'),
		icons: read('icons'),
	})
	for (const [lang, output] of Object.entries(OUTPUTS)) {
		const path = resolve(scriptDir, output)
		mkdirSync(dirname(path), { recursive: true })
		writeFileSync(path, whatsNewPage(lang, notes))
	}
}

if (import.meta.url === `file://${process.argv[1]}`) {
	main()
}
