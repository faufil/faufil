import { useState } from 'react'
import { Image, View } from 'react-native'

import { getAuthToken } from '../lib/auth-client'
import { avatarImageSource } from '../lib/avatar-source'
import { getInitials } from '../lib/initials'
import { useOptionalServerProfile } from '../lib/server-profile'
import { fontFamily, themedStyles, useTheme } from '../theme'
import { Text } from './Text'

interface Props {
	// The person's display name — drives the initials fallback via getInitials().
	name: string
	// `user.image`. Null, not one of our uploads, or failing to load: initials.
	imageUrl: string | null
	size?: number
	// The Messages "gouttière" avatar wants a muted warm tint rather than
	// the default identity colours every other caller keeps.
	backgroundColor?: string
	textColor?: string
	// The name is written right next to it: the screen reader reads it there only.
	decorative?: boolean
}

// The field app's identity avatar: the user's photo when present, initials
// otherwise (an <Image> that fails must not leave a broken-image glyph). The
// photo route asks for a session, so the image is loaded with the token, and only from
// the server this session talks to (avatar-source.ts).
export function Avatar(props: Props) {
	const { name, imageUrl, size = 40, backgroundColor, textColor, decorative = false } = props
	const styles = useStyles()
	const { colors } = useTheme()
	const source = avatarImageSource(imageUrl, useOptionalServerProfile(), getAuthToken())
	// Remember *which* URL failed rather than a bare boolean, so a fresh URL
	// arriving after a previous failure is retried automatically (it isn't the one
	// that errored) — no effect needed to reset on prop change.
	const [failedUrl, setFailedUrl] = useState<string | null>(null)

	const circle = { width: size, height: size, borderRadius: size / 2 }

	if (source && source.uri !== failedUrl) {
		return (
			<Image
				source={source}
				style={[styles.image, circle]}
				onError={() => setFailedUrl(source.uri)}
				accessible={!decorative}
				accessibilityLabel={decorative ? undefined : name}
			/>
		)
	}

	return (
		<View
			style={[
				styles.initials,
				circle,
				{ backgroundColor: backgroundColor ?? colors.primarySurface },
			]}
			accessible={false}
			accessibilityElementsHidden={decorative}
			importantForAccessibility={decorative ? 'no-hide-descendants' : 'auto'}
		>
			<Text
				style={[
					styles.initialsText,
					{ fontSize: size * 0.4, color: textColor ?? colors.primaryStrong },
				]}
				numberOfLines={1}
			>
				{getInitials(name)}
			</Text>
		</View>
	)
}

const useStyles = themedStyles((colors) => ({
	image: { backgroundColor: colors.muted },
	initials: {
		alignItems: 'center',
		justifyContent: 'center',
	},
	initialsText: {
		fontFamily: fontFamily.bold,
		color: colors.primaryStrong,
	},
}))
