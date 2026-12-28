import type { WireLayerLink } from './use-layer-links'

export function formatSize(bytes: number, language: string): string {
	const small = bytes < 1024 * 1024
	return new Intl.NumberFormat(language, {
		style: 'unit',
		unit: small ? 'kilobyte' : 'megabyte',
		maximumFractionDigits: 0,
	}).format(small ? Math.max(1, bytes / 1024) : bytes / (1024 * 1024))
}

// A PMTiles copied as is was never read object by object: its
// `featureCount` is 0, which is not a count. Such a link has no object count.
export function hasObjectCount(link: WireLayerLink): boolean {
	return link.sourceFormat !== 'pmtiles'
}

// What a ready Calque lié shows on its row: how many objects, or the size of
// the file for a copied PMTiles.
export function linkedAmount(link: WireLayerLink, language: string): string {
	return hasObjectCount(link)
		? link.featureCount.toLocaleString(language)
		: formatSize(link.sizeBytes, language)
}
