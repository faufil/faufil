import { describe, expect, it } from 'vitest'
import { shareImage } from '../src/share-image'

// L'image d'aperçu porte ses dimensions et un texte alternatif dans la langue construite.

const alt = (locale: string | undefined) =>
	shareImage(locale).metadata.find((tag) => 'property' in tag && tag.property === 'og:image:alt')
		?.content

describe('shareImage', () => {
	it('donne la nouvelle image et ses dimensions', () => {
		const { image, metadata } = shareImage('fr')
		expect(image).toBe('img/social-card.jpg')
		expect(metadata).toContainEqual({ property: 'og:image:width', content: '1200' })
		expect(metadata).toContainEqual({ property: 'og:image:height', content: '630' })
	})

	it('écrit le texte alternatif dans la langue construite, en français par défaut', () => {
		expect(alt('en')).toMatch(/^Faufil, Documentation, next to/)
		expect(alt('fr')).toMatch(/^Faufil, Documentation, à côté/)
		expect(alt(undefined)).toBe(alt('fr'))
	})

	it('reprend le même texte pour twitter:image:alt', () => {
		const twitter = shareImage('en').metadata.find(
			(tag) => 'name' in tag && tag.name === 'twitter:image:alt',
		)
		expect(twitter?.content).toBe(alt('en'))
	})
})
