import { UserX } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { themedStyles, useTheme } from '../theme'
import type { AssetDetail } from './AssetDetailSheet'
import { Avatar } from './Avatar'
import { Text } from './Text'

// The crew of a Moyen tapped on the map, or « Sans utilisateur » when nobody is on it.
export function AssetDetailCrew({ crew }: { crew: AssetDetail['crew'] }) {
	const styles = useStyles()
	const { t } = useTranslation()
	const { colors } = useTheme()
	if (crew.length === 0) {
		return (
			<View style={styles.crewRow}>
				<UserX size={22} color={colors.mutedForeground} />
				<Text style={styles.noUser}>{t('field.team.noUser')}</Text>
			</View>
		)
	}
	return crew.map((member, index) => (
		<View key={`${member.userName}-${index}`} style={styles.crewRow}>
			{/* The photo, initials without one (maquette 06). */}
			<Avatar name={member.userName} imageUrl={member.userImage} size={40} decorative />
			<Text style={styles.crewName} numberOfLines={1}>
				{member.userName}
			</Text>
		</View>
	))
}

const useStyles = themedStyles((colors) => ({
	crewRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
	crewName: { flex: 1, fontSize: 16, color: colors.foreground },
	noUser: { flex: 1, fontSize: 16, color: colors.mutedForeground },
}))
