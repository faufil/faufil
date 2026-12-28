import { useCallback } from 'react'
import { useTranslation } from 'react-i18next'

import { useCrewDisplay } from '@/lib/crew-display-preference'

// In « Point », a dispersed Moyen's label says so: « VL 2 · dispersé ».
// One function for the label and for the room the layout keeps for it (use-marker-layout.ts).
export function useAssetMarkerName() {
	const { t } = useTranslation()
	const display = useCrewDisplay()
	return useCallback(
		<Name extends string | undefined>(
			name: Name,
			position: { places?: ReadonlyArray<unknown> } | undefined,
		): Name =>
			name !== undefined && display === 'point' && (position?.places?.length ?? 0) > 0
				? (t('workspace.map.dispersedAssetLabel', { name }) as Name)
				: name,
		[t, display],
	)
}
