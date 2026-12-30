import type { TFunction } from 'i18next'
import { ChevronRight, LocateFixed, type LucideIcon, MapPin } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import type { MessageLocation } from '@faufil/domain'

import { ICON_COMPONENTS } from '@/components/icon-components'
import { cn } from '@/lib/utils'

import { useMessageLocationActions } from './message-location-context'
import { type MessageLocationState, messageLocationState } from './message-location-view'
import { formatMessageTime } from './messages-panel-helpers'

const POI_OR_ASSET_ICON = 'text-sky-700 dark:text-sky-400'
const POINT_ICON = 'text-orange-700 dark:text-orange-400'

export function locationIcon(location: MessageLocation): { Icon: LucideIcon; className: string } {
	const stored = location.icon
		? ICON_COMPONENTS[location.icon as keyof typeof ICON_COMPONENTS]
		: null
	if (location.kind === 'poi') return { Icon: stored ?? MapPin, className: POI_OR_ASSET_ICON }
	if (location.kind === 'asset') {
		return { Icon: stored ?? ICON_COMPONENTS.Truck, className: POI_OR_ASSET_ICON }
	}
	return { Icon: location.kind === 'self' ? LocateFixed : MapPin, className: POINT_ICON }
}

// The two lines of the card (maquette 1186, 01 and 06): what the place is, then where and when.
export function locationLines(
	location: MessageLocation,
	state: MessageLocationState,
	t: TFunction,
	language: string,
): { title: string; detail: string } {
	const { coordinates } = state
	const at = location.positionAt ? formatMessageTime(location.positionAt, language) : null
	const paused = t('workspace.messages.location.paused')
	if (location.kind === 'point') {
		return { title: coordinates ?? '', detail: t('workspace.messages.location.point') }
	}
	if (location.kind === 'self') {
		if (!coordinates) return { title: t('workspace.messages.location.self'), detail: paused }
		return {
			title: coordinates,
			detail: at ? t('workspace.messages.location.selfAt', { time: at }) : '',
		}
	}
	const name = location.name ?? ''
	if (location.kind === 'asset') {
		if (!coordinates) return { title: name, detail: paused }
		const seen = at ? t('workspace.messages.location.seenAt', { time: at }) : null
		return { title: name, detail: [coordinates, seen].filter(Boolean).join(' · ') }
	}
	const change = state.poiChange ? t(`workspace.messages.location.${state.poiChange}`) : null
	return { title: name, detail: [coordinates, change].filter(Boolean).join(' · ') }
}

// The place a Message carries, under its text. A click centres the map
// on the coordinates frozen in the message, with a marker when nothing else stands there now.
export function MessageLocationCard({ location }: { location: MessageLocation }) {
	const { t, i18n } = useTranslation()
	const actions = useMessageLocationActions()
	const state = messageLocationState(location, { pois: actions?.pois })
	const { title, detail } = locationLines(location, state, t, i18n.language)
	const { Icon, className: iconClass } = locationIcon(location)
	const { focus } = state
	const showLocation = focus && actions?.showLocation
	const content = (
		<>
			<Icon className={cn('size-5 shrink-0', iconClass)} aria-hidden />
			<span className="flex min-w-0 flex-1 flex-col text-left">
				<span className="truncate font-semibold">{title}</span>
				{detail && <span className="truncate text-muted-foreground">{detail}</span>}
			</span>
			{showLocation && (
				<ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
			)}
		</>
	)
	const cardClass = 'flex min-w-0 items-center gap-2.5 rounded-lg bg-background px-3 py-2'
	if (!showLocation) {
		return (
			<span data-message-location className={cardClass}>
				{content}
			</span>
		)
	}
	return (
		<button
			type="button"
			data-message-location
			aria-label={t('workspace.messages.location.show', {
				name: [title, detail].filter(Boolean).join(', '),
			})}
			onClick={() => showLocation(focus)}
			className={cn(
				cardClass,
				'hover:bg-background/80 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
			)}
		>
			{content}
		</button>
	)
}
