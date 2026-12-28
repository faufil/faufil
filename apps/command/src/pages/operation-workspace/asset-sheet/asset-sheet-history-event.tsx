import type { AssetSheetEvent } from '@faufil/domain'
import {
	BellOff,
	CircleDot,
	Eye,
	Flag,
	Footprints,
	MapPin,
	MapPinOff,
	MessageSquare,
	Plus,
	Radio,
	Siren,
	UserMinus,
	UserPlus,
	Users,
} from 'lucide-react'
import type { ComponentType } from 'react'

import { resolveAssetStatusLabel } from '@/lib/asset-status-label'

import { tripDurationLabel } from './asset-sheet-parts'

type Translate = (key: string, options?: Record<string, unknown>) => string

export interface EventContent {
	Icon: ComponentType<{ className?: string; 'aria-hidden'?: boolean }>
	// Coloured instead of grey: a Dépêche sent, an Alerte raised.
	tone: 'muted' | 'dispatch' | 'alert'
	title: string
	// Under the title: who did it, the message, how long positions were lost.
	detail: string | null
}

const K = 'workspace.assetSheet.history'

// The line of one event. The server sends data, never text; a person removed
// from the Operation (anonymized) has no name, and the line has no author.
export function eventContent(t: Translate, event: AssetSheetEvent, lang: string): EventContent {
	switch (event.code) {
		case 'DISPATCH_SENT':
		case 'DISPATCH_SEEN':
		case 'DISPATCH_ARRIVED':
		case 'DISPATCH_CANCELLED':
			return dispatchContent(t, event)
		case 'STATUS_CHANGED': {
			const label = resolveAssetStatusLabel(t, event.status) || t(`${K}.noStatus`)
			return line(CircleDot, t(`${K}.status`, { status: label }), event.actorName)
		}
		case 'POSITIONS_RESUMED': {
			const seconds = (event.at.getTime() - event.lostAt.getTime()) / 1000
			const after = t(`${K}.after`, { duration: tripDurationLabel(t, seconds) })
			return line(Radio, t(`${K}.positionsResumed`), after)
		}
		case 'MESSAGE':
			return line(MessageSquare, event.authorName ?? t(`${K}.message`), `« ${event.text} »`)
		case 'CREW_ARRIVED': {
			const names = event.people.map((person) => person.name ?? t(`${K}.someone`))
			const list = new Intl.ListFormat(lang, { type: 'conjunction' }).format(names)
			return line(UserPlus, t(`${K}.crewArrived`, { names: list }), null)
		}
		case 'CREW_LEFT':
			return line(UserMinus, t(`${K}.crewLeft`, { name: event.name ?? t(`${K}.someone`) }), null)
		case 'ASSET_CREATED':
			return line(Plus, t(`${K}.created`), event.actorName)
		case 'ASSET_TEAM_CHANGED':
			return line(Users, t(`${K}.teamChanged`), event.actorName)
		case 'ALERT_RAISED':
		case 'ALERT_CLOSED': {
			const cause = t(`workspace.alerts.cause.${event.cause}`, { defaultValue: event.cause })
			const raised = event.code === 'ALERT_RAISED'
			const title = t(`${K}.${raised ? 'alertRaised' : 'alertClosed'}`, { cause })
			const content = line(raised ? Siren : BellOff, title, event.personName)
			return raised ? { ...content, tone: 'alert' } : content
		}
		case 'SOLO_OUTING_STARTED':
		case 'SOLO_OUTING_ENDED': {
			const key = event.code === 'SOLO_OUTING_STARTED' ? 'soloStarted' : 'soloEnded'
			return line(Footprints, t(`${K}.${key}`), event.personName)
		}
	}
}

type DispatchEvent = Extract<AssetSheetEvent, { kind: 'dispatch' }>

function dispatchContent(t: Translate, event: DispatchEvent): EventContent {
	const name = event.destination?.name
	const named = (key: string) => (name ? t(`${K}.${key}`, { name }) : t(`${K}.${key}Unknown`))
	switch (event.code) {
		case 'DISPATCH_SENT':
			return { ...line(MapPin, named('sent'), event.actorName), tone: 'dispatch' }
		case 'DISPATCH_SEEN':
			return line(Eye, t(`${K}.seen`), null)
		case 'DISPATCH_ARRIVED':
			return line(Flag, named('arrived'), null)
		case 'DISPATCH_CANCELLED':
			return line(MapPinOff, named('cancelled'), event.actorName)
	}
}

function line(Icon: EventContent['Icon'], title: string, detail: string | null): EventContent {
	return { Icon, tone: 'muted', title, detail }
}
