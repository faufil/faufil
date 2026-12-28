import type { IconName } from '@faufil/domain'
import { Truck } from 'lucide-react-native'
import { View } from 'react-native'

import { ICON_COMPONENTS } from '../lib/icons'
import { statusTextColor } from '../lib/status-text-color'
import { themedStyles, useTheme } from '../theme'

interface Props {
	// Undefined from a server older than the field: the default icon then.
	icon: IconName | undefined
	statusColor: string
	size: 'large' | 'small'
}

const SIZES = {
	large: { box: 56, border: 3, icon: 26 },
	small: { box: 40, border: 2, icon: 19 },
} as const

// A Moyen's Type icon, ringed in its status color, as on the Map (maquette 01–04):
// 56 px at the head of the Moi card, 40 px on a « Sur le terrain » row.
export function AssetTypeRing({ icon, statusColor, size }: Props) {
	const styles = useStyles()
	const { scheme, colors } = useTheme()
	const Icon = (icon && ICON_COMPONENTS[icon]) || Truck
	const { box, border, icon: iconSize } = SIZES[size]
	const color = statusTextColor(statusColor, scheme, colors)
	return (
		<View
			style={[
				styles.ring,
				{ width: box, height: box, borderRadius: box / 2, borderWidth: border, borderColor: color },
			]}
		>
			<Icon size={iconSize} color={color} />
		</View>
	)
}

const useStyles = themedStyles((colors) => ({
	ring: {
		backgroundColor: colors.card,
		alignItems: 'center',
		justifyContent: 'center',
		flexShrink: 0,
	},
}))
