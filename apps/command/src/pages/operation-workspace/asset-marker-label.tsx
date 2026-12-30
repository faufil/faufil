import { useContext } from 'react'

import type { LabelPlacement } from '@/lib/asset-label-layout'
import { truncateMarkerLabel } from '@/lib/marker-label'
import { cn } from '@/lib/utils'

import { INK_LABEL, MUTED_LABEL } from './map-measure/measure-ink'
import { type MeasureLabel, MeasureLabelsContext } from './map-measure/measure-labels'

// The time toward « Mesurer »'s target for this Moyen, if it has one.
export function useMeasured(assetId: string): MeasureLabel | undefined {
	return useContext(MeasureLabelsContext).get(assetId)
}

// The Moyen's name: status-colour outline and dot, cut at 20 characters (full name in tooltip).
export function AssetMarkerLabel({
	name,
	color,
	placement,
	measured,
}: {
	name: string
	color: string
	placement: LabelPlacement
	measured?: MeasureLabel // The time toward « Mesurer »'s target, in black
}) {
	return (
		<span
			data-testid="asset-marker-label"
			// `pointer-events-none`: a shifted label must never steal a neighbour's click.
			className="pointer-events-none absolute flex items-center gap-1 whitespace-nowrap rounded border bg-background px-1 text-xs font-semibold leading-4 text-foreground shadow-sm"
			style={{
				borderColor: color,
				left: '50%',
				top: '50%',
				transform: `translate(calc(-50% + ${placement.dx}px), calc(-50% + ${placement.dy}px))`,
			}}
		>
			<span
				aria-hidden="true"
				className="size-1.5 shrink-0 rounded-full"
				style={{ backgroundColor: color }}
			/>
			{!placement.compact && truncateMarkerLabel(name)}
			{measured?.text && (
				<span
					className={cn(
						'-my-px -mr-1 rounded-r px-1 text-white tabular-nums',
						measured.muted ? MUTED_LABEL : INK_LABEL,
					)}
				>
					{measured.text}
				</span>
			)}
		</span>
	)
}
