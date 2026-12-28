import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { type HelpLanguage, type HelpPageContent, helpPage } from '../../lib/help/help-content'
import { SECTION_ICONS } from '../../lib/help/help-icons'
import { fontFamily, fontSize, spacing, themedStyles, useTheme } from '../../theme'
import { Text } from '../Text'
import { HelpBlocks } from './HelpBlocks'
import { HelpIconSquare, HelpPageRows } from './HelpPageLinks'

// One help page: icon, title and summary, then its sections, each with its icon.
// « Voir aussi » lists the embedded pages it links to, nothing when it links to none.

interface Props {
	page: HelpPageContent
	language: HelpLanguage
	onOpenPage: (id: string) => void
}

export function HelpPageView({ page, language, onOpenPage }: Props) {
	const styles = useStyles()
	const { colors } = useTheme()
	const { t } = useTranslation()
	const related = page.related
		.map((id) => helpPage(language, id))
		.filter((linked): linked is HelpPageContent => linked !== undefined)
	return (
		<View style={styles.page}>
			<View style={styles.hero}>
				<HelpIconSquare page={page} size={52} />
				<View style={styles.heroText}>
					<Text style={styles.title} accessibilityRole="header">
						{page.title}
					</Text>
					<Text style={styles.description}>{page.description}</Text>
				</View>
			</View>
			{page.intro.length > 0 ? <HelpBlocks blocks={page.intro} onOpenPage={onOpenPage} /> : null}
			{page.sections.map((section) => {
				const Icon = section.kind ? SECTION_ICONS[section.kind] : null
				return (
					<View key={section.title} style={styles.section}>
						<View style={styles.sectionHeader}>
							{Icon ? (
								<View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
									<Icon size={22} color={colors.primaryStrong} />
								</View>
							) : null}
							<Text style={styles.sectionTitle} accessibilityRole="header">
								{section.title}
							</Text>
						</View>
						<HelpBlocks blocks={section.blocks} onOpenPage={onOpenPage} />
					</View>
				)
			})}
			{related.length > 0 ? (
				<View style={styles.section}>
					<Text style={styles.groupTitle} accessibilityRole="header">
						{t('field.help.seeAlso')}
					</Text>
					<HelpPageRows pages={related} onOpenPage={onOpenPage} />
				</View>
			) : null}
		</View>
	)
}

const useStyles = themedStyles((colors) => ({
	page: { gap: spacing[6] },
	hero: { flexDirection: 'row', alignItems: 'center', gap: spacing[4] },
	heroText: { flex: 1, gap: spacing[1] },
	title: {
		fontSize: fontSize['2xl'],
		fontFamily: fontFamily.heading.bold,
		color: colors.foreground,
	},
	description: { fontSize: fontSize.base, color: colors.mutedForeground },
	section: { gap: spacing[3] },
	sectionHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing[3] },
	sectionTitle: {
		flex: 1,
		fontSize: fontSize.xl,
		fontFamily: fontFamily.heading.bold,
		color: colors.foreground,
	},
	groupTitle: {
		fontSize: fontSize.base,
		fontFamily: fontFamily.heading.semibold,
		color: colors.mutedForeground,
	},
}))
