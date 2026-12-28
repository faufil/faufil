import { useTranslation } from 'react-i18next'

import type { SuggestionPerimeter } from '@/lib/layer-catalog/search'

// Maquette 5/6 — the extent of the source on a small schematic map, with the
// Operation's Périmètre as a black frame. No tiles: only the two rectangles
// and their relative place, enough to see whether the data is where the
// Operation is.
export function ExtentMinimap({
	extent,
	perimeter,
}: {
	extent: [number, number, number, number] | null
	perimeter: SuggestionPerimeter | null | undefined
}) {
	const { t } = useTranslation()
	if (!extent) return null
	const [west, south, east, north] = extent
	const frame = perimeter ?? null
	const minX = Math.min(west, frame?.west ?? west)
	const maxX = Math.max(east, frame?.east ?? east)
	const minY = Math.min(south, frame?.south ?? south)
	const maxY = Math.max(north, frame?.north ?? north)
	const width = Math.max(maxX - minX, 1e-6)
	const height = Math.max(maxY - minY, 1e-6)
	const box = (a: number, b: number, c: number, d: number) => ({
		x: ((a - minX) / width) * 200 + 10,
		y: ((maxY - d) / height) * 100 + 10,
		w: Math.max(((c - a) / width) * 200, 3),
		h: Math.max(((d - b) / height) * 100, 3),
	})
	const data = box(west, south, east, north)
	const op = frame ? box(frame.west, frame.south, frame.east, frame.north) : null

	return (
		<figure className="m-0 flex flex-col gap-1" data-testid="import-minimap">
			<svg
				viewBox="0 0 220 120"
				role="img"
				aria-label={t('workspace.layersPanel.importWizard.minimapLabel')}
				className="w-full rounded-md border bg-muted/40"
			>
				<rect
					x={data.x}
					y={data.y}
					width={data.w}
					height={data.h}
					className="fill-primary/20 stroke-primary"
					strokeWidth={1.5}
				/>
				{op && (
					<rect
						x={op.x}
						y={op.y}
						width={op.w}
						height={op.h}
						className="fill-none stroke-foreground"
						strokeWidth={1.5}
					/>
				)}
			</svg>
			{op && (
				<figcaption className="text-[11px] text-muted-foreground">
					{t('workspace.layersPanel.importWizard.minimapPerimeter')}
				</figcaption>
			)}
		</figure>
	)
}
