import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import { generatedUrls } from './generated-urls'

export const DOCS_ROOT = join(__dirname, '..')

function files(dir: string, pattern: RegExp): string[] {
	if (!existsSync(dir)) return []
	return readdirSync(dir).flatMap((name) => {
		const path = join(dir, name)
		if (name.startsWith('_')) return [] // Docusaurus ignores `_` files and folders
		if (statSync(path).isDirectory()) return files(path, pattern)
		return pattern.test(name) ? [path] : []
	})
}

function toUrl(path: string): string {
	return `/${path.split(sep).join('/')}`.replace(/\/index$/, '').replace(/^$/, '/')
}

/** Addresses served from `docs/`: the front matter `slug`, else the file path. */
function docUrls(): string[] {
	const docs = join(DOCS_ROOT, 'docs')
	return files(docs, /\.mdx?$/).map((file) => {
		const slug = readFileSync(file, 'utf8').match(
			/^---\n[\s\S]*?^slug:\s*(\S+)\s*$[\s\S]*?\n---/m,
		)?.[1]
		return slug ?? toUrl(relative(docs, file).replace(/\.mdx?$/, ''))
	})
}

/** Addresses served from `src/pages/`. */
function pageUrls(): string[] {
	const pages = join(DOCS_ROOT, 'src', 'pages')
	return files(pages, /\.(tsx|jsx|mdx?)$/).map((file) =>
		toUrl(relative(pages, file).replace(/\.\w+$/, '')),
	)
}

/** Every address the site serves, French side (the English side mirrors it, locale-parity.test.ts). */
export function servedUrls(): string[] {
	return [...new Set([...docUrls(), ...pageUrls(), ...generatedUrls()])]
}
