import assert from 'node:assert/strict'
import { test } from 'node:test'
import { attributionFor, revisionDateFrom, transformStyle } from './refresh-ign-style.mjs'

const upstream = (textFont) => ({
	version: 8,
	glyphs: 'https://data.geopf.fr/fonts/{fontstack}/{range}.pbf',
	sources: {
		plan_ign: {
			type: 'vector',
			tiles: ['https://data.geopf.fr/tms/1.0.0/PLAN.IGN/{z}/{x}/{y}.pbf'],
			url: 'https://data.geopf.fr/tms/1.0.0/PLAN.IGN/metadata.json',
		},
	},
	layers: [
		{ id: 'fond', type: 'fill' },
		{ id: 'toponyme', type: 'symbol', layout: { 'text-font': textFont } },
	],
})

const options = { maxzoom: 14, attribution: '© IGN, Plan IGN, octobre 2026' }

test('maps every IGN font to a Noto Sans stack, inside zoom stops too', () => {
	const style = transformStyle(
		upstream({
			stops: [
				[1, ['Source Sans Pro Regular']],
				[7, ['Source Sans Pro Semibold']],
				[10, ['Source Sans Pro Italic']],
			],
		}),
		options,
	)
	assert.deepEqual(style.layers[1].layout['text-font'], {
		stops: [
			[1, ['Noto Sans Regular']],
			[7, ['Noto Sans Bold']],
			[10, ['Noto Sans Italic']],
		],
	})
})

test('fails on a font it does not know', () => {
	assert.throws(() => transformStyle(upstream(['Comic Sans']), options), /Comic Sans/)
})

test('drops the source url, keeps the tiles, and writes zooms and attribution', () => {
	const style = transformStyle(upstream(['Source Sans Pro']), options)
	assert.deepEqual(style.sources.plan_ign, {
		type: 'vector',
		tiles: ['https://data.geopf.fr/tms/1.0.0/PLAN.IGN/{z}/{x}/{y}.pbf'],
		minzoom: 0,
		maxzoom: 14,
		attribution: '© IGN, Plan IGN, octobre 2026',
	})
	assert.equal(style.glyphs, 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf')
})

test('reads the revision date of the catalog record, not the publication date', () => {
	const xml = `<gmd:date><gmd:CI_Date><gmd:date><gco:Date>2008-06-01</gco:Date></gmd:date>
		<gmd:dateType><gmd:CI_DateTypeCode codeList="x" codeListValue="publication" /></gmd:dateType></gmd:CI_Date></gmd:date>
		<gmd:date><gmd:CI_Date><gmd:date><gco:Date>2026-10-08</gco:Date></gmd:date>
		<gmd:dateType><gmd:CI_DateTypeCode codeList="x" codeListValue="revision" /></gmd:dateType></gmd:CI_Date></gmd:date>`
	assert.equal(revisionDateFrom(xml), '2026-10-08')
	assert.equal(attributionFor('2026-10-08'), '© IGN, Plan IGN, octobre 2026')
})
