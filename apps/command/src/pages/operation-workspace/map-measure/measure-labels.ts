import { createContext, useMemo } from 'react'
import { useTranslation } from 'react-i18next'

import { useNow } from '../asset-row-secondary-line'
import { towardRowText } from './toward-row-text'
import type { BetweenAssets } from './use-between-assets'

// The time (or the distance) toward the target beside each Moyen's name; `ringed`: a black ring.
export type MeasureLabel = { text: string; muted: boolean; ringed?: boolean }
export type MeasureLabels = ReadonlyMap<string, MeasureLabel>

export const NO_MEASURE_LABELS: MeasureLabels = new Map()

export const MeasureLabelsContext = createContext<MeasureLabels>(NO_MEASURE_LABELS)

// Only the Moyens listed with a value: « Aucun chemin » and a drone stay in the list. Else `rings`.
export function useMeasureLabels(between: BetweenAssets | null, rings?: MeasureLabels | null) {
	const { t, i18n } = useTranslation()
	const now = useNow()
	const rows = between?.toward.at ? between.toward.rows : null
	const mode = between?.mode ?? 'crow'
	return useMemo(() => {
		if (!rows) return rings ?? NO_MEASURE_LABELS
		return new Map(
			rows.flatMap((row) => {
				if (row.state !== 'ok') return []
				const { text, muted } = towardRowText(t, mode, row, i18n.language, now)
				return [[row.asset.id, { text, muted }] as const]
			}),
		)
	}, [rows, mode, t, i18n.language, now, rings])
}
