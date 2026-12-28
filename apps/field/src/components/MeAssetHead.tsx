import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { buildAssignmentSecondLine, buildCrewWithSelfLine } from '../lib/assignment-summary'
import type { CrewPerson } from '../lib/crew-stack'
import type { RouterOutputs } from '../lib/trpc'
import { fontFamily, fontSize, spacing, themedStyles } from '../theme'
import { AssetTypeRing } from './AssetTypeRing'
import { CrewAvatars } from './CrewAvatars'
import { Text } from './Text'

type Assignment = NonNullable<RouterOutputs['assignment']['myCurrent']>

interface Props {
	assignment: Assignment
	// Everyone on the caller's Moyen, the caller included.
	crew: readonly CrewPerson[]
	statusColor: string
}

// The head of the Moi card (maquette 01, 02): the Type icon ringed in the status
// color, the name, « Type · Équipe ». With two or more on board, « Vous et Joël
// Grange » and their photos; alone, no line.
export function MeAssetHead({ assignment, crew, statusColor }: Props) {
	const styles = useStyles()
	const { t } = useTranslation()
	const self = crew.filter((person) => person.userId === assignment.userId)
	const others = crew.filter((person) => person.userId !== assignment.userId)
	const crewLine = buildCrewWithSelfLine(
		t,
		others.map((person) => person.userName),
	)
	return (
		<View style={styles.head}>
			<AssetTypeRing icon={assignment.assetTypeIcon} statusColor={statusColor} size="large" />
			<View style={styles.identity}>
				<Text style={styles.name}>{assignment.assetName}</Text>
				<Text style={styles.secondary}>
					{buildAssignmentSecondLine({
						t,
						teamName: assignment.teamName,
						typeLabel: assignment.assetTypeName,
					})}
				</Text>
				{crewLine && <Text style={styles.crew}>{crewLine}</Text>}
			</View>
			{crewLine && <CrewAvatars crew={[...self, ...others]} size={36} />}
		</View>
	)
}

const useStyles = themedStyles((colors) => ({
	head: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: spacing[4] },
	identity: { flex: 1, minWidth: 0, gap: 3 },
	name: {
		fontSize: 22,
		lineHeight: 26,
		fontFamily: fontFamily.heading.bold,
		color: colors.foreground,
	},
	secondary: { fontSize: fontSize.base, color: colors.mutedForeground },
	crew: { fontSize: fontSize.base, color: colors.foreground },
}))
