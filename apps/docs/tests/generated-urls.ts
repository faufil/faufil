import { join, relative, sep } from 'node:path'
import { OUTPUT_RELATIVE_PATH as RELEASE_NOTES_PATH } from '../scripts/generate-release-notes.mjs'

/** Pages written at build time, absent from a fresh checkout. */
export function generatedUrls(): string[] {
	const root = join(__dirname, '..')
	const file = relative(join(root, 'docs'), join(root, 'scripts', RELEASE_NOTES_PATH))
	return [
		`/${file
			.split(sep)
			.join('/')
			.replace(/\.mdx?$/, '')}`,
	]
}
