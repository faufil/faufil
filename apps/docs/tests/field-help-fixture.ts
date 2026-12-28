import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { buildHelpContent } from '../scripts/field-help.mjs'

// Pages d'aide écrites dans un dossier temporaire, pour les tests de scripts/field-help.mjs.

export type Span = { text: string; bold?: boolean; href?: string; page?: string }
export type Block = {
	type: string
	spans?: Span[]
	items?: Block[][]
	blocks?: Block[]
	tone?: string
	title?: string
}
export type Page = {
	id: string
	rubric: string
	sections: { title: string; kind?: string; blocks: Block[] }[]
	related: string[]
}

export const ICONS = new Set(['life-buoy', 'wrench'])

export function fixture(files: Record<string, string>) {
	const root = mkdtempSync(join(tmpdir(), 'field-help-'))
	for (const [path, source] of Object.entries(files)) {
		const file = join(root, path)
		mkdirSync(dirname(file), { recursive: true })
		writeFileSync(file, source)
	}
	return { fr: join(root, 'fr'), en: join(root, 'en') }
}

export const page = (body: string, meta = 'icon: life-buoy\ndescription: Résumé.') =>
	`---\ntitle: SOS\napp: true\n${meta}\n---\n\n# SOS\n\n${body}\n`

export function build(frBody: string, extra: Record<string, string> = {}): Page[] {
	const sources = fixture({ 'fr/securite/sos.md': frBody, 'en/securite/sos.md': frBody, ...extra })
	return buildHelpContent({ sources, icons: ICONS }).fr
}
