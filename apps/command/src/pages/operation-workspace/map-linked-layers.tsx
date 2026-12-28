import {
	FIXED_STYLE_RULES,
	resolveClassRule,
	resolveLayerStyle,
	resolveStyleRule,
} from '@faufil/domain'
import type { MapMouseEvent } from 'maplibre-gl'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Popup, useMap } from 'react-map-gl/maplibre'

import { colorExpression, opacityExpression } from '@/lib/layer-tree/class-expressions'
import { linkedPointStyle } from '@/lib/layer-tree/icon-expressions'
import { popupAttributes, visibleLinkedLayerIds } from '@/lib/layer-tree/linked-layers'
import { linkedFileUrl } from '@/lib/layer-tree/pmtiles-archive'
import { clickedFeature, linkedPointRadius } from '@/lib/layer-tree/point-size'
import type { WireLayerTree } from '@/lib/layer-tree/types'

import { useLayerLinks } from './layers-panel/linked/use-layer-links'
import { LINKED_SOURCE_PREFIX, LinkedTiles, styleLayerIds } from './linked-tiles'
import { useOptionalOperationWorkspace } from './workspace-context'

// Color and opacity by class are picked per object by MapLibre, and
// the points' radius and icon too.
function linkedStyle(tree: WireLayerTree, id: string) {
	const fixed = resolveLayerStyle(tree.layers, id)
	const color = colorExpression(resolveClassRule(tree.layers, id, 'color'), fixed.color)
	const opacity = resolveClassRule(tree.layers, id, 'opacity')
	const size = resolveStyleRule(tree.layers, id, 'size')
	const point = linkedPointStyle(size, resolveStyleRule(tree.layers, id, 'icon'))
	return {
		...fixed,
		color,
		fillOpacity: opacityExpression(opacity, fixed.fillOpacity),
		size,
		point,
	}
}

interface PopupState {
	lngLat: [number, number]
	properties: Record<string, unknown>
}

// The Calques liés on the map, with the style they inherit, and a read-only
// bubble with the attributes of the object clicked. Mounted inside the map.
// `tree` carries the style being typed in a Calque's settings.
export function MapLinkedLayers({
	operationId,
	tree,
	focusIds,
}: {
	operationId: string
	tree: WireLayerTree | undefined
	focusIds: ReadonlySet<string> | null
}) {
	const { t } = useTranslation()
	const { current: map } = useMap()
	const layerWorkspace = useOptionalOperationWorkspace()?.layerWorkspace
	const links = useLayerLinks(operationId)
	const [popup, setPopup] = useState<PopupState | null>(null)
	const sourceLayersRef = useRef(new Map<string, string[]>())
	const drawingRef = useRef(false)
	drawingRef.current = !!(layerWorkspace?.drawTool || layerWorkspace?.editingShapeId)

	const shown = useMemo(() => {
		if (!tree) return []
		const ready = [...links.values()].filter((link) => link.status === 'ready')
		return visibleLinkedLayerIds(
			tree,
			layerWorkspace?.visibilityOverrides ?? {},
			ready.map((link) => link.layerId),
		).flatMap((id) => {
			const link = links.get(id)
			if (!link) return []
			const label = resolveStyleRule(tree.layers, id, 'label')
			return [{ link, style: linkedStyle(tree, id), label }]
		})
	}, [tree, links, layerWorkspace?.visibilityOverrides])

	const shownRef = useRef(shown)
	shownRef.current = shown
	const onSourceLayers = useRef((layerId: string, ids: string[]) => {
		sourceLayersRef.current.set(layerId, ids)
	}).current

	useEffect(() => {
		const mapInstance = map?.getMap()
		if (!mapInstance) return
		const onClick = (event: MapMouseEvent) => {
			if (drawingRef.current) return
			const ids = shownRef.current.flatMap(({ link }) =>
				(sourceLayersRef.current.get(link.layerId) ?? []).flatMap((sourceLayer) =>
					styleLayerIds(link.layerId, sourceLayer).filter((id) => mapInstance.getLayer(id)),
				),
			)
			if (ids.length === 0) return
			// The smallest point in reach wins, even on a larger disc.
			const sizeOf = new Map(shownRef.current.map(({ link, style }) => [link.layerId, style.size]))
			const hit = clickedFeature(mapInstance, event.point, ids, (feature) =>
				linkedPointRadius(
					sizeOf.get(feature.source.slice(LINKED_SOURCE_PREFIX.length)) ?? FIXED_STYLE_RULES.size,
					feature.properties ?? {},
				),
			)
			setPopup(
				hit
					? { lngLat: [event.lngLat.lng, event.lngLat.lat], properties: hit.properties ?? {} }
					: null,
			)
		}
		mapInstance.on('click', onClick)
		return () => {
			mapInstance.off('click', onClick)
		}
	}, [map])

	const { name, lines } = popupAttributes(popup?.properties)
	return (
		<>
			{shown.map(({ link, style, label }) => (
				<LinkedTiles
					key={link.layerId}
					layerId={link.layerId}
					url={linkedFileUrl(link)}
					color={style.color}
					strokeWidth={style.strokeWidth}
					fillOpacity={style.fillOpacity}
					point={style.point}
					label={label}
					onSourceLayers={onSourceLayers}
					focused={!!focusIds?.has(link.layerId)}
				/>
			))}
			{popup && (
				<Popup
					longitude={popup.lngLat[0]}
					latitude={popup.lngLat[1]}
					closeButton
					closeOnClick={false}
					maxWidth="280px"
					onClose={() => setPopup(null)}
				>
					<div data-testid="linked-popup" className="flex flex-col gap-0.5 text-xs">
						{name && <strong className="text-sm">{name}</strong>}
						{lines.map(([key, value]) => (
							<span key={key}>
								<span className="text-muted-foreground">{key}</span> {value}
							</span>
						))}
						<span className="mt-1 text-[11px] text-muted-foreground">
							{t('workspace.layersPanel.linked.popupReadOnly')}
						</span>
					</div>
				</Popup>
			)}
		</>
	)
}
