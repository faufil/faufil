import { Footprints } from 'lucide-react-native'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { useLargeText } from '../hooks/useLargeText'
import { fontFamily, fontSize, spacing, themedStyles, useTheme } from '../theme'
import { SoloOutingActions } from './SoloOutingActions'
import { SoloOutingCompactCard } from './SoloOutingCompactCard'
import {
	type SoloOutingCardProps,
	type SoloOutingContent,
	SoloProgressLine,
	SoloReminderWarnings,
	soloIconColor,
	useSoloOutingContent,
	useSoloOutingDetail,
} from './SoloOutingContent'
import { Text } from './Text'

// A Sortie en solo on one line above the tab bar: next question, answer, rest behind « ⋯ ».
// At a large system text size, the compact card that keeps to a quarter of the screen.
export function SoloOutingCard(props: SoloOutingCardProps) {
	return useLargeText() ? <SoloOutingCompactCard {...props} /> : <RegularCard {...props} />
}

function RegularCard({ solo, outing, onOpenOptions }: SoloOutingCardProps) {
	const { colors } = useTheme()
	const content = useSoloOutingContent(solo, outing)
	const Icon = content.icon
	const due = content.tone === 'due'
	const detail = useSoloOutingDetail(solo, content.detail)
	return (
		<View testID="solo-outing-banner">
			<SoloReminderWarnings solo={solo} />
			<SoloProgressLine remaining={content.remaining} />
			<Card
				tone={content.tone}
				icon={<Icon size={20} color={soloIconColor(colors)[content.tone]} />}
				label={content.label}
				title={content.title}
				detail={detail}
				detailTestID={solo.checkInPending ? 'solo-check-in-pending' : undefined}
			>
				<SoloOutingActions
					solo={solo}
					endAsked={due && solo.nextReminderKind === 'end'}
					due={due}
					onOpenOptions={onOpenOptions}
				/>
			</Card>
		</View>
	)
}

// The end is given but the server has not received it: the Sortie must not look closed yet.
export function SoloEndQueuedNotice() {
	const { colors } = useTheme()
	const { t } = useTranslation()
	return (
		<Card
			tone="ok"
			icon={<Footprints size={20} color={colors.primary} />}
			label={t('field.soloOuting.bannerTitle')}
			title={null}
			detail={t('field.soloOuting.endPending')}
			detailTestID="solo-end-pending"
		/>
	)
}

function Card(props: {
	tone: SoloOutingContent['tone']
	icon: ReactNode
	label: string
	title: string | null
	detail: string | null
	detailTestID?: string
	children?: ReactNode
}) {
	const styles = useStyles()
	const due = props.tone === 'due'
	return (
		<View style={[styles.card, due && styles.cardDue]}>
			<View style={[styles.badge, styles[`badge_${props.tone}`]]}>{props.icon}</View>
			<View style={styles.text}>
				<Text style={[styles.label, due && styles.dueText]}>{props.label}</Text>
				{props.title !== null && (
					<Text style={[styles.title, due && styles.dueText]}>{props.title}</Text>
				)}
				{props.detail !== null && (
					<Text style={[styles.detail, due && styles.dueText]} testID={props.detailTestID}>
						{props.detail}
					</Text>
				)}
			</View>
			{props.children}
		</View>
	)
}

const useStyles = themedStyles((colors) => ({
	card: {
		flexDirection: 'row',
		alignItems: 'center',
		gap: spacing[2],
		backgroundColor: colors.card,
		borderTopWidth: 1,
		borderTopColor: colors.border,
		paddingVertical: spacing[2],
		paddingHorizontal: spacing[3],
	},
	cardDue: { backgroundColor: colors.warningSurface, borderTopColor: colors.warningDivider },
	badge: {
		width: 36,
		height: 36,
		borderRadius: 18,
		alignItems: 'center',
		justifyContent: 'center',
	},
	badge_ok: { backgroundColor: colors.primarySurface },
	badge_due: { backgroundColor: colors.warning },
	badge_offline: { backgroundColor: colors.muted },
	text: { flex: 1 },
	label: {
		fontSize: fontSize.xs,
		fontFamily: fontFamily.semibold,
		color: colors.mutedForeground,
	},
	title: {
		fontSize: fontSize.base,
		fontFamily: fontFamily.bold,
		color: colors.foreground,
	},
	detail: { fontSize: fontSize.xs, color: colors.mutedForeground },
	dueText: { color: colors.warningText },
}))
