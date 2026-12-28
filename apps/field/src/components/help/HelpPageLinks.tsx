import { ChevronRight } from 'lucide-react-native'
import { Fragment } from 'react'
import { TouchableOpacity, View, useWindowDimensions } from 'react-native'

import { type HelpPageContent, RUBRIC_TONES } from '../../lib/help/help-content'
import { helpIcon } from '../../lib/help/help-icons'
import { fontFamily, fontSize, radius, shadow, spacing, themedStyles, useTheme } from '../../theme'
import { Text } from '../Text'

// The ways a help page is reached: a row in a card (rubric lists, « Voir aussi ») or,
// for Sécurité, three tiles. The icon takes its rubric's color.

interface Props {
	pages: HelpPageContent[]
	onOpenPage: (id: string) => void
}

export function HelpIconSquare({ page, size = 40 }: { page: HelpPageContent; size?: number }) {
	const { colors } = useTheme()
	const tone = RUBRIC_TONES[page.rubric]
	const Icon = helpIcon(page.icon)
	return (
		<View
			importantForAccessibility="no-hide-descendants"
			accessibilityElementsHidden
			style={{
				width: size,
				height: size,
				borderRadius: size >= 56 ? size / 2 : radius.lg,
				alignItems: 'center',
				justifyContent: 'center',
				backgroundColor: colors[tone.surface],
			}}
		>
			<Icon size={size / 2} color={colors[tone.ink]} />
		</View>
	)
}

export function HelpPageRows({ pages, onOpenPage }: Props) {
	const styles = useStyles()
	const { colors } = useTheme()
	return (
		<View style={styles.card}>
			{pages.map((page, index) => (
				<Fragment key={page.id}>
					{index > 0 ? <View style={styles.divider} /> : null}
					<TouchableOpacity
						style={styles.row}
						onPress={() => onOpenPage(page.id)}
						accessibilityRole="button"
						accessibilityLabel={page.label}
					>
						<HelpIconSquare page={page} />
						<Text style={styles.rowLabel}>{page.label}</Text>
						<ChevronRight size={20} color={colors.mutedForeground} />
					</TouchableOpacity>
				</Fragment>
			))}
		</View>
	)
}

// At a large text size the three tiles no longer fit side by side: one column.
const TILE_COLUMN_FONT_SCALE = 1.3

export function HelpPageTiles({ pages, onOpenPage }: Props) {
	const styles = useStyles()
	const { fontScale } = useWindowDimensions()
	const column = fontScale >= TILE_COLUMN_FONT_SCALE
	return (
		<View style={[styles.tiles, column && styles.tilesColumn]} testID="help-tiles">
			{pages.map((page) => (
				<TouchableOpacity
					key={page.id}
					style={[styles.tile, column && styles.tileInColumn]}
					onPress={() => onOpenPage(page.id)}
					accessibilityRole="button"
					accessibilityLabel={page.label}
				>
					<HelpIconSquare page={page} size={56} />
					<Text style={[styles.tileLabel, column && styles.tileLabelInColumn]}>{page.label}</Text>
				</TouchableOpacity>
			))}
		</View>
	)
}

const useStyles = themedStyles((colors) => ({
	card: {
		backgroundColor: colors.card,
		borderRadius: radius.xl,
		borderWidth: 1,
		borderColor: colors.border,
		...shadow.sm,
	},
	divider: { height: 1, backgroundColor: colors.border },
	row: {
		flexDirection: 'row',
		alignItems: 'center',
		gap: spacing[4],
		minHeight: 64,
		paddingHorizontal: spacing[3],
		paddingVertical: spacing[3],
	},
	rowLabel: {
		flex: 1,
		fontSize: fontSize.lg,
		fontFamily: fontFamily.heading.semibold,
		color: colors.foreground,
	},
	tiles: { flexDirection: 'row', gap: spacing[2] },
	tilesColumn: { flexDirection: 'column' },
	tile: {
		flex: 1,
		alignItems: 'center',
		gap: spacing[3],
		paddingVertical: spacing[5],
		paddingHorizontal: spacing[2],
		backgroundColor: colors.card,
		borderRadius: radius.xl,
		borderWidth: 1,
		borderColor: colors.border,
		...shadow.sm,
	},
	tileInColumn: { flexDirection: 'row', paddingHorizontal: spacing[4] },
	// In a column the label sits beside its icon: it takes the rest of the row and wraps.
	tileLabelInColumn: { flex: 1, textAlign: 'left' },
	tileLabel: {
		fontSize: fontSize.base,
		fontFamily: fontFamily.heading.semibold,
		color: colors.foreground,
		textAlign: 'center',
	},
}))
