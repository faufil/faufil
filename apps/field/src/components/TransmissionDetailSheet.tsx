import { generateId } from '@faufil/domain'
import { useQuery } from '@tanstack/react-query'
import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { TouchableOpacity, View } from 'react-native'

import type { FieldOutboxApi } from '../hooks/useFieldOutbox'
import { useRelativeTimeLabel } from '../hooks/useRelativeTimeLabel'
import { resolveAssetStatusLabel } from '../lib/asset-status-label'
import { formatClockTime } from '../lib/format-clock-time'
import type { LocationReading } from '../lib/location/types'
import { findResumeStatus, findStatusById } from '../lib/resume-and-send'
import { useTRPC } from '../lib/trpc'
import { fontFamily, fontSize, radius, spacing, themedStyles } from '../theme'
import { BottomSheet } from './BottomSheet'
import { InfoRow } from './InfoRow'
import { Text } from './Text'
import { Divider } from './TitledCard'

// Everything the old "Votre téléphone" card on the "Moi" tab showed
// (last send, battery), plus GPS accuracy (present on `LocationReading` but
// unused in any UI before this), plus "Envoyer ma position maintenant" and its
// resume-then-send confirmation, unchanged in behavior. This sheet fetches
// its own `assignment`/`statuses` — same queryKeys AssetScreen already polls,
// so React Query dedupes them into a cache hit whenever both tabs have been
// visited (AccountInfoCard's own comment sets this precedent) — rather than
// threading them down from MainTabs, since only the resume flow needs them.
//
// Deliberately self-contained rather than sharing AssetScreen's own resume
// state machine: the "Moi" tab is out of scope for this ticket (its own linked
// ticket removes that screen's copy once this one is live), so this duplicates
// a bounded slice of it instead of reaching into a screen this ticket must not
// change.
interface Props {
	visible: boolean
	onClose: () => void
	operationId: string
	lastReading: LocationReading | null
	lastReportedAt: Date | null
	isSending: boolean
	isPaused: boolean
	onSendNow: () => void
	// There is nothing to send without location permission: the button
	// is disabled and explains why, rather than trying and failing against a provider
	// that never started acquiring anything.
	locationPermissionDenied: boolean
	outbox: FieldOutboxApi
}

export function TransmissionDetailSheet({
	visible,
	onClose,
	operationId,
	lastReading,
	lastReportedAt,
	isSending,
	isPaused,
	onSendNow,
	locationPermissionDenied,
	outbox,
}: Props) {
	const styles = useStyles()
	const { t, i18n } = useTranslation()
	const trpc = useTRPC()

	const { data: assignment } = useQuery(
		trpc.assignment.myCurrent.queryOptions({ operationId }, { enabled: visible }),
	)
	const { data: statuses } = useQuery(
		trpc.assetStatus.list.queryOptions({ operationId }, { enabled: visible }),
	)

	const relativeLastSent = useRelativeTimeLabel(lastReportedAt)
	// Frozen absolute time while paused, same reasoning as the "Moi" tab's
	// own phone card (nothing transmits during a pause, so a relative counter
	// would keep climbing against a mark that no longer moves).
	const lastSentValue = isPaused
		? lastReportedAt
			? t('field.phone.lastSentAt', { time: formatClockTime(lastReportedAt, i18n.language) })
			: t('field.phone.never')
		: (relativeLastSent ?? t('field.phone.never'))

	const accuracyValue =
		lastReading?.accuracy != null
			? t('field.profile.transmissionAccuracyValue', { meters: Math.round(lastReading.accuracy) })
			: t('field.profile.transmissionAccuracyUnknown')
	const batteryValue =
		lastReading?.batteryLevel != null
			? `${lastReading.batteryLevel}%`
			: t('field.phone.batteryUnknown')

	// resume-then-send, same three outcomes (sent/queued/gave-up) and same
	// copy as AssetScreen's own confirmation sheet.
	const [resumeConfirmVisible, setResumeConfirmVisible] = useState(false)
	const [resumeFailed, setResumeFailed] = useState(false)
	const [resumeQueuedOffline, setResumeQueuedOffline] = useState(false)
	const resumeInFlightRef = useRef(false)

	const resumeStatus = findResumeStatus(statuses)
	const pausedStatus = findStatusById(statuses, assignment?.assetStatusId)

	function handleSendNow() {
		if (locationPermissionDenied) return
		if (!isPaused) {
			onSendNow()
			return
		}
		setResumeFailed(false)
		setResumeQueuedOffline(false)
		setResumeConfirmVisible(true)
	}

	async function handleConfirmResumeAndSend() {
		if (resumeInFlightRef.current) return
		resumeInFlightRef.current = true
		setResumeFailed(false)
		setResumeQueuedOffline(false)
		try {
			if (!resumeStatus) {
				setResumeFailed(true)
				return
			}
			const outcome = await outbox.submit({
				id: generateId(),
				kind: 'asset-set-status',
				operationId,
				statusId: resumeStatus.id,
				createdAt: Date.now(),
				status: 'pending',
				attempts: 0,
			})
			if (outcome.kind === 'gave-up' || (outcome.kind === 'queued' && !outcome.accepted)) {
				setResumeFailed(true)
				return
			}
			if (outcome.kind === 'queued') {
				setResumeQueuedOffline(true)
				return
			}
			onSendNow()
			setResumeConfirmVisible(false)
		} finally {
			resumeInFlightRef.current = false
		}
	}

	return (
		<>
			<BottomSheet visible={visible} onClose={onClose}>
				<Text style={styles.title}>{t('field.profile.transmissionSectionTitle')}</Text>
				<View style={styles.rows}>
					<InfoRow
						label={t('field.profile.transmissionFrequencyLabel')}
						value={t('field.profile.transmissionFrequencyValue')}
					/>
					<Divider />
					<InfoRow label={t('field.phone.lastSent')} value={lastSentValue} />
					<Divider />
					<InfoRow label={t('field.profile.transmissionAccuracyLabel')} value={accuracyValue} />
					<Divider />
					<InfoRow label={t('field.phone.battery')} value={batteryValue} />
				</View>

				<TouchableOpacity
					style={[
						styles.sendButton,
						(isSending || locationPermissionDenied) && styles.sendButtonDisabled,
					]}
					disabled={isSending || locationPermissionDenied}
					onPress={handleSendNow}
					accessibilityRole="button"
					accessibilityLabel={t('field.phone.sendNow')}
					accessibilityState={{ disabled: isSending || locationPermissionDenied }}
				>
					<Text style={styles.sendButtonText}>{t('field.phone.sendNow')}</Text>
				</TouchableOpacity>
				{/* States *why* the button above is disabled, rather than
				    leaving a greyed-out control to guess at. */}
				{locationPermissionDenied ? (
					<Text style={styles.sendDisabledHint} testID="transmission-send-disabled-hint">
						{t('field.phone.sendDisabledLocationDenied')}
					</Text>
				) : null}
			</BottomSheet>

			{/* The resume-then-send confirmation, stacked over the detail sheet
			    the same way AssetScreen stacks its own copy over the "Moi" tab. */}
			<BottomSheet visible={resumeConfirmVisible} onClose={() => setResumeConfirmVisible(false)}>
				<Text style={styles.title}>{t('field.phone.resumeTitle')}</Text>
				<Text style={styles.resumeBody}>
					{t('field.phone.resumeBody', {
						paused: pausedStatus ? resolveAssetStatusLabel(t, pausedStatus) : '',
						available: resumeStatus ? resolveAssetStatusLabel(t, resumeStatus) : '',
					})}
				</Text>
				{resumeFailed ? (
					<Text style={styles.resumeError} testID="transmission-resume-error">
						{t('field.phone.resumeError')}
					</Text>
				) : null}
				{resumeQueuedOffline ? (
					<Text style={styles.resumeError} testID="transmission-resume-queued-offline">
						{t('field.phone.resumeQueuedOffline')}
					</Text>
				) : null}
				<TouchableOpacity
					style={styles.sendButton}
					onPress={() => void handleConfirmResumeAndSend()}
					accessibilityRole="button"
					accessibilityLabel={t('field.phone.resumeConfirm')}
				>
					<Text style={styles.sendButtonText}>{t('field.phone.resumeConfirm')}</Text>
				</TouchableOpacity>
				<TouchableOpacity
					onPress={() => setResumeConfirmVisible(false)}
					accessibilityRole="button"
					accessibilityLabel={t('common.cancel')}
				>
					<Text style={styles.resumeCancel}>{t('common.cancel')}</Text>
				</TouchableOpacity>
			</BottomSheet>
		</>
	)
}

const useStyles = themedStyles((colors) => ({
	title: {
		fontSize: fontSize.lg,
		fontFamily: fontFamily.heading.bold,
		color: colors.foreground,
	},
	rows: { gap: spacing[3] },
	sendButton: {
		backgroundColor: colors.primaryDeep,
		borderRadius: radius.md,
		paddingVertical: spacing[3],
		alignItems: 'center',
	},
	sendButtonDisabled: { opacity: 0.5 },
	// Same hint style as ProfileScreen's own notifications-denied
	// explanation (`hint` there).
	sendDisabledHint: {
		fontSize: fontSize.xs,
		color: colors.mutedForeground,
		marginTop: spacing[2],
	},
	sendButtonText: {
		color: colors.onPrimaryDeep,
		fontSize: fontSize.base,
		fontFamily: fontFamily.semibold,
	},
	resumeBody: { fontSize: fontSize.sm, color: colors.foreground, marginTop: spacing[2] },
	resumeError: { color: colors.dangerText, fontSize: fontSize.sm, marginTop: spacing[2] },
	resumeCancel: {
		color: colors.mutedForeground,
		textAlign: 'center',
		fontSize: fontSize.sm,
		marginTop: spacing[3],
	},
}))
