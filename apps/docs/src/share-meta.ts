// Titre et phrase d'une page quand on partage son lien : `<title>`, `og:title`,
// `og:description`. La `description` de l'en-tête reste les quelques mots affichés sous le
// titre ; `share_title` et `share_description` les remplacent dans l'aperçu
// quand ils sont posés. Le menu, le titre de la page et ses cartes ne changent pas.

/** Longueur d'une phrase d'aperçu : assez pour une phrase complète, assez court pour ne pas être coupée. */
export const SHARE_DESCRIPTION_LENGTH = { min: 50, max: 160 } as const

export type ShareMeta = { title: string; description?: string }

const text = (value: unknown) =>
	typeof value === 'string' && value.trim() !== '' ? value.trim() : undefined

/** Le titre et la phrase partagés d'une page, à partir de son en-tête. */
export function shareMeta(
	frontMatter: Record<string, unknown>,
	page: { title: string; description?: string },
): ShareMeta {
	return {
		title: text(frontMatter.share_title) ?? page.title,
		description:
			text(frontMatter.share_description) ?? text(frontMatter.description) ?? page.description,
	}
}
