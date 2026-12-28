// The tag the server gives an Organization created without one: the
// initials of its name in capitals (« Association du Val » → `ADV`), or the first
// four letters of a one-word name, accents dropped. A name with no Latin letter
// or digit at all falls back to `ORG`. The Admin can change it later in Identité.
const FALLBACK_ORGANIZATION_TAG = 'ORG'

export function organizationTagBase(name: string): string {
	const words = name
		.normalize('NFD')
		.replace(/\p{M}/gu, '')
		.toUpperCase()
		.split(/[^A-Z0-9]+/)
		.filter(Boolean)
	if (words.length === 0) return FALLBACK_ORGANIZATION_TAG
	if (words.length === 1) return (words[0] as string).slice(0, 4)
	return words.map((word) => word[0]).join('')
}

// The n-th tag tried when the earlier ones are taken: the base itself, then
// `ADV2`, `ADV3`…
export function organizationTagCandidate(base: string, n: number): string {
	return n <= 1 ? base : `${base}${n}`
}
