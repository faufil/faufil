import { useTranslation } from 'react-i18next'
import { TouchableOpacity, View } from 'react-native'

import { fontFamily, fontSize, radius, spacing, themedStyles } from '../theme'
import { BottomSheet } from './BottomSheet'
import {
	type JoinInvitation,
	JoinInvitationSummary,
	ReportAbuseLink,
} from './JoinInvitationDetails'
import { Text } from './Text'

interface Props {
	invitation: JoinInvitation | null
	onClose: () => void
	onJoin: () => void
}

// An invitation to a trial Operation, received by email and accepted in the app.
// Before joining, the person reads what the QR code shows: who invites, what joining
// shares and for how long, and how to report abuse.
export function TrialInvitationSheet({ invitation, onClose, onJoin }: Props) {
	const styles = useStyles()
	const { t } = useTranslation()
	return (
		<BottomSheet visible={invitation !== null} onClose={onClose}>
			{invitation ? (
				<View style={styles.content} testID="trial-invitation-sheet">
					<JoinInvitationSummary invitation={invitation} />
					<TouchableOpacity
						style={styles.button}
						onPress={onJoin}
						accessibilityRole="button"
						testID="trial-invitation-join"
					>
						<Text style={styles.buttonText}>{t('field.joinOperation.confirm')}</Text>
					</TouchableOpacity>
					<ReportAbuseLink invitation={invitation} />
				</View>
			) : null}
		</BottomSheet>
	)
}

const useStyles = themedStyles((colors) => ({
	content: { gap: spacing[4], paddingBottom: spacing[2] },
	button: {
		backgroundColor: colors.primary,
		borderRadius: radius.md,
		minHeight: 52,
		alignItems: 'center',
		justifyContent: 'center',
	},
	buttonText: {
		color: colors.primaryForeground,
		fontSize: fontSize.base,
		fontFamily: fontFamily.semibold,
	},
}))
