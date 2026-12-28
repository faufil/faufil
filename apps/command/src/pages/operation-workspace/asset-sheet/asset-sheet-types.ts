import type { AssetStatusCode, IconName } from '@faufil/domain'
import type { ReactNode } from 'react'

import type { MoyenAlarmCause } from '@/lib/moyen-alarm'

import type { OperationTabTarget } from '../operation-tab-link'
import type { SmsVia } from '../sms-receipts'

// What « Maintenant » shows, from Pilotage's queries; null says nothing.
export interface AssetSheetNowData {
	now: Date
	statusCode: AssetStatusCode | null
	pausedSince?: Date | null // Start of the ongoing Pause; null or absent when unknown
	alarm: { cause: MoyenAlarmCause; openedAt: Date } | null
	checkIn: { dueAt: Date; graceMinutes: number } | null // the one a « Check-in manqué » waited for
	position: {
		lat: number
		lon: number
		// Null for a manual placement: the line is absent.
		accuracy: number | null
		speed: number | null
		capturedAt: Date
		sms?: SmsVia | null // The position came by SMS
	} | null
	destination: {
		name: string
		distanceMeters: number | null
		durationSeconds: number | null
		approximate: boolean
		progress: number | null // 0 to 1, null without a reference distance
		startedAt: Date
		acknowledgedAt: Date | null
		arrivedAt: Date | null
		poiType?: { name: string; icon: IconName; color: string } | null // null or absent: not a POI
	} | null
	soloOuting: { nextCheckInDueAt: Date; lastCheckInAt: Date | null; plannedEndAt: Date } | null
	tourStops: { id: string; name: string }[]
	crew: {
		userId: string
		name: string
		image: string | null
		since: Date
		battery: number | null
	}[]
	lastMessage: { text: string; authorName: string | null; at: Date } | null
	lastTrip: {
		destinationName: string | null
		startedAt: Date
		endedAt: Date | null
		distanceMeters: number
	} | null
}

// The gestures, each null when the viewer cannot make it: the button is then absent.
export interface AssetSheetNowActions {
	onAcknowledgeAlert: (() => void) | null
	// « Dépêcher un moyen », the Alertes banner's own select.
	dispatchToAlarm: ReactNode
	onEndSoloOuting: (() => void) | null
	onSendToNextPoint: (() => void) | null
	routingLink: OperationTabTarget | null // « Voir le routage », a real link
	onPlaceOnMap: (() => void) | null
	assignPerson: ((trigger: ReactNode) => ReactNode) | null // « Affecter », around a trigger
	onReply: (() => void) | null
	onOpenPerson?: ((userId: string) => void) | null // A crew member's own sheet
	onOpenTrips?: (() => void) | null // « Voir le trajet »
}
