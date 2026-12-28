import { Search, Wrench } from 'lucide-react-native'
import { Fragment, useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { AccessibilityInfo, Platform, TouchableOpacity, View } from 'react-native'

import { type HelpLanguage, TROUBLESHOOTING_PAGE, helpPage } from '../../lib/help/help-content'
import type { HelpSearchResult } from '../../lib/help/help-search'
import { fontFamily, fontSize, radius, shadow, spacing, themedStyles, useTheme } from '../../theme'
import { Text } from '../Text'
import { HelpIconSquare } from './HelpPageLinks'

// Results of the help search: icon, title, rubric and section, and the sentence
// found with the word highlighted. The count is announced to a screen reader.

interface Props {
	results: HelpSearchResult[]
	language: HelpLanguage
	onOpenPage: (id: string) => void
}

export function HelpSearchResults({ results, language, onOpenPage }: Props) {
	const styles = useStyles()
	const { t } = useTranslation()
	const countLabel = t('field.help.results', { count: results.length })
	const announced = results.length > 0 ? countLabel : t('field.help.noResults')
	// Android reads the live regions below; iOS has none, so it is told.
	useEffect(() => {
		if (Platform.OS === 'ios') AccessibilityInfo.announceForAccessibility(announced)
	}, [announced])

	if (results.length === 0) return <NoResults onOpenPage={onOpenPage} />
	return (
		<View style={styles.stack}>
			<Text style={styles.count} accessibilityLiveRegion="polite">
				{countLabel}
			</Text>
			<View style={styles.card}>
				{results.map((result, index) => {
					const page = helpPage(language, result.pageId)
					if (!page) return null
					const where = [t(`field.help.rubrics.${page.rubric}`), result.section]
						.filter(Boolean)
						.join(' · ')
					return (
						<Fragment key={result.pageId}>
							{index > 0 ? <View style={styles.divider} /> : null}
							<TouchableOpacity
								style={styles.result}
								onPress={() => onOpenPage(result.pageId)}
								accessibilityRole="button"
							>
								<HelpIconSquare page={page} />
								<View style={styles.resultText}>
									<Text style={styles.resultTitle}>{page.title}</Text>
									<Text style={styles.where}>{where}</Text>
									<Sentence result={result} />
								</View>
							</TouchableOpacity>
						</Fragment>
					)
				})}
			</View>
		</View>
	)
}

function Sentence({ result }: { result: HelpSearchResult }) {
	const styles = useStyles()
	const { sentence, highlight } = result
	if (!highlight) return <Text style={styles.sentence}>{sentence}</Text>
	const [start, end] = highlight
	return (
		<Text style={styles.sentence}>
			{sentence.slice(0, start)}
			<Text style={styles.highlight}>{sentence.slice(start, end)}</Text>
			{sentence.slice(end)}
		</Text>
	)
}

function NoResults({ onOpenPage }: { onOpenPage: (id: string) => void }) {
	const styles = useStyles()
	const { colors } = useTheme()
	const { t } = useTranslation()
	return (
		<View style={styles.empty}>
			<View
				style={styles.emptyIcon}
				importantForAccessibility="no-hide-descendants"
				accessibilityElementsHidden
			>
				<Search size={28} color={colors.mutedIcon} />
			</View>
			<Text style={styles.emptyTitle} accessibilityLiveRegion="polite">
				{t('field.help.noResults')}
			</Text>
			<Text style={styles.emptyHint}>{t('field.help.noResultsHint')}</Text>
			<TouchableOpacity
				style={styles.emptyButton}
				onPress={() => onOpenPage(TROUBLESHOOTING_PAGE)}
				accessibilityRole="button"
			>
				<Wrench size={20} color={colors.primaryForeground} />
				<Text style={styles.emptyButtonText}>{t('field.help.openTroubleshooting')}</Text>
			</TouchableOpacity>
		</View>
	)
}

const useStyles = themedStyles((colors) => ({
	stack: { gap: spacing[3] },
	count: {
		fontSize: fontSize.base,
		fontFamily: fontFamily.heading.semibold,
		color: colors.mutedForeground,
	},
	card: {
		backgroundColor: colors.card,
		borderRadius: radius.xl,
		borderWidth: 1,
		borderColor: colors.border,
		...shadow.sm,
	},
	divider: { height: 1, backgroundColor: colors.border },
	result: { flexDirection: 'row', gap: spacing[4], padding: spacing[3], minHeight: 64 },
	resultText: { flex: 1, gap: spacing[1] },
	resultTitle: {
		fontSize: fontSize.lg,
		fontFamily: fontFamily.heading.bold,
		color: colors.foreground,
	},
	where: { fontSize: fontSize.sm, color: colors.mutedForeground },
	sentence: { fontSize: fontSize.base, lineHeight: fontSize.base * 1.4, color: colors.foreground },
	highlight: { fontFamily: fontFamily.bold, backgroundColor: colors.primarySurface },
	empty: { alignItems: 'center', gap: spacing[3], paddingTop: spacing[8] },
	emptyIcon: {
		width: 56,
		height: 56,
		borderRadius: 28,
		alignItems: 'center',
		justifyContent: 'center',
		backgroundColor: colors.muted,
	},
	emptyTitle: {
		fontSize: fontSize.lg,
		fontFamily: fontFamily.heading.bold,
		color: colors.foreground,
	},
	emptyHint: { fontSize: fontSize.base, color: colors.mutedForeground, textAlign: 'center' },
	emptyButton: {
		flexDirection: 'row',
		alignItems: 'center',
		gap: spacing[2],
		minHeight: 48,
		paddingHorizontal: spacing[5],
		borderRadius: radius.xl,
		backgroundColor: colors.primary,
	},
	emptyButtonText: {
		fontSize: fontSize.base,
		fontFamily: fontFamily.bold,
		color: colors.primaryForeground,
	},
}))
