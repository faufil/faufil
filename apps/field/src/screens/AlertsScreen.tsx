import { useQuery } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { BackHeader } from '../components/BackHeader'
import { OperationHeader } from '../components/OperationHeader'
import { useAlertRinger } from '../hooks/useAlertRinger'
import { useBackPress } from '../hooks/useBackPress'
import { useFieldSession } from '../hooks/useFieldSession'
import type { ResponderAlert } from '../hooks/useResponderAlerts'
import type { ResponderSoloOuting } from '../hooks/useResponderSoloOutings'
import { useTRPC } from '../lib/trpc'
import { themedStyles } from '../theme'
import { AlertDetail } from './alerts/AlertDetail'
import { AlertsList } from './alerts/AlertsList'
import { NewSosBanner } from './alerts/NewSosBanner'
import type { LocateAlert, Position } from './alerts/alert-format'
import { useAlertSelection } from './alerts/new-sos'
import { useAlertActions } from './alerts/useAlertActions'

interface Props {
	operationId: string
	operationName: string | undefined
	// `updatedAt` gives « Dernière mise à jour à 20:41 » when the Liaison is lost.
	responder: {
		alerts: ResponderAlert[]
		isLoading: boolean
		isError: boolean
		updatedAt: Date | null
		soloOutings?: ResponderSoloOuting[]
	}
	// The Liaison is lost: the list may be stale, so an empty one proves nothing.
	liaisonLost: boolean
	// This phone's last reading, for « à 1,2 km de vous ».
	me: Position | null
	// The Journal entry a tapped push carries: opens that Alerte's detail.
	openLogEntryId: string | null
	onLogEntryOpened: () => void
	// Centers the Map tab on the Alerte's last known position.
	onLocate: LocateAlert
	// The Alertes tab is the one on screen.
	focused: boolean
}

// The Responsable d'alerte's screen: the Alertes in progress, SOS
// first, each with « Prendre en charge » and « Carte » right on its card; those that ended
// recently; and whether this phone rings for them. It needs no Assignment, only the
// Operation. It draws its own header so a detail can put its back arrow there.
export function AlertsScreen({
	operationId,
	operationName,
	responder,
	liaisonLost,
	me,
	openLogEntryId,
	onLogEntryOpened,
	onLocate,
	focused,
}: Props) {
	const styles = useStyles()
	const { t } = useTranslation()
	const trpc = useTRPC()
	const actions = useAlertActions(operationId)
	const ringer = useAlertRinger()
	const { session } = useFieldSession()
	const { alerts, isLoading: loading, isError: failed, updatedAt } = responder
	const { shownId, select, newSos } = useAlertSelection(alerts, focused)

	// A tapped push names a Journal entry, not an Alerte.
	const fromPush = useQuery({
		...trpc.alert.forLogEntry.queryOptions({ logEntryId: openLogEntryId ?? '' }),
		enabled: openLogEntryId !== null,
		retry: false,
	})
	// Kept once resolved: a pushed Alerte may sit past the list's window (query off once used).
	const [pushed, setPushed] = useState<ResponderAlert | null>(null)
	useEffect(() => {
		if (openLogEntryId === null || fromPush.isPending) return
		if (fromPush.data) {
			setPushed(fromPush.data)
			select(fromPush.data.id)
		}
		onLogEntryOpened()
	}, [openLogEntryId, fromPush.isPending, fromPush.data, onLogEntryOpened, select])

	const detail =
		alerts.find((alert) => alert.id === shownId) ??
		(pushed && pushed.id === shownId ? pushed : undefined)
	useBackPress(shownId !== null && detail !== undefined, () => select(null))

	if (shownId !== null && detail) {
		return (
			<View style={styles.root}>
				<BackHeader
					label={t('field.tabs.alerts')}
					accessibilityLabel={t('field.alerts.back')}
					onPress={() => select(null)}
				/>
				{newSos && <NewSosBanner alert={newSos} onOpen={() => select(newSos.id)} />}
				<AlertDetail
					alert={detail}
					me={me}
					myUserId={session?.user.id ?? null}
					actions={actions}
					onLocate={onLocate}
				/>
			</View>
		)
	}

	return (
		<View style={styles.root}>
			<OperationHeader title={operationName} />
			<AlertsList
				{...{
					alerts,
					loading,
					failed,
					updatedAt,
					liaisonLost,
					me,
					ringer,
					actions,
					select,
					onLocate,
				}}
				soloOutings={responder.soloOutings ?? []}
			/>
		</View>
	)
}

const useStyles = themedStyles((colors) => ({
	root: { flex: 1, backgroundColor: colors.background },
}))
