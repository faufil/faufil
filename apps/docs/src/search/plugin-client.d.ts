// Les modules du client de `@easyops-cn/docusaurus-search-local` (0.48) que la page de
// recherche réutilise. Le paquet ne publie pas leurs types.

declare module '@easyops-cn/docusaurus-search-local/dist/client/client/theme/searchByWorker' {
	export function fetchIndexesByWorker(baseUrl: string, searchContext: string): Promise<void>
	export function searchByWorker(
		baseUrl: string,
		searchContext: string,
		input: string,
		limit: number,
	): Promise<import('@site/src/search/page-results').RawResult[]>
}

declare module '@easyops-cn/docusaurus-search-local/dist/client/client/utils/highlight' {
	export function highlight(content: string, tokens: string[], forceMatched?: boolean): string
}

declare module '@easyops-cn/docusaurus-search-local/dist/client/client/utils/highlightStemmed' {
	export function highlightStemmed(
		content: string,
		positions: [number, number][],
		tokens: string[],
		maxLength?: number,
	): string
}

declare module '@easyops-cn/docusaurus-search-local/dist/client/client/utils/getStemmedPositions' {
	export function getStemmedPositions(
		metadata: Record<string, Record<string, { position?: [number, number][] }>>,
		field: string,
	): [number, number][]
}
