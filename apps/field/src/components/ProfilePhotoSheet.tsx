import { Camera, ImageIcon, Trash2, X } from 'lucide-react-native'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Image, TouchableOpacity, View } from 'react-native'

import { useProfilePhoto } from '../hooks/useProfilePhoto'
import { type PickOutcome, choosePhotos, takePhoto } from '../lib/attachment-pickers'
import type { PickedFile } from '../lib/composer-files'
import { type PhotoChangeOutcome, removeProfilePhoto, saveProfilePhoto } from '../lib/profile-photo'
import { fontSize, spacing, themedStyles, useTheme } from '../theme'
import { Avatar } from './Avatar'
import { BottomSheet } from './BottomSheet'
import { SheetButton, SheetTitle } from './MapSheetParts'
import { Text } from './Text'

// "Votre photo" (docs/design-refs/1998-photos-profil, 02 to 04). Choose a photo,
// check it, then save: nothing leaves the phone before "Enregistrer". No cropping, the
// circle shows the centre. An error stays in the sheet, with the chosen photo still shown.

const PHOTO_SIDE = 1024
const SIZE = 160

interface Props {
	visible: boolean
	onClose: () => void
	name: string
	imageUrl: string | null
}

type Change = 'save' | 'remove'
const FAILED: Record<Change, string> = {
	save: 'field.profile.photo.failed',
	remove: 'field.profile.photo.removeFailed',
}

export function ProfilePhotoSheet({ visible, onClose, name, imageUrl }: Props) {
	const styles = useStyles()
	const { colors } = useTheme()
	const { t } = useTranslation()
	const deps = useProfilePhoto()
	const [picked, setPicked] = useState<PickedFile | null>(null)
	const [pending, setPending] = useState<Change | null>(null)
	const [error, setError] = useState<string | null>(null)

	function close() {
		if (pending) return
		setPicked(null)
		setError(null)
		onClose()
	}

	async function pick(from: () => Promise<PickOutcome>) {
		setError(null)
		const outcome = await from()
		if (outcome.kind === 'picked') setPicked(outcome.files[0])
		else if (outcome.kind === 'camera-denied') setError(t('field.messages.files.cameraDenied'))
		else if (outcome.kind === 'failed') setError(t('field.profile.photo.openFailed'))
	}

	async function run(kind: Change, action: () => Promise<PhotoChangeOutcome>) {
		if (pending) return
		setPending(kind)
		setError(null)
		const outcome = await action()
		setPending(null)
		if (outcome.kind === 'saved') {
			setPicked(null)
			onClose()
		} else {
			setError(t(outcome.kind === 'offline' ? 'field.profile.photo.offline' : FAILED[kind]))
		}
	}

	const busy = pending !== null
	return (
		<BottomSheet visible={visible} onClose={close}>
			<View style={styles.header}>
				<SheetTitle>{t('field.profile.photo.title')}</SheetTitle>
				<TouchableOpacity
					onPress={close}
					style={styles.closeButton}
					accessibilityRole="button"
					accessibilityLabel={t('common.close')}
				>
					<X size={22} color={colors.foreground} />
				</TouchableOpacity>
			</View>

			<View style={styles.preview}>
				{picked ? (
					<Image
						source={{ uri: picked.uri }}
						style={styles.pickedImage}
						resizeMode="cover"
						accessibilityLabel={t('field.profile.photo.chosen')}
					/>
				) : (
					<Avatar
						name={name}
						imageUrl={imageUrl}
						size={SIZE}
						backgroundColor={colors.avatarSurface}
						textColor={colors.foreground}
					/>
				)}
			</View>
			<Text style={styles.hint}>{t('field.profile.photo.visibility')}</Text>
			{error ? (
				<Text style={styles.error} accessibilityLiveRegion="polite">
					{error}
				</Text>
			) : null}

			<View style={styles.actions}>
				{picked ? (
					<>
						<SheetButton
							variant="primary"
							label={t('field.profile.photo.save')}
							submitting={pending === 'save'}
							disabled={busy}
							onPress={() => void run('save', () => saveProfilePhoto(deps, picked))}
						/>
						<SheetButton
							variant="secondary"
							label={t('field.profile.photo.change')}
							icon={ImageIcon}
							disabled={busy}
							onPress={() => {
								setPicked(null)
								setError(null)
							}}
						/>
					</>
				) : (
					<>
						<SheetButton
							variant={imageUrl ? 'secondary' : 'primary'}
							label={t('field.profile.photo.take')}
							icon={Camera}
							disabled={busy}
							onPress={() => void pick(() => takePhoto(PHOTO_SIDE))}
						/>
						<SheetButton
							variant="secondary"
							label={t('field.profile.photo.choose')}
							icon={ImageIcon}
							disabled={busy}
							onPress={() => void pick(() => choosePhotos(1, PHOTO_SIDE))}
						/>
						{imageUrl ? (
							<SheetButton
								variant="link"
								label={t('field.profile.photo.remove')}
								icon={Trash2}
								submitting={pending === 'remove'}
								disabled={busy}
								onPress={() => void run('remove', () => removeProfilePhoto(deps))}
							/>
						) : null}
					</>
				)}
			</View>
		</BottomSheet>
	)
}

const useStyles = themedStyles((colors) => ({
	header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
	closeButton: { minWidth: 44, minHeight: 44, alignItems: 'flex-end', justifyContent: 'center' },
	preview: { alignItems: 'center', marginTop: spacing[4] },
	pickedImage: {
		width: SIZE,
		height: SIZE,
		borderRadius: SIZE / 2,
		backgroundColor: colors.muted,
	},
	hint: {
		fontSize: fontSize.sm,
		color: colors.mutedForeground,
		textAlign: 'center',
		marginTop: spacing[3],
	},
	error: {
		fontSize: fontSize.sm,
		color: colors.dangerText,
		textAlign: 'center',
		marginTop: spacing[2],
	},
	actions: { gap: spacing[3], marginTop: spacing[4] },
}))
