// (mockup 2601-rejeu-suivi/01) — the legend of the replayed track, for the
// colour chosen. The network legend lists only the networks the track went through.
import { useTranslation } from 'react-i18next'

import { networkLabel } from '@/lib/phone-replay-causes'
import { NETWORK_COLORS } from '@/lib/phone-replay-measures'
import {
	type ReplayColorMode,
	type ReplayViewPoint,
	SCALE_STEPS,
	SENDING_COLORS,
	UNKNOWN_COLOR,
} from '@/lib/phone-replay-view'

type Translate = ReturnType<typeof useTranslation>['t']
const key = 'instanceAdmin.replay.map'
const NETWORK_ORDER = ['5g', '4g', 'cellular', '3g', '2g', 'wifi', 'other', 'none']

function networkItems(t: Translate, points: readonly ReplayViewPoint[]) {
	const seen = new Set(points.map((point) => point.phone?.network ?? null))
	const items = NETWORK_ORDER.filter((network) => seen.has(network)).map((network) => ({
		color: NETWORK_COLORS[network]?.fill ?? UNKNOWN_COLOR,
		label: networkLabel(t, network),
	}))
	if (seen.has(null)) items.push({ color: UNKNOWN_COLOR, label: t(`${key}.legend.notMeasured`) })
	return items
}

function legendItems(t: Translate, mode: ReplayColorMode, points: readonly ReplayViewPoint[]) {
	if (mode === 'network') return networkItems(t, points)
	if (mode === 'sending') {
		return (['live', 'late', 'none'] as const).map((kind) => ({
			color: SENDING_COLORS[kind],
			label: t(`${key}.legend.${kind}`),
		}))
	}
	return SCALE_STEPS[mode].map((step, index) => ({
		color: step.color,
		label: t(`${key}.legend.${mode}.${index}`),
	}))
}

export function Legend({
	mode,
	points,
}: { mode: ReplayColorMode; points: readonly ReplayViewPoint[] }) {
	const { t } = useTranslation()
	return (
		<ul className="absolute bottom-3 left-3 flex flex-wrap gap-x-3 gap-y-1 rounded-md border bg-background/95 px-3 py-1.5 text-xs shadow-sm">
			{legendItems(t, mode, points).map((item) => (
				<li key={item.label} className="flex items-center gap-1.5">
					<span className="h-1 w-4 rounded-full" style={{ background: item.color }} />
					{item.label}
				</li>
			))}
		</ul>
	)
}
