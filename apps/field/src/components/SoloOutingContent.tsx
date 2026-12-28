import { Bell, Footprints, type LucideIcon, WifiOff } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { Linking, View } from 'react-native'

import { useNow } from '../hooks/useNow'
import { useExtensionNote } from '../hooks/useSoloExtend'
import type { SoloOutingApi } from '../hooks/useSoloOuting'
import { formatClockTime } from '../lib/format-clock-time'
import type { ScheduledOuting } from '../lib/solo-outing-schedule'
import { type ThemeColors, themedStyles } from '../theme'
import { ExactAlarmBanner, ReminderWarning } from './ExactAlarmBanner'

export interface SoloOutingCardProps {
	solo: SoloOutingApi
	outing: ScheduledOuting
	onOpenOptions: () => void
}

export interface SoloOutingContent {
	tone: 'ok' | 'due' | 'offline'
	icon: LucideIcon
	label: string
	title: string
	detail: string | null
	// The share of the Check-in interval still ahead, drawn as the line on top of the card.
	remaining: number | null
}

// What the Sortie en solo card says, at any text size.
export function useSoloOutingContent(
	solo: SoloOutingApi,
	outing: ScheduledOuting,
): SoloOutingContent {
	const { t, i18n } = useTranslation()
	const now = useNow()
	const clock = (date: Date | null) => (date ? formatClockTime(date, i18n.language) : '')
	const reminderAt = solo.nextReminderAt
	const isEnd = solo.nextReminderKind === 'end'

	if (solo.noNetworkUntil && solo.noNetworkUntil.getTime() > now) {
		return {
			tone: 'offline',
			icon: WifiOff,
			label: t('field.soloOuting.noNetworkAnnounced'),
			title: t('field.soloOuting.noNetworkUntil', { time: clock(solo.noNetworkUntil) }),
			detail: null,
			remaining: null,
		}
	}
	if (solo.overdue) {
		// Past the grace delay there is no « before » left to promise.
		const missed = solo.alarmAt !== null && solo.alarmAt.getTime() <= now
		return {
			tone: 'due',
			icon: Bell,
			label: t('field.soloOuting.checkInDue'),
			title: t(isEnd ? 'field.soloOuting.endReminderTitle' : 'field.soloOuting.allGoodQuestion'),
			detail: missed
				? t(isEnd ? 'field.soloOuting.lateEnd' : 'field.soloOuting.lateCheckIn', {
						time: clock(reminderAt),
					})
				: t('field.soloOuting.answerBefore', { time: clock(solo.alarmAt) }),
			remaining: null,
		}
	}
	const leftMs = reminderAt ? Math.max(0, reminderAt.getTime() - now) : null
	return {
		tone: 'ok',
		icon: Footprints,
		label: t('field.soloOuting.bannerTitle'),
		title: t(isEnd ? 'field.soloOuting.nextEnd' : 'field.soloOuting.nextCheckIn', {
			time: clock(reminderAt),
		}),
		detail:
			leftMs === null
				? null
				: t('field.soloOuting.inMinutes', { minutes: Math.ceil(leftMs / 60_000) }),
		remaining:
			leftMs === null ? null : Math.min(1, leftMs / (outing.checkInIntervalMinutes * 60_000)),
	}
}

// A Check-in or an extension still in the queue is said rather than a countdown.
export function useSoloOutingDetail(solo: SoloOutingApi, detail: string | null): string | null {
	const { t } = useTranslation()
	const extensionNote = useExtensionNote(solo)
	return (solo.checkInPending ? t('field.soloOuting.checkInPending') : extensionNote) ?? detail
}

export const hasReminderWarning = (solo: SoloOutingApi) =>
	solo.notificationsDenied || solo.remindersFailed || solo.exactAlarmMissing

// What keeps a reminder from ringing, over the card.
export function SoloReminderWarnings({ solo }: { solo: SoloOutingApi }) {
	const { t } = useTranslation()
	return (
		<>
			{solo.notificationsDenied && (
				<ReminderWarning
					testID="solo-notifications-denied"
					message={t('field.soloOuting.notificationsDenied')}
					actionLabel={t('field.profile.notificationsOpenSettings')}
					onPress={() => void Linking.openSettings()}
				/>
			)}
			{solo.remindersFailed && (
				<ReminderWarning
					testID="solo-reminders-failed"
					message={t('field.soloOuting.remindersFailed')}
				/>
			)}
			{solo.exactAlarmMissing && <ExactAlarmBanner />}
		</>
	)
}

// The due icon sits on the `warning` badge, the others on a pale one.
export const soloIconColor = (colors: ThemeColors) =>
	({
		ok: colors.primary,
		due: colors.warningForeground,
		offline: colors.mutedForeground,
	}) as const

// The share of the Check-in interval still ahead, as a line across the top of the card.
export function SoloProgressLine({ remaining }: { remaining: number | null }) {
	const styles = useStyles()
	if (remaining === null) return null
	return (
		<View style={styles.track}>
			<View style={[styles.line, { width: `${remaining * 100}%` }]} />
		</View>
	)
}

const useStyles = themedStyles((colors) => ({
	track: { height: 3, backgroundColor: colors.border },
	line: { height: 3, backgroundColor: colors.primary },
}))
