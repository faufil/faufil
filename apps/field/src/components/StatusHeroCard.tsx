import type { AssetStatusCode } from '@faufil/domain'
import { useTranslation } from 'react-i18next'
import { TouchableOpacity, View } from 'react-native'

import { statusSurfaceColor } from '../lib/status-surface-color'
import { statusTextColor } from '../lib/status-text-color'
import { fontFamily, fontSize, radius, spacing, themedStyles, useTheme } from '../theme'
import { StatusOffRampBlock } from './StatusOffRampBlock'
import { Text } from './Text'

interface Props {
	label: string
	color: string
	code: AssetStatusCode | null
	// Resolved by the caller. Empty: no line (a destination is shown below the card).
	description: string
	disabled?: boolean
	// Tapping the block opens the full status drawer.
	onOpenDrawer: () => void
	// Inline off-ramp return: unavailable → available, out_of_service → available.
	onResume: () => void
	onSetAvailable: () => void
}

// The status block inside the Moi card (maquette 01–04). A plain status is one
// button on a faint wash of its color, with « Changer », which opens the drawer. The two
// off-ramps (Indisponible, Hors service) carry their own way back instead: « Reprendre »,
// « Remettre disponible ». Indisponible replaces the old PauseBanner on Moi.
export function StatusHeroCard(props: Props) {
	if (props.code === 'unavailable') {
		return (
			<StatusOffRampBlock
				label={props.label}
				color={props.color}
				body={props.description}
				disabled={props.disabled}
				actionLabelKey="field.asset.status.resume"
				onAction={props.onResume}
				paused
			/>
		)
	}
	if (props.code === 'out_of_service') {
		return (
			<StatusOffRampBlock
				label={props.label}
				color={props.color}
				body={props.description}
				disabled={props.disabled}
				actionLabelKey="field.asset.status.setAvailable"
				onAction={props.onSetAvailable}
				paused={false}
			/>
		)
	}
	return <PlainStatusBlock {...props} />
}

function PlainStatusBlock({ label, color, description, disabled, onOpenDrawer }: Props) {
	const styles = useStyles()
	const { scheme, colors } = useTheme()
	const { t } = useTranslation()
	return (
		<TouchableOpacity
			style={[styles.block, { backgroundColor: statusSurfaceColor(color, scheme, colors) }]}
			onPress={onOpenDrawer}
			disabled={disabled}
			accessibilityRole="button"
			accessibilityLabel={[label, description, t('field.asset.status.change')]
				.filter(Boolean)
				.join(', ')}
			accessibilityState={{ disabled }}
		>
			<View style={[styles.dot, { backgroundColor: color }]} />
			<View style={styles.text}>
				<Text style={[styles.label, { color: statusTextColor(color, scheme, colors) }]}>
					{label}
				</Text>
				{description ? <Text style={styles.description}>{description}</Text> : null}
			</View>
			<View style={styles.changePill}>
				<Text style={styles.changeText}>{t('field.asset.status.change')}</Text>
			</View>
		</TouchableOpacity>
	)
}

const useStyles = themedStyles((colors) => ({
	// Maquette 01: min 68 px, 10/10/10/16 padding, 10 px corners.
	block: {
		minHeight: 68,
		flexDirection: 'row',
		alignItems: 'center',
		gap: spacing[3],
		paddingVertical: 10,
		paddingLeft: spacing[4],
		paddingRight: 10,
		borderRadius: radius.lg,
	},
	dot: { width: 12, height: 12, borderRadius: 6, flexShrink: 0 },
	text: { flex: 1, gap: 2 },
	label: { fontSize: 19, fontFamily: fontFamily.bold },
	description: { fontSize: 14, color: colors.mutedText },
	changePill: {
		minHeight: 40,
		paddingHorizontal: 14,
		borderRadius: 20,
		backgroundColor: colors.card,
		justifyContent: 'center',
		flexShrink: 0,
	},
	changeText: { fontSize: fontSize.base, fontFamily: fontFamily.bold, color: colors.primaryStrong },
}))
