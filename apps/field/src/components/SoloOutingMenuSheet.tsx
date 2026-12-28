import { Clock, Flag, Plus, WifiOff } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { TouchableOpacity, View } from 'react-native'

import { type SoloExtendApi, useExtensionNote } from '../hooks/useSoloExtend'
import { formatClockTime } from '../lib/format-clock-time'
import { fontFamily, fontSize, radius, spacing, themedStyles } from '../theme'
import { BottomSheet } from './BottomSheet'
import { Row, Time } from './SoloMenuParts'
import { Text } from './Text'

interface Props {
	visible: boolean
	onClose: () => void
	onDismissed: () => void
	checkInAt: Date | null
	plannedEndAt: Date | null
	// An extension waiting for the network, or refused, is said here.
	extension: SoloExtendApi
	onExtend: () => void
	onNoNetwork: () => void
	onEnd: () => void
}

// « ⋯ » of a running Sortie: the two times, and the gestures that must not sit next to
// « Tout va bien ».
export function SoloOutingMenuSheet({
	visible,
	onClose,
	onDismissed,
	checkInAt,
	plannedEndAt,
	extension,
	onExtend,
	onNoNetwork,
	onEnd,
}: Props) {
	const styles = useStyles()
	const { t, i18n } = useTranslation()
	const clock = (at: Date) => formatClockTime(at, i18n.language)
	const extensionNote = useExtensionNote(extension)
	return (
		<BottomSheet visible={visible} onClose={onClose} onDismissed={onDismissed}>
			<Text style={styles.title}>{t('field.soloOuting.bannerTitle')}</Text>
			<View style={styles.times}>
				{checkInAt && (
					<Time icon={Clock} text={t('field.soloOuting.nextCheckIn', { time: clock(checkInAt) })} />
				)}
				{plannedEndAt && (
					<Time icon={Flag} text={t('field.soloOuting.nextEnd', { time: clock(plannedEndAt) })} />
				)}
			</View>
			{extensionNote && <Text style={styles.note}>{extensionNote}</Text>}
			<Row
				icon={Plus}
				label={t('field.soloOuting.extend')}
				onPress={onExtend}
				testID="solo-extend"
			/>
			<Row
				icon={WifiOff}
				label={t('field.soloOuting.noNetwork')}
				onPress={onNoNetwork}
				testID="solo-no-network"
			/>
			<Row icon={Flag} label={t('field.soloOuting.end')} onPress={onEnd} testID="solo-end" />
			<TouchableOpacity onPress={onClose} accessibilityRole="button" style={styles.close}>
				<Text style={styles.closeLabel}>{t('field.soloOuting.close')}</Text>
			</TouchableOpacity>
		</BottomSheet>
	)
}

const useStyles = themedStyles((colors) => ({
	title: {
		fontSize: fontSize.lg,
		fontFamily: fontFamily.heading.bold,
		color: colors.foreground,
	},
	times: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing[4] },
	note: { fontSize: fontSize.sm, color: colors.mutedForeground },
	close: {
		minHeight: 44,
		alignItems: 'center',
		justifyContent: 'center',
		borderRadius: radius.md,
		borderWidth: 1,
		borderColor: colors.border,
	},
	closeLabel: { fontSize: fontSize.base, color: colors.foreground },
}))
