import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { TouchableOpacity } from 'react-native'

import type { SosApi } from '../hooks/useSos'
import type { SosHoldApi } from '../hooks/useSosHold'
import { fontFamily, fontSize, shadow, themedStyles } from '../theme'
import { BottomSheet } from './BottomSheet'
import { SosBanner } from './SosBanner'
import { SosButton, useSosButtonStyles } from './SosButton'
import { Text } from './Text'

// The SOS at its fixed place on the map. Once a SOS is open (or waiting for the
// network), the same spot reads « Envoyé » (« En attente » while queued: never
// "sent" before the server has it) and opens the SOS state, where « Lever » keeps its
// confirmation.
export function MapSosSlot({ sos, hold }: { sos: SosApi; hold: SosHoldApi }) {
	const styles = useStyles()
	const sosButtonStyles = useSosButtonStyles()
	const { t } = useTranslation()
	const [stateOpen, setStateOpen] = useState(false)

	if (sos.view.kind === 'none' || sos.view.kind === 'refused') {
		return <SosButton onPressIn={hold.press} onPressOut={hold.release} onMeasure={hold.measure} />
	}
	const queued = sos.view.kind === 'queued'
	return (
		<>
			<TouchableOpacity
				onPress={() => setStateOpen(true)}
				accessibilityRole="button"
				accessibilityLabel={queued ? t('field.sos.queuedOpenLabel') : t('field.sos.sentOpenLabel')}
				testID="sos-state-button"
				style={[sosButtonStyles.button, styles.sent]}
			>
				<Text style={styles.sentLabel} numberOfLines={1}>
					{queued ? t('field.sos.queuedButton') : t('field.sos.sentButton')}
				</Text>
			</TouchableOpacity>
			<BottomSheet visible={stateOpen} onClose={() => setStateOpen(false)}>
				<SosBanner
					view={sos.view}
					liftFailed={sos.liftFailed}
					onLift={(id) => void sos.lift(id)}
					onDismissRefused={(entryId) => void sos.dismissRefused(entryId)}
				/>
			</BottomSheet>
		</>
	)
}

const useStyles = themedStyles((colors) => ({
	sent: {
		paddingHorizontal: 0,
		backgroundColor: colors.card,
		borderWidth: 2,
		borderColor: colors.destructive,
		...shadow.md,
	},
	sentLabel: {
		color: colors.dangerText,
		fontSize: fontSize.sm,
		fontFamily: fontFamily.bold,
	},
}))
