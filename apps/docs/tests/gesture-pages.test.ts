import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { EN_DIR, FR_DIR, anchors, headings } from '../scripts/heading-ids'
import { gestures, isGesturePage, longParagraphs } from './gesture-pages'
import { FEATURE_DIRS } from './page-plan'

// Modèle par gestes sur les vraies pages : toutes les pages de fonction y sont
// passées. Chaque geste montre une image ou une vidéo et un exemple.

// Les ancres de Moyens et équipes avant le modèle par gestes : des pages, des vidéos et l'App
// Coordination y renvoient.
const OLD_ANCHORS = [
	'à-quoi-ça-sert',
	'activer',
	'côté-coordination',
	'créer-les-moyens-et-les-équipes',
	'reprendre-les-moyens-dune-opération-précédente',
	'importer-des-moyens-depuis-un-fichier',
	'affecter-les-personnes',
	'la-carte-dun-moyen',
	'filtrer-les-moyens',
	'affichage-compact',
	'suivre-le-dernier-contact',
	'voir-la-position-estimée',
	'être-prévenu-dun-changement-de-moyen',
	'côté-terrain',
	'voir-son-affectation',
	'choisir-son-premier-moyen',
	'créer-son-moyen',
	'changer-de-moyen',
	'sans-réseau',
	'limites-et-problèmes-fréquents',
]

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
				.filter((g) => !g.media || !g.example)
				.map(
					(g) =>
						`${g.title} : ${g.media ? '' : 'sans image ni vidéo '}${g.example ? '' : 'sans exemple'}`,
				)
			expect({ path, lang, missing }).toEqual({ path, lang, missing: [] })
		}
	})

	it('lit bien les gestes de Moyens et équipes : sept à la coordination, quatre sur le terrain', () => {
		const source = readFileSync(join(FR_DIR, 'equipe/moyens-et-equipes.md'), 'utf8')
		expect(gestures(source).map((g) => g.title)).toEqual([
			'Créer les Moyens',
			'Affecter une personne',
			"En créer plusieurs d'un coup",
			'Lire la liste des Moyens',
			"Ouvrir la fiche d'un Moyen",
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

	it('Moyens et équipes garde toutes ses anciennes ancres, en français et en anglais', () => {
		for (const root of [FR_DIR, EN_DIR]) {
			const found = anchors(
				headings(readFileSync(join(root, 'equipe/moyens-et-equipes.md'), 'utf8')),
			)
			expect(OLD_ANCHORS.filter((id) => !found.includes(id))).toEqual([])
		}
	})
})
