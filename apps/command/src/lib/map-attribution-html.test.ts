import { describe, expect, it } from 'vitest'

import {
	attributionPlainText,
	buildAttributionSegments,
	parseAttributionHtml,
} from './map-attribution-html'

describe('parseAttributionHtml', () => {
	it('keeps the text and the http(s) links of an HTML attribution', () => {
		expect(
			parseAttributionHtml(
				'<a href="https://openfreemap.org" target="_blank">OpenFreeMap</a> © OpenMapTiles',
			),
		).toEqual([
			{ text: 'OpenFreeMap', href: 'https://openfreemap.org/' },
			{ text: ' © OpenMapTiles' },
		])
	})

	it('returns plain text as is and decodes entities', () => {
		expect(parseAttributionHtml('&copy; IGN & Etalab')).toEqual([{ text: '© IGN & Etalab' }])
	})

	it('never keeps a script, an event handler or a javascript: link', () => {
		const segments = parseAttributionHtml(
			'<script>alert(1)</script><img src=x onerror="alert(2)">ok <a href="javascript:alert(3)" onclick="x()">lien</a>',
		)
		expect(segments).toEqual([{ text: 'ok ' }, { text: 'lien' }])
		expect(segments.every((segment) => !segment.href)).toBe(true)
	})

	it('is empty for an empty attribution', () => {
		expect(parseAttributionHtml('')).toEqual([])
	})
})

describe('buildAttributionSegments', () => {
	it('separates the attributions with a middle dot, basemap first', () => {
		const segments = buildAttributionSegments(['<a href="https://a.test">A</a>'], ['B'])
		expect(attributionPlainText(segments)).toBe('A · B')
		expect(segments[0]?.href).toBe('https://a.test/')
	})

	it('skips an attribution that has no visible text', () => {
		expect(attributionPlainText(buildAttributionSegments(['<script>x</script>'], ['B']))).toBe('B')
	})
})
