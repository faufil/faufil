import { LoaderCircle } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { cn } from '@/lib/utils'

import type { MapTerrain } from '../use-map-terrain'
import { PHONE_MAP_BUTTON_CLASS } from './phone-map-button'

// « 3D » on a phone: the top round button, green while the map is in 3D. The map turns with two
// fingers, so no rotation buttons; the relief is set in « Affichage de la carte ». The same states
// as on the desktop: a wheel while the relief loads, a second touch cancels.
export function Phone3dButton({ terrain }: { terrain: MapTerrain }) {
	const { t } = useTranslation()
	if (!terrain.available) return null
	const active = terrain.enabled && !terrain.loading
	return (
		<button
			type="button"
			aria-label={t('workspace.map.terrain.view')}
			aria-pressed={active}
			aria-busy={terrain.loading}
			data-testid="map-3d-toggle"
			onClick={() => terrain.setEnabled(!terrain.enabled)}
			className={cn(
				PHONE_MAP_BUTTON_CLASS,
				'font-heading text-base font-semibold',
				active && 'bg-primary text-primary-foreground active:bg-primary/90',
			)}
		>
			{terrain.loading ? (
				<LoaderCircle aria-hidden className="size-5 animate-spin motion-reduce:animate-none" />
			) : (
				t('workspace.map.terrain.toggle')
			)}
		</button>
	)
}
