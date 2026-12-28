import { ExternalLink, Info, TriangleAlert } from 'lucide-react-native'
import { Fragment } from 'react'
import { useTranslation } from 'react-i18next'
import { Linking, type StyleProp, type TextStyle, View } from 'react-native'

import type { HelpBlock, HelpSpan } from '../../lib/help/help-content'
import { fontFamily, fontSize, radius, spacing, themedStyles, useTheme } from '../../theme'
import { Text } from '../Text'

// The embedded help's text: paragraphs, subheadings, lists, numbered steps in a
// frame and amber notes. A link to an embedded page opens it in the app; any other link
// opens the browser and carries an arrow.

interface Props {
	blocks: HelpBlock[]
	onOpenPage: (id: string) => void
	// Text color inside a note, where the text is amber.
	ink?: string
}

export function HelpBlocks({ blocks, onOpenPage, ink }: Props) {
	const styles = useStyles()
	return (
		<View style={styles.stack}>
			{blocks.map((block, index) => (
				// Generated content never reorders while shown: the index is a stable key.
				// biome-ignore lint/suspicious/noArrayIndexKey: see above
				<Block key={index} block={block} onOpenPage={onOpenPage} ink={ink} />
			))}
		</View>
	)
}

function Block({ block, onOpenPage, ink }: Omit<Props, 'blocks'> & { block: HelpBlock }) {
	const styles = useStyles()
	const { colors } = useTheme()
	const color = ink ? { color: ink } : null
	if (block.type === 'p') {
		return <Spans spans={block.spans} onOpenPage={onOpenPage} style={[styles.paragraph, color]} />
	}
	if (block.type === 'h') {
		return (
			<Spans
				spans={block.spans}
				onOpenPage={onOpenPage}
				style={[styles.subheading, color]}
				header
			/>
		)
	}
	if (block.type === 'note') {
		const Icon = block.tone === 'info' ? Info : TriangleAlert
		return (
			<View style={styles.note}>
				<View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
					<Icon size={20} color={colors.warningText} />
				</View>
				<View style={styles.noteBody}>
					{block.title ? <Text style={styles.noteTitle}>{block.title}</Text> : null}
					<HelpBlocks blocks={block.blocks} onOpenPage={onOpenPage} ink={colors.warningText} />
				</View>
			</View>
		)
	}
	const ordered = block.type === 'ol'
	return (
		<View style={ordered ? styles.steps : styles.stack}>
			{block.items.map((item, index) => (
				// biome-ignore lint/suspicious/noArrayIndexKey: generated, never reordered
				<View key={index} style={styles.item}>
					{ordered ? (
						<View style={styles.stepNumber}>
							<Text style={styles.stepNumberText}>{index + 1}</Text>
						</View>
					) : (
						<Text style={[styles.bullet, color]}>•</Text>
					)}
					<View style={styles.itemBody}>
						<HelpBlocks blocks={item} onOpenPage={onOpenPage} ink={ink} />
					</View>
				</View>
			))}
		</View>
	)
}

interface SpansProps {
	spans: HelpSpan[]
	onOpenPage: (id: string) => void
	style: StyleProp<TextStyle>
	header?: boolean
}

export function Spans({ spans, onOpenPage, style, header }: SpansProps) {
	const styles = useStyles()
	const { colors } = useTheme()
	const { t } = useTranslation()
	return (
		<Text style={style} accessibilityRole={header ? 'header' : undefined}>
			{spans.map((span, index) => {
				const bold = span.bold ? styles.bold : null
				if (!span.page && !span.href) {
					return (
						// biome-ignore lint/suspicious/noArrayIndexKey: generated, never reordered
						<Fragment key={index}>
							{bold ? <Text style={bold}>{span.text}</Text> : span.text}
						</Fragment>
					)
				}
				const onPress = span.page
					? () => onOpenPage(span.page as string)
					: () => void Linking.openURL(span.href as string)
				return (
					<Text
						// biome-ignore lint/suspicious/noArrayIndexKey: generated, never reordered
						key={index}
						style={[styles.link, bold]}
						onPress={onPress}
						accessibilityRole="link"
						accessibilityHint={span.href ? t('field.help.opensBrowser') : undefined}
					>
						{span.text}
						{span.href ? (
							<>
								{' '}
								<ExternalLink size={14} color={colors.primaryStrong} />
							</>
						) : null}
					</Text>
				)
			})}
		</Text>
	)
}

const useStyles = themedStyles((colors) => ({
	stack: { gap: spacing[3] },
	paragraph: {
		fontSize: fontSize.base,
		lineHeight: fontSize.base * 1.5,
		color: colors.foreground,
	},
	subheading: {
		fontSize: fontSize.base,
		lineHeight: fontSize.base * 1.4,
		fontFamily: fontFamily.heading.semibold,
		color: colors.foreground,
	},
	bold: { fontFamily: fontFamily.bold },
	link: {
		color: colors.primaryStrong,
		fontFamily: fontFamily.bold,
		textDecorationLine: 'underline' as const,
	},
	note: {
		flexDirection: 'row' as const,
		gap: spacing[3],
		padding: spacing[4],
		borderRadius: radius.xl,
		backgroundColor: colors.warningSurface,
	},
	noteBody: { flex: 1, gap: spacing[2] },
	noteTitle: { fontSize: fontSize.base, fontFamily: fontFamily.bold, color: colors.warningText },
	steps: {
		gap: spacing[4],
		padding: spacing[4],
		borderRadius: radius.xl,
		borderWidth: 1,
		borderColor: colors.border,
		backgroundColor: colors.card,
	},
	item: { flexDirection: 'row' as const, gap: spacing[3] },
	itemBody: { flex: 1 },
	bullet: { fontSize: fontSize.base, lineHeight: fontSize.base * 1.5, color: colors.foreground },
	stepNumber: {
		width: 28,
		height: 28,
		borderRadius: 14,
		alignItems: 'center' as const,
		justifyContent: 'center' as const,
		backgroundColor: colors.primaryDeep,
	},
	stepNumberText: {
		fontSize: fontSize.sm,
		fontFamily: fontFamily.bold,
		color: colors.primaryForeground,
	},
}))
