import { ChevronLeft, CircleX, ExternalLink, Search, WifiOff } from 'lucide-react-native'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Linking, ScrollView, TouchableOpacity, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { useBackPress } from '../../hooks/useBackPress'
import { useLiaisonState } from '../../hooks/useLiaison'
import { useSafeAreaTopInset } from '../../hooks/useSafeAreaTopInset'
import { onlineHelpUrl } from '../../lib/help'
import {
	type HelpOrigin,
	type HelpPageContent,
	helpLanguage,
	helpPage,
	orderedPages,
	rubricOrder,
} from '../../lib/help/help-content'
import { searchHelp } from '../../lib/help/help-search'
import { fontFamily, fontSize, radius, spacing, themedStyles, useTheme } from '../../theme'
import { Text, TextInput } from '../Text'
import { HelpPageRows, HelpPageTiles } from './HelpPageLinks'
import { HelpPageView } from './HelpPageView'
import { HelpSearchResults } from './HelpSearchResults'

// The App Terrain's help, embedded: readable and searchable with no
// network from the first launch. From the Plus tab it opens in place, so the tabs, the
// banners and the SOS stay one gesture away; from the login screen it fills the screen.
// Back (button or Android gesture) goes back one step: a page, then the home and its search.

interface Props {
	origin: HelpOrigin
	onClose: () => void
}

export function HelpBrowser({ origin, onClose }: Props) {
	const styles = useStyles()
	const { colors } = useTheme()
	const { t, i18n } = useTranslation()
	const insets = useSafeAreaInsets()
	const topInset = useSafeAreaTopInset()
	const language = helpLanguage(i18n.language)
	const [query, setQuery] = useState('')
	// The pages opened from the home, the last one shown.
	const [opened, setOpened] = useState<string[]>([])
	const page = opened.length > 0 ? helpPage(language, opened[opened.length - 1]) : undefined

	const pages = useMemo(() => orderedPages(language, origin), [language, origin])
	const results = useMemo(() => searchHelp(pages, query), [pages, query])

	const openPage = (id: string) => setOpened((stack) => [...stack, id])
	const back = () => (opened.length > 0 ? setOpened((stack) => stack.slice(0, -1)) : onClose())
	useBackPress(true, back)

	return (
		<View style={[styles.root, origin === 'login' && { paddingTop: topInset }]}>
			<View style={styles.header}>
				<TouchableOpacity
					style={styles.backButton}
					onPress={back}
					accessibilityRole="button"
					accessibilityLabel={t('field.help.back')}
					testID="help-back"
				>
					<ChevronLeft size={26} color={colors.foreground} />
				</TouchableOpacity>
				<Text style={styles.headerTitle} accessibilityRole="header">
					{t('field.help.title')}
				</Text>
			</View>
			<ScrollView
				// A new key per view: each page opens at its top.
				key={page?.id ?? 'home'}
				contentContainerStyle={[styles.content, { paddingBottom: spacing[8] + insets.bottom }]}
				keyboardShouldPersistTaps="handled"
			>
				{page ? (
					<HelpPageView page={page} language={language} onOpenPage={openPage} />
				) : (
					<>
						<View style={styles.search}>
							<Search size={22} color={colors.mutedIcon} />
							<TextInput
								style={styles.searchInput}
								value={query}
								onChangeText={setQuery}
								placeholder={t('field.help.searchPlaceholder')}
								placeholderTextColor={colors.mutedForeground}
								accessibilityLabel={t('field.help.searchPlaceholder')}
								returnKeyType="search"
								testID="help-search"
							/>
							{query ? (
								<TouchableOpacity
									style={styles.clear}
									onPress={() => setQuery('')}
									accessibilityRole="button"
									accessibilityLabel={t('field.help.clearSearch')}
								>
									<CircleX size={22} color={colors.mutedIcon} />
								</TouchableOpacity>
							) : null}
						</View>
						{results ? (
							<HelpSearchResults results={results} language={language} onOpenPage={openPage} />
						) : (
							<HelpHome origin={origin} pages={pages} onOpenPage={openPage} />
						)}
					</>
				)}
			</ScrollView>
		</View>
	)
}

interface HomeProps {
	origin: HelpOrigin
	// Already in the home's order (`orderedPages`).
	pages: HelpPageContent[]
	onOpenPage: (id: string) => void
}

function HelpHome({ origin, pages, onOpenPage }: HomeProps) {
	const styles = useStyles()
	const { t } = useTranslation()
	return (
		<>
			{rubricOrder(origin).map((rubric) => {
				const inRubric = pages.filter((page) => page.rubric === rubric)
				if (inRubric.length === 0) return null
				const Links = rubric === 'securite' ? HelpPageTiles : HelpPageRows
				return (
					<View key={rubric} style={styles.group}>
						<Text style={styles.groupTitle} accessibilityRole="header">
							{t(`field.help.rubrics.${rubric}`)}
						</Text>
						<Links pages={inRubric} onOpenPage={onOpenPage} />
					</View>
				)
			})}
			<OnlineDocsButton inOperation={origin === 'more'} />
		</>
	)
}

function OnlineDocsButton({ inOperation }: { inOperation: boolean }) {
	const styles = useStyles()
	const { colors } = useTheme()
	const { t, i18n } = useTranslation()
	const offline = useLiaisonState(inOperation).status === 'lost'
	const ink = offline ? colors.mutedForeground : colors.foreground
	return (
		<TouchableOpacity
			style={styles.online}
			disabled={offline}
			onPress={() => void Linking.openURL(onlineHelpUrl(helpLanguage(i18n.language)))}
			accessibilityRole="button"
			accessibilityState={{ disabled: offline }}
			accessibilityHint={offline ? t('field.help.networkNeeded') : t('field.help.opensBrowser')}
			testID="help-online-docs"
		>
			<View style={styles.onlineRow}>
				<Text style={[styles.onlineText, { color: ink }]}>{t('field.help.onlineDocs')}</Text>
				{offline ? null : <ExternalLink size={20} color={ink} />}
			</View>
			{offline ? (
				<View style={styles.onlineRow}>
					<WifiOff size={16} color={ink} />
					<Text style={[styles.onlineHint, { color: ink }]}>{t('field.help.networkNeeded')}</Text>
				</View>
			) : null}
		</TouchableOpacity>
	)
}

const useStyles = themedStyles((colors) => ({
	root: { flex: 1, backgroundColor: colors.background },
	header: {
		flexDirection: 'row',
		alignItems: 'center',
		gap: spacing[2],
		minHeight: 56,
		paddingHorizontal: spacing[2],
		borderBottomWidth: 1,
		borderBottomColor: colors.border,
		backgroundColor: colors.card,
	},
	backButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
	headerTitle: {
		flex: 1,
		fontSize: fontSize.xl,
		fontFamily: fontFamily.heading.bold,
		color: colors.foreground,
	},
	content: { gap: spacing[6], padding: spacing[4] },
	search: {
		flexDirection: 'row',
		alignItems: 'center',
		gap: spacing[3],
		minHeight: 52,
		paddingLeft: spacing[4],
		borderRadius: radius.xl,
		borderWidth: 1,
		borderColor: colors.inputBorder,
		backgroundColor: colors.card,
	},
	searchInput: {
		flex: 1,
		minHeight: 48,
		fontSize: fontSize.lg,
		color: colors.foreground,
	},
	clear: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
	group: { gap: spacing[3] },
	groupTitle: {
		fontSize: fontSize.base,
		fontFamily: fontFamily.heading.semibold,
		color: colors.mutedForeground,
	},
	online: {
		alignItems: 'center',
		justifyContent: 'center',
		gap: spacing[1],
		minHeight: 56,
		padding: spacing[3],
		borderRadius: radius.xl,
		backgroundColor: colors.muted,
	},
	onlineRow: { flexDirection: 'row', alignItems: 'center', gap: spacing[2] },
	onlineText: { fontSize: fontSize.base, fontFamily: fontFamily.bold, textAlign: 'center' },
	onlineHint: { fontSize: fontSize.sm, fontFamily: fontFamily.semibold },
}))
