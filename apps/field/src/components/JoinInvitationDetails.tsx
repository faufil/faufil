import { Clock, Flag, MapPin, PauseCircle } from 'lucide-react-native'
import type { ComponentType } from 'react'
import { useTranslation } from 'react-i18next'
import { TouchableOpacity, View } from 'react-native'

import { openAbuseReport } from '../lib/abuse-report'
import { fontFamily, fontSize, radius, spacing, themedStyles, useTheme } from '../theme'
import { OrgAvatar } from './OrgAvatar'
import { Text } from './Text'

// Read from `operationJoinLink.get`. Optional fields: an older server leaves them out.
export interface JoinInvitation {
	operationId: string
	operationName: string
	role: string
	organizationName: string | null
	organizationLogoUrl: string | null
	owningOrganizationName?: string | null
	owningOrganizationLogoUrl?: string | null
	trial?: boolean
}

type IconComponent = ComponentType<{ size?: number; color?: string }>

// What someone sees before joining through a link (or a trial invitation by
// email): who invites, then what joining shares and for how long.
export function JoinInvitationSummary({ invitation }: { invitation: JoinInvitation }) {
	const styles = useStyles()
	const { t } = useTranslation()
	const inviterName = invitation.organizationName ?? invitation.owningOrganizationName ?? null
	const inviterLogoUrl = invitation.organizationName
		? invitation.organizationLogoUrl
		: (invitation.owningOrganizationLogoUrl ?? null)
	const sharesPosition = invitation.role !== 'OBSERVER'

	const points: { key: string; icon: IconComponent }[] = [
		...(sharesPosition ? [{ key: 'position', icon: MapPin }] : []),
		...(invitation.trial ? [{ key: 'trial', icon: Clock }] : []),
		...(sharesPosition ? [{ key: 'pause', icon: PauseCircle }] : []),
	]

	return (
		<View style={styles.summary}>
			{inviterName ? (
				<OrgAvatar name={inviterName} tag={inviterName} logoUrl={inviterLogoUrl} size={72} />
			) : null}
			<View style={styles.heading}>
				<Text style={styles.invitedBy}>
					{inviterName
						? t('field.joinInvitation.invitedBy', { organization: inviterName })
						: t('field.joinInvitation.invited')}
				</Text>
				<Text style={styles.operationName} accessibilityRole="header">
					{invitation.operationName}
				</Text>
			</View>
			{points.length > 0 ? (
				<View style={styles.points}>
					{points.map((point) => (
						<InvitationPoint key={point.key} pointKey={point.key} icon={point.icon} />
					))}
				</View>
			) : null}
		</View>
	)
}

function InvitationPoint({ pointKey, icon: Icon }: { pointKey: string; icon: IconComponent }) {
	const styles = useStyles()
	const { colors } = useTheme()
	const { t } = useTranslation()
	return (
		<View style={styles.point}>
			<View accessible={false} importantForAccessibility="no-hide-descendants">
				<Icon size={22} color={colors.actionText} />
			</View>
			<View style={styles.pointText} accessible>
				<Text style={styles.pointTitle}>{t(`field.joinInvitation.${pointKey}.title`)}</Text>
				<Text style={styles.pointBody}>{t(`field.joinInvitation.${pointKey}.body`)}</Text>
			</View>
		</View>
	)
}

// Trial only.
export function ReportAbuseLink({ invitation }: { invitation: JoinInvitation }) {
	const styles = useStyles()
	const { colors } = useTheme()
	const { t } = useTranslation()
	if (!invitation.trial) return null
	return (
		<TouchableOpacity
			style={styles.reportAbuse}
			onPress={() => openAbuseReport(t, invitation.operationId)}
			accessibilityRole="link"
		>
			<View accessible={false} importantForAccessibility="no-hide-descendants">
				<Flag size={18} color={colors.actionText} />
			</View>
			<Text style={styles.reportAbuseText}>{t('field.joinInvitation.reportAbuse.label')}</Text>
		</TouchableOpacity>
	)
}

const useStyles = themedStyles((colors) => ({
	summary: { gap: spacing[4] },
	heading: { gap: spacing[1] },
	invitedBy: { fontSize: fontSize.base, color: colors.mutedForeground },
	operationName: {
		fontSize: fontSize['2xl'],
		fontFamily: fontFamily.heading.bold,
		color: colors.foreground,
	},
	points: {
		borderWidth: 1,
		borderColor: colors.border,
		borderRadius: radius.xl,
		backgroundColor: colors.card,
		padding: spacing[5],
		gap: spacing[5],
	},
	point: { flexDirection: 'row', gap: spacing[4] },
	pointText: { flex: 1, gap: spacing[1] },
	pointTitle: {
		fontSize: fontSize.base,
		fontFamily: fontFamily.semibold,
		color: colors.foreground,
	},
	pointBody: { fontSize: fontSize.base, color: colors.mutedForeground },
	reportAbuse: {
		flexDirection: 'row',
		alignItems: 'center',
		justifyContent: 'center',
		gap: spacing[2],
		minHeight: 44,
	},
	reportAbuseText: {
		fontSize: fontSize.base,
		color: colors.actionText,
		textDecorationLine: 'underline',
	},
}))
