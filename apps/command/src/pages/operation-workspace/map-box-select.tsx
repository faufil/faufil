import { type RefObject, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { MapRef } from 'react-map-gl/maplibre'

import { type ScreenBox, type ScreenPoint, idsInScreenBox, screenBox } from './selection-gestures'

type Candidate = { assetId: string; lat: number; lon: number }

// Below this many pixels either way, the gesture is a Maj + clic, not a box.
const MIN_BOX_PX = 4

function projectInBox(map: MapRef, candidates: readonly Candidate[], box: ScreenBox) {
	const points = candidates.map((c) => ({ assetId: c.assetId, ...map.project([c.lon, c.lat]) }))
	return idsInScreenBox(points, box)
}

// Maj + glisser on the map draws a box; on release, the Moyens
// shown inside it join the selection. The listener sits on the canvas itself, below the
// handlers MapLibre puts on its container, so stopping the mousedown there also keeps
// the map from panning. The map's own box zoom (same keys) is turned off by the caller.
// A component, not a hook, so a mouse move re-renders the box alone, not the whole map.
export function MapBoxSelect({
	mapRef,
	mapLoaded,
	enabled,
	candidates,
	onSelect,
}: {
	mapRef: RefObject<MapRef | null>
	mapLoaded: boolean
	// Off while a Zone, a Périmètre or a Calque is being drawn, and without `onSelect`.
	enabled: boolean
	// The Moyens shown on the map, the filter's faded ones already left out.
	candidates: readonly Candidate[]
	onSelect: ((assetIds: string[]) => void) | undefined
}) {
	const { t } = useTranslation()
	const [box, setBox] = useState<ScreenBox | null>(null)
	// Read on release, from inside the canvas listener registered once per session.
	const releaseInputs = useRef({ candidates, onSelect })
	releaseInputs.current = { candidates, onSelect }

	useEffect(() => {
		const map = mapRef.current
		if (!mapLoaded || !enabled || !map) return
		const canvas = map.getCanvas()
		let stopDrag: (() => void) | null = null

		function onMouseDown(event: MouseEvent) {
			if (!event.shiftKey || event.button !== 0 || !map) return
			event.preventDefault()
			event.stopPropagation()
			const origin = canvas.getBoundingClientRect()
			const at = (e: MouseEvent): ScreenPoint => ({
				x: e.clientX - origin.left,
				y: e.clientY - origin.top,
			})
			const start = at(event)
			let end = start
			const onMove = (e: MouseEvent) => {
				end = at(e)
				setBox(screenBox(start, end))
			}
			const onUp = () => {
				stopDrag?.()
				const drawn = screenBox(start, end)
				if (drawn.right - drawn.left < MIN_BOX_PX && drawn.bottom - drawn.top < MIN_BOX_PX) return
				// The click that ends the drag must not reach the map, which would clear it all.
				// On `window`: released over a marker, the click lands on the map's container.
				const swallow = (e: MouseEvent) => e.stopPropagation()
				window.addEventListener('click', swallow, { capture: true, once: true })
				setTimeout(() => window.removeEventListener('click', swallow, { capture: true }), 0)
				const ids = projectInBox(map, releaseInputs.current.candidates, drawn)
				if (ids.length > 0) releaseInputs.current.onSelect?.(ids)
			}
			stopDrag = () => {
				window.removeEventListener('mousemove', onMove)
				window.removeEventListener('mouseup', onUp)
				window.removeEventListener('blur', cancel)
				setBox(null)
				stopDrag = null
			}
			// The window lost focus mid-drag (alt-tab): no mouseup will come.
			const cancel = () => stopDrag?.()
			window.addEventListener('mousemove', onMove)
			window.addEventListener('mouseup', onUp)
			window.addEventListener('blur', cancel)
		}

		canvas.addEventListener('mousedown', onMouseDown)
		return () => {
			canvas.removeEventListener('mousedown', onMouseDown)
			stopDrag?.()
		}
	}, [mapRef, mapLoaded, enabled])

	const map = mapRef.current
	if (!box || !map) return null
	return (
		<div
			data-testid="map-box-select"
			className="pointer-events-none absolute z-10 border-2 border-dashed border-primary bg-primary/10"
			style={{
				left: box.left,
				top: box.top,
				width: box.right - box.left,
				height: box.bottom - box.top,
			}}
		>
			<span className="absolute -top-6 left-0 rounded bg-primary px-2 py-0.5 text-xs font-medium whitespace-nowrap text-primary-foreground">
				{t('workspace.equipes.boxSelect', { count: projectInBox(map, candidates, box).length })}
			</span>
		</div>
	)
}
