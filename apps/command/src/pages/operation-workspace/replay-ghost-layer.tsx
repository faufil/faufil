import { useMemo } from 'react'
import { Layer, Source } from 'react-map-gl/maplibre'

import { buildReplayGhostGeoJSON } from '@/lib/replay-ghost-geojson'
import type { ReplayMapState, ReplayTrack } from '@/lib/replay-track'

const NO_TRACKS: ReadonlyArray<ReplayTrack> = []

// Rejeu: each Moyen's whole line for the session, dotted and pale, slotted
// right under the solid trail already travelled (`beforeId`), so the operator sees
// where the Moyen goes next. Keyed on `replay.tracks`, which keeps its identity for
// the whole session: built once, not on every frame of a drag or a playback. Must be
// rendered after MapSourceLayers, which mounts the layer it slots under.
export function ReplayGhostLayer({
	replay,
	assetColorsMap,
}: {
	replay: ReplayMapState | null | undefined
	assetColorsMap: ReadonlyMap<string, string>
}) {
	const tracks = replay?.tracks ?? NO_TRACKS
	const data = useMemo(
		() => buildReplayGhostGeoJSON(tracks, assetColorsMap),
		[tracks, assetColorsMap],
	)
	return (
		<Source id="replay-ghost-source" type="geojson" data={data}>
			<Layer
				id="replay-ghost-line-layer"
				type="line"
				beforeId="asset-trail-line-layer"
				layout={{ 'line-cap': 'round', 'line-join': 'round' }}
				paint={{
					'line-width': 3,
					'line-color': ['get', 'color'],
					'line-opacity': ['get', 'opacity'],
					'line-dasharray': [0.3, 2.5],
				}}
			/>
		</Source>
	)
}
