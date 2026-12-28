import { Image, View } from 'react-native'
import { Text } from './Text'

import { getOrgInitials } from '../lib/org-initials'
import { fontFamily, radius, themedStyles } from '../theme'

interface Props {
	name: string
	tag: string
	logoUrl: string | null
	size?: number
}

// Generic org avatar block — logo when the Organization has one,
// initials (its `tag`, same convention as apps/command's OrgHeaderSummary/
// OrgSidebarNav — CONTEXT.md's Organization has no dedicated "initials"
// field, `tag` doubles as one everywhere else this is already shown) in a
// colored square otherwise. Decorative either way (the row's own text
// already names the Organization next to it), so neither branch exposes
// its own accessibilityLabel — screen readers skip straight to that text.
export function OrgAvatar({ name, tag, logoUrl, size = 40 }: Props) {
	const styles = useStyles()
	const box = { width: size, height: size, borderRadius: radius.md }

	if (logoUrl) {
		return (
			<Image
				source={{ uri: logoUrl }}
				style={[styles.image, box]}
				accessible={false}
				accessibilityLabel={name}
			/>
		)
	}

	return (
		<View style={[styles.initials, box]} accessible={false}>
			<Text style={[styles.initialsText, { fontSize: size * 0.4 }]} numberOfLines={1}>
				{getOrgInitials(tag)}
			</Text>
		</View>
	)
}

const useStyles = themedStyles((colors) => ({
	image: { backgroundColor: colors.muted },
	initials: {
		backgroundColor: colors.primaryDeep,
		alignItems: 'center',
		justifyContent: 'center',
	},
	initialsText: {
		fontFamily: fontFamily.bold,
		color: colors.primaryForeground,
	},
}))
