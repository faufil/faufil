import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { useAnnounceOnAppear } from '../hooks/useAnnounceOnAppear'
import { useInternetChannel } from '../hooks/useSends'
import { type SosView, sosBannerDetails } from '../lib/sos-kept-view'
import { sosPanel } from '../lib/sos-panel'
import { fontFamily, fontSize, spacing, themedStyles } from '../theme'
import { SosAction, SosChannelRow, SosPanelHead, sosHeadText } from './SosPanelParts'
import { Text } from './Text'

interface Props {
	view: SosView
	liftFailed: boolean
	onLift: (alertId: string) => void
	onDismissRefused: (entryId: string) => void
}

// The standing SOS, above the tab bar on every tab: a red head until the server confirmed
// (« SOS pas encore reçu », or « SOS non parti » when no channel can carry it), then green
// with the time and who took it in hand, and one row per channel that is set up. Every
// change of state is announced. It never says « reçu » before the server has it.
export function SosBanner({ view, liftFailed, onLift, onDismissRefused }: Props) {
	const styles = useStyles()
	const { t, i18n } = useTranslation()
	const [confirming, setConfirming] = useState(false)
	const panel = sosPanel(view, useInternetChannel())
	const [title, body] = panel ? sosHeadText(panel, t, i18n.language) : ['', '']
	useAnnounceOnAppear(panel ? `${title}. ${body}` : null, 'assertive')
	if (!panel) return null

	const { alertId, note } = sosBannerDetails(view, liftFailed)
	const shownBody = confirming ? t('field.sos.liftConfirmBody') : body
	return (
		<View style={styles.container} testID="sos-banner">
			<SosPanelHead panel={panel} title={title} body={shownBody} />
			<View style={styles.list}>
				{panel.rows.map((row) => (
					<SosChannelRow key={row.channel} row={row} />
				))}
				{note && <Text style={styles.note}>{t(`field.sos.${note}`)}</Text>}
				{view.kind === 'refused' && (
					<SosAction
						label={t('field.sos.dismiss')}
						testID="sos-dismiss"
						onPress={() => onDismissRefused(view.entryId)}
					/>
				)}
				{alertId !== null && !confirming && (
					<SosAction
						label={t('field.sos.lift')}
						testID="sos-lift"
						onPress={() => setConfirming(true)}
					/>
				)}
				{alertId !== null && confirming && (
					<View style={styles.confirmRow}>
						<SosAction
							label={t('field.sos.liftConfirm')}
							testID="sos-lift-confirm"
							onPress={() => {
								setConfirming(false)
								onLift(alertId)
							}}
						/>
						<SosAction
							label={t('field.sos.liftCancel')}
							testID="sos-lift-cancel"
							onPress={() => setConfirming(false)}
						/>
					</View>
				)}
			</View>
		</View>
	)
}

const useStyles = themedStyles((colors) => ({
	container: { backgroundColor: colors.card },
	list: { paddingHorizontal: spacing[4], paddingBottom: spacing[3], gap: spacing[2] },
	note: { fontSize: fontSize.sm, fontFamily: fontFamily.normal, color: colors.mutedText },
	confirmRow: { flexDirection: 'row', gap: spacing[2] },
}))
