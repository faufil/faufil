import { describe, expect, it } from 'vitest'

import {
	RELEASE_NOTE_ICONS,
	type ReleaseNoteIcon,
	commandReleaseNotes,
	fieldReleaseNotes,
	fieldReleaseNotesWithNext,
} from './release-notes'
import icons from './release-notes/icons.json'

describe('release notes', () => {
	it('types every icon of icons.json, and no other', () => {
		const typed: Record<ReleaseNoteIcon, true> = {
			'at-sign': true,
			bell: true,
			camera: true,
			'circle-help': true,
			eye: true,
			'file-up': true,
			layers: true,
			map: true,
			'map-pin': true,
			'message-square': true,
			navigation: true,
			radio: true,
			route: true,
			ruler: true,
			send: true,
			settings: true,
			siren: true,
			smartphone: true,
			user: true,
			'user-plus': true,
			users: true,
			'wifi-off': true,
			wrench: true,
		}
		expect(Object.keys(typed).sort()).toEqual([...icons].sort())
		expect(RELEASE_NOTE_ICONS).toEqual(icons)
	})

	it('leaves the waiting "next" entry out of the published App Terrain notes', () => {
		expect(fieldReleaseNotes.map((n) => n.version)).not.toContain('next')
		expect(fieldReleaseNotes.length).toBe(
			fieldReleaseNotesWithNext.filter((n) => n.version !== 'next').length,
		)
		expect(fieldReleaseNotes.every((n) => /^\d{4}-\d{2}-\d{2}$/.test(n.date))).toBe(true)
	})

	it('ships notes for both apps', () => {
		expect(fieldReleaseNotes.length).toBeGreaterThan(0)
		expect(commandReleaseNotes.length).toBeGreaterThan(0)
	})
})
