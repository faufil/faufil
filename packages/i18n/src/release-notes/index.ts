// Short release notes of both apps, shown at start-up, sent to the stores and listed in the
// docs. Written by hand next to the full release notes, never derived from them.
// `scripts/release-notes.mjs check` holds the rules (4 lines of 80 characters at most,
// both languages, known icons, newest first) and is the only writer.

import command from './command.json'
import field from './field.json'
import icons from './icons.json'

export type ReleaseNoteIcon =
	| 'at-sign'
	| 'bell'
	| 'camera'
	| 'circle-help'
	| 'eye'
	| 'file-up'
	| 'layers'
	| 'map'
	| 'map-pin'
	| 'message-square'
	| 'navigation'
	| 'radio'
	| 'route'
	| 'ruler'
	| 'send'
	| 'settings'
	| 'siren'
	| 'smartphone'
	| 'user'
	| 'user-plus'
	| 'users'
	| 'wifi-off'
	| 'wrench'

/** Lucide names both apps can draw, in the order of `icons.json`. */
export const RELEASE_NOTE_ICONS = icons as readonly ReleaseNoteIcon[]

export interface ReleaseNoteLine {
	icon: ReleaseNoteIcon
	fr: string
	en: string
}

/** App Terrain: one note per published version, newest first. */
export interface FieldReleaseNote {
	version: string
	/** Publication day, `YYYY-MM-DD`. */
	date: string
	lines: ReleaseNoteLine[]
}

/** App Coordination: one note per week at most, newest first. */
export interface CommandReleaseNote {
	/** Monday of the week, `YYYY-MM-DD`. */
	week: string
	lines: ReleaseNoteLine[]
}

/** Version of the entry that waits for the next App Terrain release. */
export const NEXT_FIELD_VERSION = 'next'

interface StoredFieldNote {
	version: string
	date?: string
	lines: ReleaseNoteLine[]
}

/** Every entry of `field.json`, the waiting `next` one included. */
export const fieldReleaseNotesWithNext = field as StoredFieldNote[]

/** Published App Terrain notes. The apps and the docs never show `next`. */
export const fieldReleaseNotes: FieldReleaseNote[] = fieldReleaseNotesWithNext.filter(
	(note): note is FieldReleaseNote => note.version !== NEXT_FIELD_VERSION,
)

export const commandReleaseNotes = command as CommandReleaseNote[]
