import type { LayerImportUrlSource } from '@faufil/domain'
import { useEffect, useRef } from 'react'

// The wizard opened from the layer catalog: the Calque to file into,
// and the address to read at once under the catalog's name.
export interface ImportPreset {
	parentLayerId: string | null
	source?: LayerImportUrlSource
	name?: string
}

// Applies a preset once per opening; `forget` (on close) lets the next one apply.
export function useImportPreset(
	open: boolean,
	preset: ImportPreset | null | undefined,
	apply: (preset: ImportPreset) => void,
): { forget: () => void; nameFor: (address: LayerImportUrlSource | null) => string | null } {
	const applied = useRef<ImportPreset | null>(null)
	useEffect(() => {
		if (!open || !preset || applied.current === preset) return
		applied.current = preset
		apply(preset)
	})
	return {
		forget: () => {
			applied.current = null
		},
		// The catalog's name wins over the one read from the source.
		nameFor: (address) => (address && preset?.source === address ? (preset.name ?? null) : null),
	}
}
