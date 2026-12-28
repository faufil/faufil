import { describe, expect, it } from 'vitest'
import { ICONS } from '../src/icons/lucide'
import {
	OUTPUT_RELATIVE_PATH,
	SOURCE_RELATIVE_PATH,
	generateReleaseNotesMarkdown,
} from './generate-release-notes.mjs'

describe('generateReleaseNotesMarkdown', () => {
	const source = `# Release notes

## 2026-09-10

Navis PC: a notable change, in version 1.51.0.
`

	it('produces the public page frontmatter with no mention of how the page is made', () => {
		const result = generateReleaseNotesMarkdown(source)

		expect(result).toContain('sidebar_position: 4')
		expect(result).toContain('title: Release notes')
		expect(result).toContain('description: ')
		expect(result).toMatch(/^icon: (\S+)$/m)
		expect(ICONS[result.match(/^icon: (\S+)$/m)?.[1] ?? '']).toBeDefined()
		expect(result).not.toContain('docs/changelog/user.md')
		expect(result).not.toContain('générée')
		expect(result).not.toContain('generated')
		expect(result).not.toContain('compétence')
		expect(result).not.toContain('skill')
		expect(result).not.toContain(':::info')
	})

	it('keeps the source file own H1 instead of stripping and re-adding it', () => {
		const result = generateReleaseNotesMarkdown(source)

		expect(result).toContain('# Release notes')
	})

	it('preserves the dated grouping and inline mentions verbatim', () => {
		const result = generateReleaseNotesMarkdown(source)

		expect(result).toContain('## 2026-09-10')
		expect(result).toContain('Navis PC: a notable change, in version 1.51.0.')
	})
})

describe('source path (dev.md must never be published)', () => {
	it('is hardcoded to the public user-facing changelog, never the internal engineering one', () => {
		expect(SOURCE_RELATIVE_PATH).toMatch(/\/user\.md$/)
		expect(SOURCE_RELATIVE_PATH).not.toContain('dev.md')
	})

	it('writes to the existing public page path, so the URL never changes', () => {
		expect(OUTPUT_RELATIVE_PATH).toMatch(/ressources\/notes-de-version\.md$/)
	})
})
