import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { EN_DIR, FR_DIR, visiblePages } from '../scripts/heading-ids'

// Le produit s'appelle Faufil. L'ancien nom ne reste que dans des noms techniques
// (`navis_*`, `@faufil/*`, `NAVIS_*`), dans les blocs de code, que ce test laisse passer, et dans
// les notes de version, qui racontent le renommage et que `visiblePages` écarte.

const OLD_NAME = /(?<![@\w])navis(?!\w)/gi

/** Lignes du texte lu qui citent encore « Navis », hors blocs et extraits de code. */
function navisMentions(source: string): string[] {
	let fenced = false
	const out: string[] = []
	for (const line of source.split('\n')) {
		if (/^\s*(```|~~~)/.test(line)) {
			fenced = !fenced
			continue
		}
		if (fenced) continue
		if (line.replace(/`[^`]*`/g, '').match(OLD_NAME)) out.push(line.trim())
	}
	return out
}

describe('nom du produit', () => {
	it('repère « Navis » dans le texte, quelle que soit la casse', () => {
		expect(navisMentions('Navis ne contacte pas les secours.')).toHaveLength(1)
		expect(navisMentions('Installer navis sur le téléphone')).toHaveLength(1)
	})

	it('laisse passer les noms techniques et le code', () => {
		const source = [
			'Les attributs `navis_couleur` et navis_nom.',
			'Le paquet @faufil/docs et la variable NAVIS_API_URL.',
			'```',
			'claude mcp add navis https://api.exemple.org/mcp',
			'```',
		].join('\n')
		expect(navisMentions(source)).toEqual([])
	})

	it('aucune page visible ne dit « Navis », en français comme en anglais', () => {
		const found = visiblePages().flatMap((page) =>
			[join(FR_DIR, page), join(EN_DIR, page)]
				.filter((path) => existsSync(path))
				.flatMap((path) =>
					navisMentions(readFileSync(path, 'utf8')).map((line) => `${path}: ${line}`),
				),
		)
		expect(found).toEqual([])
	})
})
