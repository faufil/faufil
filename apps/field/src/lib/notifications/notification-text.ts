// The title and text of a notification, from what the server answered for its Journal
// entry (notification.content) or from what the app's own polls read. One function for both, so
// a push and the app's relève never word the same event differently. Never a coordinate: a
// distance at most, and only when both positions were known.
import { type NotificationContent, formatDistanceMeters } from '@faufil/domain'

import { alertCauseLabelKey } from '../alert-cause-label'
import { resolveAssetStatusLabel } from '../asset-status-label'
import { formatClockTime } from '../format-clock-time'
import { messagePreviewText } from '../message-attachment-display'
import { messageNotificationTitle } from '../message-notification-title'

type Translate = (key: string, options?: Record<string, unknown>) => string

export interface NotificationText {
	title: string
	body: string
}

type AlertContent = Extract<NotificationContent, { kind: 'alert' }>

const K = 'field.notifications.content'

const joined = (...parts: Array<string | null | undefined>) => parts.filter(Boolean).join(' · ')

function distance(meters: number | null, language: string): string | null {
	return meters === null ? null : formatDistanceMeters(meters, language)
}

// The open Alerte: what happened, then for whom. A SOS leads with the person; its text says
// where they are from you, or how long it has waited once escalated.
function openAlertText(alert: AlertContent, t: Translate, language: string): NotificationText {
	const cause = t(alertCauseLabelKey(alert.cause))
	const person = alert.personName ?? t(`${K}.someone`)
	const far = distance(alert.distanceMeters, language)
	const waited =
		alert.event === 'escalated' && alert.unhandledMinutes !== null
			? t(`${K}.unhandledFor`, { minutes: alert.unhandledMinutes })
			: null
	if (alert.cause === 'sos') {
		return {
			title: joined(cause, person),
			body: waited ?? joined(alert.assetName, far && t(`${K}.fromYou`, { distance: far })),
		}
	}
	const expected =
		alert.expectedAt !== null
			? t(`${K}.expectedAt`, { time: formatClockTime(new Date(alert.expectedAt), language) })
			: null
	return { title: cause, body: joined(person, waited ?? expected ?? alert.assetName) }
}

// Taken in charge or over: the follow-up title, and for whom.
function alertText(alert: AlertContent, t: Translate, language: string): NotificationText {
	const subject = alert.cause === 'sos' ? 'sos' : 'alert'
	const followUp =
		alert.state === 'closed' ? 'Closed' : alert.event === 'acknowledged' ? 'Acknowledged' : null
	if (!followUp) return openAlertText(alert, t, language)
	return {
		title: t(`field.notifications.push.${subject}${followUp}.title`),
		body: alert.personName ?? t(`${K}.someone`),
	}
}

type ArrivalContent = Extract<NotificationContent, { kind: 'arrival' }>

function arrivalText(arrival: ArrivalContent, t: Translate, language: string): NotificationText {
	const title = arrival.name
		? t('field.notifications.arrivalTitle', { poiName: arrival.name })
		: t('field.notifications.push.arrival.title')
	if (!arrival.tour) return { title, body: t('field.notifications.push.arrival.body') }
	const { next } = arrival.tour
	if (!next) return { title, body: t(`${K}.tourDone`) }
	return {
		title,
		body: t(`${K}.nextStop`, {
			next: joined(next.name, distance(next.distanceMeters, language)),
		}),
	}
}

// `categoricalTitle`: the push's own title for its code. A destination keeps it (« Nouvelle
// destination », or « En route » to the next point of a Tournée), and so does an assignment, a
// team move or a Tournée edit, whose body names the Moyen.
export function notificationText(
	content: NotificationContent,
	t: Translate,
	language: string,
	categoricalTitle = '',
): NotificationText {
	switch (content.kind) {
		case 'alert':
			return alertText(content, t, language)
		case 'message':
			return { title: messageNotificationTitle(content, t), body: messagePreviewText(content, t) }
		case 'destination':
			return content.removed
				? { title: t('field.notifications.push.unassigned.title'), body: content.name ?? '' }
				: {
						title: categoricalTitle || t('field.notifications.push.dispatch.title'),
						body: joined(content.name, distance(content.distanceMeters, language)),
					}
		case 'arrival':
			return arrivalText(content, t, language)
		case 'status':
			return {
				title: t(`${K}.statusTitle`, { status: resolveAssetStatusLabel(t, content.status) }),
				body: content.changedBy
					? t(`${K}.changedBy`, { name: content.changedBy })
					: t(`${K}.changedByCoordination`),
			}
		case 'asset':
			return { title: categoricalTitle, body: content.assetName }
	}
}
