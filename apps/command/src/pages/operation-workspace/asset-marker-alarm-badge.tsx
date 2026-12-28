import { Siren, TriangleAlert } from 'lucide-react'
import type { CSSProperties } from 'react'
import { useTranslation } from 'react-i18next'

import type { MoyenAlarmCause } from '@/lib/moyen-alarm'

import { SOLO_AT, centredAt } from './asset-marker-badge-places'

// A Moyen's open Alerte in place of the Sortie badge; a SOS has its own icon.
export function AlarmBadge({ cause, style }: { cause: MoyenAlarmCause; style?: CSSProperties }) {
	const { t } = useTranslation()
	const Icon = cause === 'sos' ? Siren : TriangleAlert
	return (
		<span
			data-testid="asset-marker-badge-alarm"
			data-cause={cause}
			role="img"
			aria-label={t('workspace.map.markerAlarm', { cause: t(`workspace.alerts.cause.${cause}`) })}
			className="pointer-events-none absolute flex size-3.5 items-center justify-center rounded-full border border-white bg-destructive text-white shadow-sm"
			style={style ?? centredAt(SOLO_AT)}
		>
			<Icon className="size-2" aria-hidden="true" />
		</span>
	)
}
