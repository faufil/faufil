#!/usr/bin/env node
// « Plan IGN » en tuiles vectorielles. Télécharge le style publié par l'IGN et
// écrit deux copies servies par l'API (`apps/api/src/map-styles/`) :
//   - ign-plan.json          source jusqu'au zoom 18, affichage avec réseau ;
//   - ign-plan-offline.json  source plafonnée au zoom 14, pour la Carte hors ligne.
// Le serveur de polices de l'IGN n'a pas « Noto Sans », dont nos étiquettes ont besoin
// (sans elles, points, Moyens et zones disparaissent) : la copie prend les polices d'OpenFreeMap.
//
// Se lance à la main (`node scripts/refresh-ign-style.mjs`), jamais en CI ni au démarrage.
// Échoue si le style amène une police inconnue : il faut alors compléter FONT_MAP.

import { writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const STYLE_URL =
	'https://data.geopf.fr/annexes/ressources/vectorTiles/styles/PLAN.IGN/standard.json'
const CATALOG_URL =
	'https://data.geopf.fr/csw?service=CSW&version=2.0.2&request=GetRecordById&id=IGNF_PLAN-IGN&outputSchema=http://www.isotc211.org/2005/gmd&elementSetName=full'
const SOURCE_ID = 'plan_ign'

/** Same value as OPENFREEMAP_GLYPHS in packages/domain/src/raster-basemaps.ts (checked by a test). */
export const OPENFREEMAP_GLYPHS = 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf'

export const FONT_MAP = {
	'Source Sans Pro': 'Noto Sans Regular',
	'Source Sans Pro Regular': 'Noto Sans Regular',
	'Source Sans Pro Italic': 'Noto Sans Italic',
	'Source Sans Pro Bold': 'Noto Sans Bold',
	'Source Sans Pro Semibold': 'Noto Sans Bold',
}

// Strings that can sit in a `text-font` value without being a font: expression operators
// and their keywords. Anything else not in FONT_MAP is an unknown font.
const EXPRESSION_WORDS = new Set([
	'literal',
	'step',
	'zoom',
	'interpolate',
	'linear',
	'exponential',
	'match',
	'case',
	'get',
	'has',
	'coalesce',
	'==',
	'!=',
])

function mapFonts(value, layerId) {
	if (typeof value === 'string') {
		if (value in FONT_MAP) return FONT_MAP[value]
		if (EXPRESSION_WORDS.has(value)) return value
		throw new Error(`Police inconnue « ${value} » dans la couche ${layerId}`)
	}
	if (Array.isArray(value)) return value.map((item) => mapFonts(item, layerId))
	if (value && typeof value === 'object') {
		return Object.fromEntries(
			Object.entries(value).map(([key, item]) => [
				key,
				key === 'type' || key === 'base' ? item : mapFonts(item, layerId),
			]),
		)
	}
	return value
}

/** « © IGN, Plan IGN, octobre 2026 » from the catalog's revision date (YYYY-MM-DD). */
export function attributionFor(revisionDate) {
	const date = new Date(`${revisionDate}T00:00:00Z`)
	if (Number.isNaN(date.getTime())) throw new Error(`Date de révision illisible : ${revisionDate}`)
	const month = new Intl.DateTimeFormat('fr-FR', {
		month: 'long',
		year: 'numeric',
		timeZone: 'UTC',
	}).format(date)
	return `© IGN, Plan IGN, ${month}`
}

/** The `revision` date of the ISO 19139 record, e.g. "2026-10-08". */
export function revisionDateFrom(catalogXml) {
	const match = catalogXml.match(
		/<gco:Date>(\d{4}-\d{2}-\d{2})<\/gco:Date>\s*<\/gmd:date>\s*<gmd:dateType>\s*<gmd:CI_DateTypeCode[^>]*codeListValue="revision"/,
	)
	if (!match) throw new Error('Aucune date de révision dans la fiche IGNF_PLAN-IGN')
	return match[1]
}

/** Pure transform from the IGN style to our copy. */
export function transformStyle(upstream, { maxzoom, attribution }) {
	const source = upstream.sources?.[SOURCE_ID]
	if (!source || source.type !== 'vector' || !source.tiles?.length) {
		throw new Error(`Source vectorielle « ${SOURCE_ID} » absente du style IGN`)
	}
	const { url: _url, ...rest } = source
	return {
		...upstream,
		glyphs: OPENFREEMAP_GLYPHS,
		sources: {
			...upstream.sources,
			[SOURCE_ID]: { ...rest, minzoom: 0, maxzoom, attribution },
		},
		layers: upstream.layers.map((layer) => {
			const font = layer.layout?.['text-font']
			if (font === undefined) return layer
			return { ...layer, layout: { ...layer.layout, 'text-font': mapFonts(font, layer.id) } }
		}),
	}
}

async function fetchOk(url) {
	const res = await fetch(url)
	if (!res.ok) throw new Error(`${url} : HTTP ${res.status}`)
	return res
}

async function main() {
	const upstream = await (await fetchOk(STYLE_URL)).json()
	const attribution = attributionFor(revisionDateFrom(await (await fetchOk(CATALOG_URL)).text()))
	const outDir = join(dirname(fileURLToPath(import.meta.url)), '../apps/api/src/map-styles')
	for (const [file, maxzoom] of [
		['ign-plan.json', 18],
		['ign-plan-offline.json', 14],
	]) {
		const style = transformStyle(upstream, { maxzoom, attribution })
		await writeFile(join(outDir, file), `${JSON.stringify(style)}\n`)
		console.log(`${file} : ${style.layers.length} couches, maxzoom ${maxzoom}, ${attribution}`)
	}
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
	main().catch((error) => {
		console.error(error.message)
		process.exit(1)
	})
}
