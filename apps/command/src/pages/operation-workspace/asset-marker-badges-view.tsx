import { Footprints, MessageSquare } from 'lucide-react'
import type { CSSProperties } from 'react'
import { useTranslation } from 'react-i18next'

import type { AssetMarkerBadges } from '@/lib/asset-marker-badges'
import { cn } from '@/lib/utils'

import { AlarmBadge } from './asset-marker-alarm-badge'
import { SOLO_AT, STALE_AT, centredAt } from './asset-marker-badge-places'
import { formatUnreadBadge } from './unread-messages-helpers'

export { AssetMarkerLabel, useMeasured } from './asset-marker-label'

// The Moyen marker's badges, each at a fixed place around its centre; `row`
// (3D panel) lets the caller line them up: Alerte or Sortie, unread, old position.
const TONE_BG = { warning: 'bg-warning', danger: 'bg-destructive' } as const
const UNREAD_AT: CSSProperties = { right: 'calc(50% + 3px)', bottom: 'calc(50% + 5px)' }

type BadgesProps = { badges: AssetMarkerBadges; row?: boolean }
export function AssetMarkerBadgesView({ badges, row }: BadgesProps) {
	const { t } = useTranslation()
	const unread = formatUnreadBadge(badges.unread)
	const at = (place: CSSProperties, order: number) =>
		row ? { position: 'static' as const, order } : place
	return (
		<>
			{unread && (
				<span
					data-testid="asset-marker-badge-unread"
					aria-label={t('workspace.map.markerUnread', { count: badges.unread })}
					className="pointer-events-none absolute flex h-3.5 items-center gap-0.5 rounded-full border border-white bg-foreground px-1 text-[9px] font-semibold leading-none text-background"
					style={at(UNREAD_AT, 2)} // bottom-right corner on the belly's top-left edge
				>
					<MessageSquare className="size-2" aria-hidden="true" />
					{unread}
				</span>
			)}
			{badges.stale && (
				<span
					data-testid="asset-marker-badge-stale"
					data-tone={badges.stale}
					className={cn(
						'pointer-events-none absolute size-2.5 rounded-full border border-white',
						TONE_BG[badges.stale],
					)}
					style={at(centredAt(STALE_AT), 3)}
				/>
			)}
			{badges.solo && (
				<span
					data-testid="asset-marker-badge-solo"
					data-state={badges.solo}
					className={cn(
						'pointer-events-none absolute flex size-3.5 items-center justify-center rounded-full border shadow-sm',
						badges.solo === 'ok' && 'border-border bg-card text-card-foreground',
						badges.solo === 'grace' && 'border-white bg-warning text-white',
					)}
					style={at(centredAt(SOLO_AT), 1)}
				>
					<Footprints className="size-2" aria-hidden="true" />
				</span>
			)}
			{badges.alarm && <AlarmBadge cause={badges.alarm} style={at(centredAt(SOLO_AT), 1)} />}
		</>
	)
}

export function ClusterAlarmSignal() {
	return (
		<span
			data-testid="marker-cluster-point-alarm"
			aria-hidden="true"
			className="absolute -top-0.5 -right-0.5 size-2.5 rounded-full border border-white bg-destructive"
		/>
	)
}
