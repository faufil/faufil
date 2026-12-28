// (revision of 2026-12-27) — what the Android tracking notifications say. Pure:
// the mission view (mission-notification.ts) plus what the phone knows about its network and
// its Sortie en solo, turned into the texts of two notifications:
//
// - `service`: the location SDK's foreground-service notification. Android keeps it as long
//   as positions are acquired, so it carries the useful text itself: the Operation, the status
//   and the time of the last position. At rest it is the only one.
// - `own`: our notification, shown only when it says more than that: en route (destination,
//   distance, progress bar), without network, or during a Sortie en solo.
//
// Every time is written as a clock time, never as a chronometer: the text changes at most once
// a minute, which is what lets the render layer skip identical pushes.

import { resolveAssetStatusLabel } from '../asset-status-label'
import { formatClockTime } from '../format-clock-time'
import { formatDistanceMeters } from '../geo'
import type { MissionNotificationView } from './mission-notification'

type Translate = (key: string, options?: Record<string, unknown>) => string

export interface TrackingNotificationInput {
	view: MissionNotificationView
	// Null while the phone is online. `since`: when the phone saw the network go, null when
	// it does not know (the app only writes what it knows).
	offline: { since: Date | null } | null
	// When the running Sortie en solo next asks « Tout va bien ? ». Null without a Sortie.
	nextCheckInAt: Date | null
}

export interface ServiceNotificationText {
	title: string
	text: string
}

// The badge on the right, the one sure visual cue on Android (notification-badge.ts).
export type TrackingBadge = 'destination' | 'offline'

export interface OwnTrackingNotification {
	kind: 'route' | 'offline' | 'solo'
	title: string
	body: string
	// 0 to 100, en route with a reference distance only.
	progressPercent: number | null
	badge: TrackingBadge | null
	target: 'Map' | 'Me'
}

export interface TrackingNotifications {
	// Null when nothing is acquired (no Assignment, or a Pause): both notifications go.
	service: ServiceNotificationText | null
	own: OwnTrackingNotification | null
}

const KEY = 'field.notifications.tracking'

function capitalize(text: string): string {
	return text.charAt(0).toLocaleUpperCase() + text.slice(1)
}

function line(parts: (string | null)[]): string {
	return capitalize(parts.filter((part): part is string => Boolean(part)).join(' · '))
}

// The pieces of text the notifications are made of, each null when it does not apply.
function pieces(
	{ view, offline, nextCheckInAt }: TrackingNotificationInput,
	t: Translate,
	language: string,
) {
	const clock = (at: Date) => formatClockTime(at, language)
	const sentAt = view.lastReportedAtMs !== null ? clock(new Date(view.lastReportedAtMs)) : null
	const offlineAt = offline?.since ? clock(offline.since) : null
	let offlineShort: string | null = null
	if (offline) {
		offlineShort = offlineAt ? t(`${KEY}.offlineSince`, { time: offlineAt }) : t(`${KEY}.offline`)
	}
	return {
		operationTitle: view.operationName ?? t('field.notifications.mission.trackingActive'),
		status: view.status ? resolveAssetStatusLabel(t, view.status) : null,
		sentAt: sentAt ? t(`${KEY}.positionSentAt`, { time: sentAt }) : null,
		offlineShort,
		offlineSentence: offlineAt
			? t(`${KEY}.offlineSentence`, { time: offlineAt })
			: t(`${KEY}.offlineSentenceNoTime`),
		checkIn: nextCheckInAt ? t(`${KEY}.nextCheckIn`, { time: clock(nextCheckInAt) }) : null,
		distance:
			view.distanceMeters !== null ? formatDistanceMeters(view.distanceMeters, language) : null,
	}
}

type Pieces = ReturnType<typeof pieces>

// En route: the destination stays the title whatever else holds; a Sortie en solo moves its
// Check-in into the text, a lost network shows in the text and the badge.
function ownNotification(
	{ view, offline }: TrackingNotificationInput,
	p: Pieces,
	t: Translate,
): OwnTrackingNotification | null {
	const badge: TrackingBadge | null = offline ? 'offline' : null
	const base = { progressPercent: null, badge, target: 'Me' as const }
	if (view.variant === 'mission') {
		return {
			kind: 'route',
			title: view.poiName ?? p.operationTitle,
			body: line([p.distance, p.checkIn ?? p.offlineShort ?? p.sentAt]),
			progressPercent: view.progressPercent,
			badge: badge ?? 'destination',
			target: 'Map',
		}
	}
	if (p.checkIn) {
		return {
			...base,
			kind: 'solo',
			title: t(`${KEY}.soloTitle`),
			body: line([p.checkIn, p.offlineShort]),
		}
	}
	if (offline) return { ...base, kind: 'offline', title: p.operationTitle, body: p.offlineSentence }
	return null
}

export function buildTrackingNotifications(
	input: TrackingNotificationInput,
	t: Translate,
	language: string,
): TrackingNotifications {
	if (input.view.variant === 'none') return { service: null, own: null }
	const p = pieces(input, t, language)
	return {
		service: {
			title: p.operationTitle,
			text: line([p.status, p.sentAt]) || t('field.notifications.mission.trackingActive'),
		},
		own: ownNotification(input, p, t),
	}
}

// What a render actually pushes is compared to the previous one: identical, nothing is sent.
export function sameServiceText(
	previous: ServiceNotificationText | null,
	next: ServiceNotificationText | null,
): boolean {
	return previous?.title === next?.title && previous?.text === next?.text
}

export function sameOwnNotification(
	previous: OwnTrackingNotification | null,
	next: OwnTrackingNotification | null,
): boolean {
	if (previous === null || next === null) return previous === next
	return (
		previous.kind === next.kind &&
		previous.title === next.title &&
		previous.body === next.body &&
		previous.progressPercent === next.progressPercent &&
		previous.badge === next.badge &&
		previous.target === next.target
	)
}
