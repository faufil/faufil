import { FileX, ImageOff } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import type { MissingFileKind } from '../lib/attachment-no-room'
import { useMissingFiles } from '../lib/sent-without-files'
import { fontSize, radius, spacing, themedStyles, useTheme } from '../theme'
import { Text } from './Text'

// A photo or a PDF the trial had no room for, where it would have been in the bubble
// (a self bubble only: its author is the one who needs to know).
export function MissingFileNotice({ kind }: { kind: MissingFileKind }) {
	const styles = useStyles()
	const { colors } = useTheme()
	const { t } = useTranslation()
	const Icon = kind === 'pdf' ? FileX : ImageOff
	return (
		<View style={styles.notice}>
			<Icon size={18} color={colors.onSelfBubble} />
			<Text style={styles.label}>{t(`field.messages.files.notSent.${kind}`)}</Text>
		</View>
	)
}

// Inside a confirmed self bubble, from the note its author's phone kept (sent-without-files.ts).
export function MissingFileNotices({ messageId }: { messageId: string }) {
	const kinds = useMissingFiles(messageId)
	if (!kinds?.length) return null
	return kinds.map((kind, index) => (
		// biome-ignore lint/suspicious/noArrayIndexKey: the list never changes once sent
		<MissingFileNotice key={index} kind={kind} />
	))
}

const useStyles = themedStyles((colors) => ({
	notice: {
		flexDirection: 'row',
		alignItems: 'center',
		gap: spacing[2],
		borderWidth: 1,
		borderStyle: 'dashed',
		borderColor: colors.selfBubbleEdge,
		borderRadius: radius.md,
		paddingHorizontal: spacing[2],
		paddingVertical: spacing[2],
	},
	label: { fontSize: fontSize.sm, color: colors.onSelfBubble, flexShrink: 1 },
}))
