// Pastilles de l'en-tête d'une page : le champ `pastilles` du fichier, valeurs connues
// seulement, écrites en français dans les deux langues. Le thème les affiche à droite du fil
// d'Ariane, sous le titre sur téléphone. Une pastille `title` suit le titre (pastille-places.ts).

export type Pastille = {
	/** Clé de traduction (`faufil.pastille.<id>`). */
	id: string
	/** Texte anglais par défaut ; le français est dans `i18n/fr/code.json`. */
	en: string
	icon: string
	tone: 'plain' | 'amber' | 'green' | 'blue'
	/** `title` : à côté du titre et sur la carte de la page ; `bar` par défaut. */
	place?: 'bar' | 'title'
	/** Phrase sous l'en-tête de la page, en anglais (`faufil.pastille.<id>.note`). */
	note?: string
}

export const PASTILLES: Record<string, Pastille> = {
	'App Terrain': { id: 'app-terrain', en: 'Field App', icon: 'smartphone', tone: 'plain' },
	'App Coordination': {
		id: 'app-coordination',
		en: 'Faufil Coordination',
		icon: 'monitor',
		tone: 'plain',
	},
	'Admin et Éditeur': { id: 'admin', en: 'Admin and Editor', icon: 'shield-check', tone: 'plain' },
	'Marche sans réseau': {
		id: 'sans-reseau',
		en: 'Works without a network',
		icon: 'wifi-off',
		tone: 'green',
	},
	'Part au retour du réseau': {
		id: 'retour-reseau',
		en: 'Sent when the network is back',
		icon: 'wifi-off',
		tone: 'amber',
	},
	'Auto-hébergement': {
		id: 'auto-hebergement',
		en: 'Self-hosted',
		icon: 'server',
		tone: 'blue',
		place: 'title',
		note: 'This page is only for people who host Faufil on their own server.',
	},
}

/** Vérifie une valeur de pastille. Lève une erreur sur une valeur inconnue. */
export function checkPastille(value: unknown, where: string): string {
	if (typeof value !== 'string' || !PASTILLES[value]) {
		throw new Error(
			`${where} : pastille inconnue « ${String(value)} ». Valeurs connues : ${Object.keys(PASTILLES).join(', ')}`,
		)
	}
	return value
}

/** Lit `pastilles: [A, B]` (liste YAML sur une ligne). Lève une erreur sur une valeur inconnue. */
export function parsePastilles(value: unknown, where: string): string[] {
	if (value === undefined || value === null) return []
	const list = Array.isArray(value) ? value : [value]
	return list.map((item) => checkPastille(item, where))
}
