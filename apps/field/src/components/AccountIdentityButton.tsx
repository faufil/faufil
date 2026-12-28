import { Camera } from 'lucide-react-native'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { TouchableOpacity, View } from 'react-native'

import { fontFamily, spacing, themedStyles, useTheme } from '../theme'
import { Avatar } from './Avatar'
import { ProfilePhotoSheet } from './ProfilePhotoSheet'
import { Text } from './Text'

interface Props {
	name: string
	email: string
	imageUrl: string | null
}

const SIZE = 64
const BADGE = 24

// The "Compte" card's identity row (avatar, name, e-mail), its own module
// so AccountInfoCard stays under the size ratchet. The whole row is one button that opens
// "Votre photo" (docs/design-refs/1998-photos-profil, 01 and 04).
export function AccountIdentityButton({ name, email, imageUrl }: Props) {
	const styles = useStyles()
	const { colors } = useTheme()
	const { t } = useTranslation()
	const [open, setOpen] = useState(false)
	// Mounted on the first tap, then kept for its closing animation: the sheet reads the
	// session and the server, which a screen rendered without them never needs.
	const [mounted, setMounted] = useState(false)
	return (
		<>
			<TouchableOpacity
				style={styles.row}
				onPress={() => {
					setMounted(true)
					setOpen(true)
				}}
				accessibilityRole="button"
				accessibilityLabel={t('field.profile.photo.editA11y')}
			>
				<View>
					<Avatar
						name={name}
						imageUrl={imageUrl}
						size={SIZE}
						backgroundColor={colors.avatarSurface}
						textColor={colors.foreground}
					/>
					<View style={styles.badge}>
						<Camera size={13} color={colors.onPrimaryDeep} />
					</View>
				</View>
				<View style={styles.text}>
					<Text style={styles.name} numberOfLines={1}>
						{name}
					</Text>
					<Text style={styles.email} numberOfLines={1}>
						{email}
					</Text>
					<Text style={styles.action} numberOfLines={1}>
						{t(imageUrl ? 'field.profile.photo.edit' : 'field.profile.photo.add')}
					</Text>
				</View>
			</TouchableOpacity>
			{mounted ? (
				<ProfilePhotoSheet
					visible={open}
					onClose={() => setOpen(false)}
					name={name}
					imageUrl={imageUrl}
				/>
			) : null}
		</>
	)
}

const useStyles = themedStyles((colors) => ({
	row: { flexDirection: 'row', alignItems: 'center', gap: spacing[4], minHeight: 44 },
	badge: {
		position: 'absolute',
		right: -2,
		bottom: -2,
		width: BADGE,
		height: BADGE,
		borderRadius: BADGE / 2,
		borderWidth: 2,
		borderColor: colors.card,
		backgroundColor: colors.primaryDeep,
		alignItems: 'center',
		justifyContent: 'center',
	},
	text: { flex: 1, gap: 2 },
	// 15.5/12.5 are the maquette's own literal values, off the fontSize scale.
	name: {
		fontSize: 15.5,
		fontFamily: fontFamily.semibold,
		color: colors.foreground,
	},
	email: { fontSize: 12.5, color: colors.mutedForeground },
	action: {
		fontSize: 13,
		fontFamily: fontFamily.semibold,
		color: colors.actionText,
	},
}))
