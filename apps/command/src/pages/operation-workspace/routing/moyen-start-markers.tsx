import { useEffect, useState } from 'react'
import { Marker, useMap } from 'react-map-gl/maplibre'

import type { ProposalCard } from './distribution-selection'
import { START_DOT_RADIUS, nameGoesBelow } from './route-palette'

type LatLon = { lat: number; lon: number }

// A Moyen's name sits above its position on a stem, with a dot on the exact place.
// A point's number on or just north of that place stays clear of the name, and the name moves
// under the position when a number would still cover it. Render these before the
// point markers so a number drawn on the dot stays on top.
export function MoyenStartMarkers({
	cards,
	starts,
	colors,
}: {
	cards: ProposalCard[]
	starts: ReadonlyMap<string, LatLon>
	colors: ReadonlyMap<string, string>
}) {
	const { current: map } = useMap()
	const [, setZoom] = useState(0)
	useEffect(() => {
		if (!map) return
		const update = () => setZoom(map.getZoom())
		map.on('zoomend', update)
		return () => {
			map.off('zoomend', update)
		}
	}, [map])

	const project = (position: LatLon) => map?.project([position.lon, position.lat])
	const numbers = cards.flatMap((card) =>
		card.points.flatMap((point) => (point.position ? (project(point.position) ?? []) : [])),
	)
	return cards.map((card) => {
		const start = starts.get(card.assetId)
		if (!start) return null
		const pixel = project(start)
		return (
			<MoyenStartMarker
				key={card.assetId}
				name={card.assetName}
				color={colors.get(card.assetId)}
				position={start}
				below={pixel !== undefined && nameGoesBelow(pixel, card.assetName, numbers)}
			/>
		)
	})
}

function MoyenStartMarker({
	name,
	color,
	position,
	below,
}: {
	name: string
	color: string | undefined
	position: LatLon
	below: boolean
}) {
	return (
		<Marker
			longitude={position.lon}
			latitude={position.lat}
			anchor={below ? 'top' : 'bottom'}
			offset={[0, below ? -START_DOT_RADIUS : START_DOT_RADIUS]}
		>
			<span
				data-testid="moyen-start"
				data-below={below}
				className={`pointer-events-none flex items-center ${below ? 'flex-col-reverse' : 'flex-col'}`}
			>
				<span
					className="whitespace-nowrap rounded border-2 bg-background px-1.5 py-0.5 text-xs shadow"
					style={{ borderColor: color }}
				>
					{name}
				</span>
				<span className="h-6 w-0.5" style={{ background: color, boxShadow: '0 0 0 1px #ffffff' }} />
				<span
					className="rounded-full border-2 border-white shadow"
					style={{ background: color, width: START_DOT_RADIUS * 2, height: START_DOT_RADIUS * 2 }}
				/>
			</span>
		</Marker>
	)
}
