import { FileText, X } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { Image, Linking, ScrollView, TouchableOpacity, View } from 'react-native'

import type { DraftFile, RefusedFile } from '../lib/composer-files'
import { fontFamily, fontSize, radius, spacing, themedStyles, useTheme } from '../theme'
import { Text } from './Text'
import { GENEROUS_HIT_SLOP, SHORT_TEXT_LINE } from './hit-slop'

const TILE_SIZE = 64

interface Props {
	files: DraftFile[]
	refused: RefusedFile[]
	cameraDenied: boolean
	onRemove: (id: string) => void
}

// Above the field, the files to send, then the refused ones, then the camera settings.
export function ComposerFiles({ files, refused, cameraDenied, onRemove }: Props) {
	const styles = useStyles()
	const { colors } = useTheme()
	const { t } = useTranslation()
	if (files.length === 0 && refused.length === 0 && !cameraDenied) return null
	return (
		<View style={styles.container}>
			{files.length > 0 && (
				<ScrollView horizontal contentContainerStyle={styles.strip} testID="composer-files">
					{files.map((file) => (
						<View key={file.id} style={styles.tile}>
							{file.mimeType === 'application/pdf' ? (
								<View style={styles.pdfTile}>
									<FileText size={20} color={colors.neutralStrong} />
									<Text style={styles.pdfName} numberOfLines={2}>
										{file.name}
									</Text>
								</View>
							) : (
								<Image source={{ uri: file.uri }} style={styles.image} />
							)}
							<TouchableOpacity
								style={styles.remove}
								onPress={() => onRemove(file.id)}
								accessibilityRole="button"
								accessibilityLabel={t('field.messages.files.remove', { name: file.name })}
								hitSlop={GENEROUS_HIT_SLOP}
							>
								<X size={12} color={colors.onStrongIcon} />
							</TouchableOpacity>
						</View>
					))}
				</ScrollView>
			)}
			{refused.map((line) => (
				<Text key={line.id} style={styles.refused} accessibilityRole="alert">
					{t('field.messages.files.refusedLine', {
						name: line.name,
						reason: t(`field.messages.files.refused.${line.reason}`),
					})}
				</Text>
			))}
			{cameraDenied && (
				<View style={styles.deniedRow}>
					<Text style={styles.refused}>{t('field.messages.files.cameraDenied')}</Text>
					<TouchableOpacity
						onPress={() => void Linking.openSettings()}
						accessibilityRole="button"
						hitSlop={GENEROUS_HIT_SLOP}
					>
						<Text style={styles.settingsAction}>{t('field.messages.files.openSettings')}</Text>
					</TouchableOpacity>
				</View>
			)}
		</View>
	)
}

const useStyles = themedStyles((colors) => ({
	container: { gap: spacing[1] },
	strip: { gap: spacing[2], paddingTop: spacing[1] },
	tile: { width: TILE_SIZE, height: TILE_SIZE },
	image: { width: TILE_SIZE, height: TILE_SIZE, borderRadius: radius.md },
	pdfTile: {
		width: TILE_SIZE,
		height: TILE_SIZE,
		borderRadius: radius.md,
		borderWidth: 1,
		borderColor: colors.border,
		backgroundColor: colors.inputSurface,
		alignItems: 'center',
		justifyContent: 'center',
		padding: spacing[1],
		gap: 2,
	},
	pdfName: { fontSize: fontSize.xs, color: colors.neutralStrong, textAlign: 'center' },
	remove: {
		position: 'absolute',
		top: -6,
		right: -6,
		width: 20,
		height: 20,
		borderRadius: 10,
		backgroundColor: colors.strongIcon,
		alignItems: 'center',
		justifyContent: 'center',
	},
	refused: { fontSize: fontSize.xs, color: colors.dangerText },
	deniedRow: { flexDirection: 'row', alignItems: 'center', gap: spacing[2], flexWrap: 'wrap' },
	settingsAction: {
		...SHORT_TEXT_LINE,
		fontSize: fontSize.xs,
		fontFamily: fontFamily.semibold,
		color: colors.actionText,
	},
}))
