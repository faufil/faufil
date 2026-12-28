import { View } from 'react-native'

import { type CrewPerson, crewStack } from '../lib/crew-stack'
import { fontFamily, themedStyles } from '../theme'
import { Avatar } from './Avatar'
import { Text } from './Text'

interface Props {
	crew: readonly CrewPerson[]
	size: number
}

// The crew's photos, overlapping (maquette 05). Hidden from the screen reader:
// the names are always written next to it, so each one is read once.
export function CrewAvatars({ crew, size }: Props) {
	const styles = useStyles()
	const { shown, hiddenCount } = crewStack(crew)
	if (shown.length === 0) return null
	const ring = { borderRadius: (size + 4) / 2, marginLeft: -size / 4 }
	return (
		<View
			testID="crew-avatars"
			style={[styles.row, { marginLeft: size / 4 }]}
			accessibilityElementsHidden
			importantForAccessibility="no-hide-descendants"
		>
			{shown.map((person) => (
				<View key={person.userId} style={[styles.ring, ring]}>
					<Avatar name={person.userName} imageUrl={person.userImage} size={size} decorative />
				</View>
			))}
			{hiddenCount > 0 && (
				<View style={[styles.ring, ring]}>
					<View style={[styles.more, { width: size, height: size, borderRadius: size / 2 }]}>
						<Text style={[styles.moreText, { fontSize: size * 0.36 }]} numberOfLines={1}>
							{`+${hiddenCount}`}
						</Text>
					</View>
				</View>
			)}
		</View>
	)
}

const useStyles = themedStyles((colors) => ({
	row: { flexDirection: 'row', alignItems: 'center', flexShrink: 0 },
	// A thin ring in the card's colour separates overlapping photos.
	ring: { borderWidth: 2, borderColor: colors.card, backgroundColor: colors.card },
	more: { alignItems: 'center', justifyContent: 'center', backgroundColor: colors.muted },
	moreText: { fontFamily: fontFamily.semibold, color: colors.foreground },
}))
