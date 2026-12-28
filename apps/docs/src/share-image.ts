// Image d'aperçu des liens partagés, copiée telle quelle depuis
// docs/design-refs/1985-apercus-partage/documentation-1200x630.jpg, avec ses dimensions et un
// texte alternatif dans la langue construite. Le titre du site, « Faufil », sert de suffixe à
// chaque titre de page (« Envoyer un SOS | Faufil »), le même dans les deux langues.

const SHARE_IMAGE_ALT = {
	fr: 'Faufil, Documentation, à côté de la carte d’une opération avec ses moyens, ses points d’intérêt et ses zones.',
	en: 'Faufil, Documentation, next to an Operation map with its Assets, points of interest and zones.',
} as const

type MetaTag = { property: string; content: string } | { name: string; content: string }

/** `image` et `metadata` du `themeConfig` pour la langue construite (anglais, sinon français). */
export function shareImage(locale: string | undefined): { image: string; metadata: MetaTag[] } {
	const alt = SHARE_IMAGE_ALT[locale === 'en' ? 'en' : 'fr']
	return {
		image: 'img/social-card.jpg',
		metadata: [
			{ property: 'og:image:width', content: '1200' },
			{ property: 'og:image:height', content: '630' },
			{ property: 'og:image:alt', content: alt },
			{ name: 'twitter:image:alt', content: alt },
		],
	}
}
