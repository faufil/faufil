import { Footprints } from 'lucide-react-native'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import type { FieldOutboxApi } from '../hooks/useFieldOutbox'
import type { usePositionTracking } from '../hooks/usePositionTracking'
import type { SoloOutingApi } from '../hooks/useSoloOuting'
import { useSustained } from '../hooks/useSustained'
import type { LiaisonStatus } from '../lib/liaison'
import { resolveMePositionWarning } from '../lib/me-position-warning'
import { resolveTransmissionBadge } from '../lib/transmission-badge'
import { MeActionRow } from './MeActionRow'
import { MePositionRow } from './MePositionRow'
import { TransmissionDetailSheet } from './TransmissionDetailSheet'

// One minute: the first seconds after launch, before the first send, are not news.
export const POSITION_WARNING_DELAY_MS = 60_000

interface Props {
	operationId: string
	tracking: Pick<
		ReturnType<typeof usePositionTracking>,
		'permission' | 'lastReading' | 'lastReportedAt' | 'hasSentSinceLaunch' | 'isSending' | 'sendNow'
	>
	liaisonStatus: LiaisonStatus
	isPaused: boolean
	operationClosed: boolean
	outbox: FieldOutboxApi
	solo: SoloOutingApi
	onStartSolo: () => void
}

// Maquette 11, two independent rows in the Moi card, between the status and
// « Changer de moyen »: the position that no longer leaves, then « Partir en solo ».
// Built in MainTabs, which owns the tracking, the Liaison and the Sortie en solo.
export function MeCardRows(props: Props) {
	const { tracking, isPaused, solo } = props
	const { t } = useTranslation()
	const [detailOpen, setDetailOpen] = useState(false)
	const locationDenied = tracking.permission === 'denied'
	const badge = resolveTransmissionBadge({
		isPaused,
		hasKnownSend: tracking.lastReportedAt != null,
		hasSentSinceLaunch: tracking.hasSentSinceLaunch,
		liaisonStatus: props.liaisonStatus,
	})
	const warning = resolveMePositionWarning({
		badge,
		operationClosed: props.operationClosed,
		locationDenied,
	})
	const shown = useSustained(warning !== null, POSITION_WARNING_DELAY_MS)
	// Same rule as the map's `SoloStartFab`.
	const canStartSolo = solo.enabled && !solo.outing && !solo.endQueued
	return (
		<>
			{shown && warning && (
				<MePositionRow
					warning={warning}
					lastReportedAt={tracking.lastReportedAt}
					onPress={() => setDetailOpen(true)}
				/>
			)}
			{canStartSolo && (
				<MeActionRow
					icon={Footprints}
					label={t('field.soloOuting.start')}
					onPress={props.onStartSolo}
					testID="me-solo-start"
				/>
			)}
			<TransmissionDetailSheet
				visible={detailOpen}
				onClose={() => setDetailOpen(false)}
				operationId={props.operationId}
				lastReading={tracking.lastReading}
				lastReportedAt={tracking.lastReportedAt}
				isSending={tracking.isSending}
				isPaused={isPaused}
				onSendNow={tracking.sendNow}
				locationPermissionDenied={locationDenied}
				outbox={props.outbox}
			/>
		</>
	)
}
