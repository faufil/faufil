import { useEffect, useRef } from 'react'

import type { LayerStylePreview } from '@/lib/layer-tree/calque-focus'

type OnPreview = (preview: LayerStylePreview | null) => void

// While a Calque's settings are open, the map shows the
// style being typed, on this workstation only. Leaving the sheet any way
// (« Annuler », « Enregistrer », another tab) withdraws it: the map goes back
// to the saved style, and nothing stays dimmed.
export function useStylePreview(onPreview: OnPreview | undefined, preview: LayerStylePreview) {
	const latest = useRef(onPreview)
	latest.current = onPreview
	const key = JSON.stringify(preview)
	// biome-ignore lint/correctness/useExhaustiveDependencies: `key` is the draft's value; the object is new every render.
	useEffect(() => {
		latest.current?.(preview)
	}, [key])
	useEffect(() => () => latest.current?.(null), [])
}
