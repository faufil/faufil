import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { TouchableOpacity } from 'react-native'

import { useInternetChannel } from '../hooks/useSends'
import type { SosApi } from '../hooks/useSos'
import type { SosHoldApi } from '../hooks/useSosHold'
import { fontFamily, fontSize, shadow, themedStyles } from '../theme'
import { BottomSheet } from './BottomSheet'
import { SosBanner } from './SosBanner'
import { SosButton, useSosButtonStyles } from './SosButton'
import { Text } from './Text'

// The SOS at its fixed place on the map. Once pressed, the same spot reads « Reçu » (« En
// attente », « Non parti » without network: never before the server has it) and opens its state.
export function MapSosSlot({ sos, hold }: { sos: SosApi; hold: SosHoldApi }) {
	const styles = useStyles()
	const sosButtonStyles = useSosButtonStyles()
	const { t } = useTranslation()
	const [stateOpen, setStateOpen] = useState(false)
	const offline = useInternetChannel() === 'offline'

	if (sos.view.kind === 'none' || sos.view.kind === 'refused') {
		return <SosButton onPressIn={hold.press} onPressOut={hold.release} onMeasure={hold.measure} />
	}
	const state = sos.view.kind !== 'queued' ? 'sent' : offline ? 'blocked' : 'queued'
	return (
		<>
			<TouchableOpacity
				onPress={() => setStateOpen(true)}
				accessibilityRole="button"
				accessibilityLabel={t(`field.sos.${state}OpenLabel`)}
				testID="sos-state-button"
				style={[sosButtonStyles.button, styles.sent]}
			>
				<Text style={styles.sentLabel} numberOfLines={1}>
					{t(`field.sos.${state}Button`)}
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
