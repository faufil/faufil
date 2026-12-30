import { UserX } from 'lucide-react-native'
import { View } from 'react-native'

import { statusTextColor } from '../lib/status-text-color'
import { fontFamily, spacing, themedStyles, useTheme } from '../theme'
import { Text } from './Text'

interface Props {
	statusColor: string
	statusLabel: string
	crewLine: string
	// « Sans utilisateur » when nobody is on the Moyen (capture 15), drawn after its icon.
	noUserLabel: string | null
}

// The line under a « Sur le terrain » row's name: « Statut · équipage », or
// « Statut · [icône] Sans utilisateur ». The row speaks it as a whole.
export function AssetRowSecondary({ statusColor, statusLabel, crewLine, noUserLabel }: Props) {
	const styles = useStyles()
	const { scheme, colors } = useTheme()
	const status = (
		<Text style={[styles.status, { color: statusTextColor(statusColor, scheme, colors) }]}>
			{statusLabel}
		</Text>
	)
	if (noUserLabel) {
		return (
			<View style={styles.line}>
				{status}
				<Text style={styles.secondary}>{' · '}</Text>
				<UserX size={15} color={colors.mutedForeground} />
				<Text style={[styles.secondary, styles.noUser]} numberOfLines={1}>
					{noUserLabel}
				</Text>
			</View>
		)
	}
	return (
		<Text style={styles.secondary}>
			{status}
			{crewLine ? ` · ${crewLine}` : null}
		</Text>
	)
}

const useStyles = themedStyles((colors) => ({
	line: { flexDirection: 'row', alignItems: 'center' },
	secondary: { fontSize: 14, color: colors.mutedForeground },
	status: { fontSize: 14, fontFamily: fontFamily.bold },
	noUser: { flexShrink: 1, marginLeft: spacing[1] },
}))
