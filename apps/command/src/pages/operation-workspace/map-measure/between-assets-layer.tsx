import { memo, useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { Layer, Source } from 'react-map-gl/maplibre'

import { cn } from '@/lib/utils'

import { useNow } from '../asset-row-secondary-line'
import { PlainMarker } from '../plain-marker'
import type { BetweenAsset, BetweenLink, BetweenMode } from './between-assets-model'
import { betweenLinkText } from './between-link-text'
import { INK, INK_LABEL, MUTED, MUTED_LABEL, NO_CLICK } from './measure-ink'
import type { BetweenAssets } from './use-between-assets'

type Segment = { from: BetweenAsset; to: BetweenAsset; bold: boolean }

function line({ from, to, bold }: Segment): GeoJSON.Feature {
	return {
		type: 'Feature',
		properties: { bold },
		geometry: {
			type: 'LineString',
			coordinates: [
				[from.lon, from.lat],
				[to.lon, to.lat],
			],
		},
	}
}

const pairKey = (a: BetweenAsset, b: BetweenAsset) =>
	a.id < b.id ? `${a.id}|${b.id}` : `${b.id}|${a.id}`

// The labelled lines: those of the hovered Moyen, otherwise each Moyen toward its nearest.
// A pair that is each other's nearest gets one label, the shorter value.
export function labelledLinks(between: Pick<BetweenAssets, 'hovered' | 'nearest'>): BetweenLink[] {
	if (between.hovered) return between.hovered
	const seen = new Set<string>()
	return between.nearest.flatMap(({ link, to }) => {
		if (!link || !to) return []
		const key = pairKey(link.from, to)
		if (seen.has(key)) return []
		seen.add(key)
		return [link]
	})
}

function linesGeoJSON(
	{ hovered, pairs }: Pick<BetweenAssets, 'hovered' | 'pairs'>,
	labelled: BetweenLink[],
): GeoJSON.FeatureCollection {
	const bold = labelled.map((link): Segment => ({ from: link.from, to: link.to, bold: true }))
	const boldKeys = new Set(bold.map(({ from, to }) => pairKey(from, to)))
	const thin = hovered
		? []
		: pairs
				.filter(([from, to]) => !boldKeys.has(pairKey(from, to)))
				.map(([from, to]): Segment => ({ from, to, bold: false }))
	return { type: 'FeatureCollection', features: [...thin, ...bold].map(line) }
}

// Memoized: the map re-renders on every camera move, a label only when its value changes.
const LinkLabel = memo(function LinkLabel(props: {
	link: BetweenLink
	mode: BetweenMode
	now: number
}) {
	const { t, i18n } = useTranslation()
	const { link } = props
	const value = betweenLinkText(t, props.mode, link, i18n.language, props.now)
	return (
		<PlainMarker
			longitude={(link.from.lon + link.to.lon) / 2}
			latitude={(link.from.lat + link.to.lat) / 2}
			style={NO_CLICK}
		>
			<span
				data-testid="map-measure-between-label"
				// « Vu il y a … », « Pente non comptée »: the label alone takes the pointer.
				title={value.title}
				className={cn(
					'rounded-md px-1.5 py-0.5 text-xs font-semibold text-white tabular-nums ring-2 ring-white',
					value.muted ? MUTED_LABEL : INK_LABEL,
					value.title && 'pointer-events-auto cursor-default',
				)}
			>
				{value.text}
			</span>
		</PlainMarker>
	)
})

const NO_PAIRS: BetweenAssets['pairs'] = []

/** Must be a child of <MapLibreMap>. `thin`: the fine lines between every pair, not on a phone. */
export function BetweenAssetsLayer({ between, thin }: { between: BetweenAssets; thin: boolean }) {
	const now = useNow()
	const { hovered, nearest } = between
	const pairs = thin ? between.pairs : NO_PAIRS
	// On the parts that change, not on `between`: a new object at every render of the map.
	const labelled = useMemo(() => labelledLinks({ hovered, nearest }), [hovered, nearest])
	const data = useMemo(() => linesGeoJSON({ hovered, pairs }, labelled), [hovered, pairs, labelled])
	return (
		<>
			<Source id="map-measure-between-source" type="geojson" data={data}>
				<Layer
					id="map-measure-between-thin"
					type="line"
					filter={['==', ['get', 'bold'], false]}
					paint={{ 'line-color': MUTED, 'line-width': 1, 'line-opacity': 0.7 }}
				/>
				<Layer
					id="map-measure-between-casing"
					type="line"
					filter={['==', ['get', 'bold'], true]}
					layout={{ 'line-cap': 'round' }}
					paint={{ 'line-color': '#ffffff', 'line-width': 6 }}
				/>
				<Layer
					id="map-measure-between-line"
					type="line"
					filter={['==', ['get', 'bold'], true]}
					layout={{ 'line-cap': 'round' }}
					paint={{ 'line-color': INK, 'line-width': 3 }}
				/>
			</Source>
			{labelled.map((link) => (
				<LinkLabel
					key={`${link.from.id}>${link.to.id}`}
					link={link}
					mode={between.mode}
					now={now}
				/>
			))}
		</>
	)
}
