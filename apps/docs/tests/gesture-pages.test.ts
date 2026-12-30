import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { EN_DIR, FR_DIR } from '../scripts/heading-ids'
import { gestures, isGesturePage, longParagraphs } from './gesture-pages'
import { FEATURE_DIRS } from './page-plan'

// Modèle par gestes sur les vraies pages : toutes les pages de fonction y sont
// passées. Chaque geste montre une image ou une vidéo et un exemple.

// Des sujets voisins d'un geste, chacun sa carte pour que le sommaire les montre : ils n'ont
// pas d'image ni d'exemple à eux, celle du geste d'avant leur sert.
const SUBJECT_CARDS = new Set([
	'La liste sur un téléphone',
	"Ouvrir la fiche d'une personne",
	'La fiche sur un téléphone',
	'The list on a phone',
	"Open a person's sheet",
	'The sheet on a phone',
])

type Page = { path: string; lang: 'fr' | 'en'; source: string }

function pages(): Page[] {
	const out: Page[] = []
	for (const [lang, root] of [
		['fr', FR_DIR],
		['en', EN_DIR],
	] as const) {
		for (const dir of FEATURE_DIRS) {
			if (!existsSync(join(root, dir))) continue
			for (const name of readdirSync(join(root, dir)).filter((n) => /\.mdx?$/.test(n))) {
				const source = readFileSync(join(root, dir, name), 'utf8')
				out.push({ path: `${dir}/${name}`, lang, source })
			}
		}
	}
	return out
}

describe('modèle par gestes, lecture des pages', () => {
	const page = (body: string) =>
		`---\ngestes: true\n---\n# T\n\n## Côté coordination\n\n${body}\n\n## Sans réseau\n\ntexte\n`

	it('trouve les gestes, leur image et leur exemple, hors « Plus de détails »', () => {
		const source = page(
			[
				'### :icone[plus] Créer {#creer}',
				'[Une capture](/img/captures/fr/coordination/creer-un-moyen.webp)',
				'**Exemple.** Patrouille Archiane.',
				'### :icone[list] Lire',
				':::details',
				'[Une capture](/img/captures/fr/coordination/filtres.webp)',
				'**Exemple.** Caché.',
				':::',
			].join('\n\n'),
		)
		expect(gestures(source)).toEqual([
			{ title: 'Créer', media: true, example: true },
			{ title: 'Lire', media: false, example: false },
		])
	})

	it('signale un paragraphe de plus de 40 mots, sauf dans « Plus de détails »', () => {
		const long = Array.from({ length: 41 }, (_, i) => `mot${i}`).join(' ')
		expect(longParagraphs(page(long))).toEqual([long])
		expect(longParagraphs(page(`- ${long}`))).toEqual([long])
		expect(longParagraphs(page(`:::details\n\n${long}\n\n:::`))).toEqual([])
		expect(longParagraphs(page('Une phrase courte.\nSur deux lignes.'))).toEqual([])
	})
})

describe('modèle par gestes, sur les pages du site', () => {
	it('chaque geste a une image ou une vidéo, et un exemple', () => {
		for (const { path, lang, source } of pages()) {
			const missing = gestures(source)
				.filter((g) => !SUBJECT_CARDS.has(g.title) && (!g.media || !g.example))
				.map(
					(g) =>
						`${g.title} : ${g.media ? '' : 'sans image ni vidéo '}${g.example ? '' : 'sans exemple'}`,
				)
			expect({ path, lang, missing }).toEqual({ path, lang, missing: [] })
		}
	})

	it('lit bien les gestes de Moyens et équipes : dix à la coordination, quatre sur le terrain', () => {
		const source = readFileSync(join(FR_DIR, 'equipe/moyens-et-equipes.md'), 'utf8')
		expect(gestures(source).map((g) => g.title)).toEqual([
			'Créer les Moyens',
			'Affecter une personne',
			"En créer plusieurs d'un coup",
			'Lire la liste des Moyens',
			'La liste sur un téléphone',
			"Ouvrir la fiche d'un Moyen",
			"Ouvrir la fiche d'une personne",
			'La fiche sur un téléphone',
			'Retrouver un Moyen',
			'Voir une position estimée',
			'Voir son Moyen',
			'Choisir un Moyen',
			'Créer le sien',
			'Changer de Moyen',
		])
	})

	it('chaque page de fonction porte « gestes: true »', () => {
		for (const { path, source } of pages()) {
			expect({ path, gestes: isGesturePage(source) }).toEqual({ path, gestes: true })
		}
	})

	it('aucun paragraphe visible ne dépasse 40 mots, hors « Plus de détails »', () => {
		for (const { path, lang, source } of pages().filter((p) => isGesturePage(p.source))) {
			expect({ path, lang, long: longParagraphs(source) }).toEqual({ path, lang, long: [] })
		}
	})
})
