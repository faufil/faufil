import { Siren } from 'lucide-react-native'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { TouchableOpacity, View } from 'react-native'

import { useAnnounceOnAppear } from '../hooks/useAnnounceOnAppear'
import { type SosView, sosBannerDetails } from '../lib/sos-kept-view'
import { fontFamily, fontSize, spacing, themedStyles, useTheme } from '../theme'
import { Text } from './Text'

interface Props {
	view: SosView
	liftFailed: boolean
	onLift: (alertId: string) => void
	onDismissRefused: (entryId: string) => void
}

type Key = 'queued' | 'sent' | 'acknowledged' | 'refused'

function keyOf(view: SosView): Key | null {
	switch (view.kind) {
		case 'queued':
		case 'sent':
		case 'acknowledged':
		case 'refused':
			return view.kind
		case 'none':
			return null
	}
}

// The standing SOS state, above the tab bar on every tab (and above the
// status banner). It never says "sent" before the server has it: `queued` is its own wording.
export function SosBanner({ view, liftFailed, onLift, onDismissRefused }: Props) {
	const styles = useStyles()
	const { colors } = useTheme()
	const { t } = useTranslation()
	const [confirming, setConfirming] = useState(false)

	const key = keyOf(view)
	useAnnounceOnAppear(
		key ? `${t(`field.sos.${key}Title`)}. ${t(`field.sos.${key}Body`)}` : null,
		'assertive',
	)
	if (key === null) return null

	const { alertId, note } = sosBannerDetails(view, liftFailed)
	return (
		<View
			style={styles.container}
			accessibilityRole="alert"
			accessibilityLiveRegion="assertive"
			testID="sos-banner"
		>
			<Siren size={22} color={colors.destructiveForeground} />
			<View style={styles.text}>
				<Text style={styles.title}>{t(`field.sos.${key}Title`)}</Text>
				<Text style={styles.body}>
					{confirming ? t('field.sos.liftConfirmBody') : t(`field.sos.${key}Body`)}
				</Text>
				{note && <Text style={styles.body}>{t(`field.sos.${note}`)}</Text>}
			</View>
			{view.kind === 'refused' && (
				<TouchableOpacity
					onPress={() => onDismissRefused(view.entryId)}
					accessibilityRole="button"
					testID="sos-dismiss"
					style={styles.action}
				>
					<Text style={styles.actionLabel}>{t('field.sos.dismiss')}</Text>
				</TouchableOpacity>
			)}
			{alertId !== null && !confirming && (
				<TouchableOpacity
					onPress={() => setConfirming(true)}
					accessibilityRole="button"
					testID="sos-lift"
					style={styles.action}
				>
					<Text style={styles.actionLabel}>{t('field.sos.lift')}</Text>
				</TouchableOpacity>
			)}
			{alertId !== null && confirming && (
				<View style={styles.confirmRow}>
					<TouchableOpacity
						onPress={() => {
							setConfirming(false)
							onLift(alertId)
						}}
						accessibilityRole="button"
						testID="sos-lift-confirm"
						style={styles.action}
					>
						<Text style={styles.actionLabel}>{t('field.sos.liftConfirm')}</Text>
					</TouchableOpacity>
					<TouchableOpacity
						onPress={() => setConfirming(false)}
						accessibilityRole="button"
						testID="sos-lift-cancel"
						style={styles.action}
					>
						<Text style={styles.actionLabel}>{t('field.sos.liftCancel')}</Text>
					</TouchableOpacity>
				</View>
			)}
		</View>
	)
}

const useStyles = themedStyles((colors) => ({
	container: {
		flexDirection: 'row',
		alignItems: 'center',
		gap: spacing[3],
		backgroundColor: colors.dangerFill,
		paddingVertical: spacing[2],
		paddingHorizontal: spacing[4],
	},
	text: { flex: 1, gap: 2 },
	title: {
		fontSize: fontSize.sm,
		fontFamily: fontFamily.bold,
		color: colors.destructiveForeground,
	},
	body: {
		fontSize: fontSize.xs,
		fontFamily: fontFamily.normal,
		color: colors.destructiveForeground,
	},
	action: {
		minHeight: 44,
		justifyContent: 'center',
		paddingHorizontal: spacing[2],
	},
	actionLabel: {
		fontSize: fontSize.sm,
		fontFamily: fontFamily.bold,
		color: colors.destructiveForeground,
		textDecorationLine: 'underline',
	},
	confirmRow: { flexDirection: 'row' },
}))
