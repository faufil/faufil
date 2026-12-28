import { ChevronDown, ChevronUp, MoreHorizontal } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { TouchableOpacity, View } from 'react-native'

import { type StepFigures, stepDetailParts } from '../lib/tour-figures'
import type { TourItem } from '../lib/tour-view'
import { joinStatusParts } from '../lib/trip-status'
import { fontFamily, themedStyles, useTheme } from '../theme'
import { Text } from './Text'

// One row of the Tournée sheet: its rank, its name, how it is reached and its ⋯ menu,
// or its up/down buttons while the crew reorders. By the paths.

type Translate = (key: string, options?: Record<string, unknown>) => string

const TAG_KEYS: Record<NonNullable<TourItem['tag']>, string> = {
	added: 'field.tour.added',
	pinned: 'field.tour.pinned',
}

// « 680 m · 23 min · +84 m » by the paths, « Aucun chemin · 550 m en ligne droite »,
// « Atteint », or the destination card's own line for the POI in progress; then its origin.
function rowParts(
	item: TourItem,
	step: StepFigures | undefined,
	headStatus: string | null,
	t: Translate,
	language: string,
): string[] {
	const figures = step ? stepDetailParts(step, t, language) : []
	const state = {
		current: headStatus ? [headStatus] : figures,
		reached: [t('field.tour.reached')],
		next: figures,
		planned: figures,
	}[item.state]
	return item.tag ? [...state, t(TAG_KEYS[item.tag])] : state
}

interface RowProps {
	item: TourItem
	step: StepFigures | undefined
	headStatus: string | null
	menuOpen: boolean
	reordering: boolean
	canRemove: boolean
	// The row's index in the draft order, -1 for the head (it doesn't move).
	position: number
	draftLength: number
	onToggleMenu: () => void
	onMove: (delta: -1 | 1) => void
	onRemove: () => void
}

export function TourRow({
	item,
	step,
	headStatus,
	menuOpen,
	reordering,
	canRemove,
	position,
	draftLength,
	onToggleMenu,
	onMove,
	onRemove,
}: RowProps) {
	const styles = useStyles()
	const { colors } = useTheme()
	const { t, i18n } = useTranslation()
	const name = item.name ?? t('field.tour.unknownPoi')
	const parts = rowParts(item, step, headStatus, t, i18n.language)
	const detail = joinStatusParts(parts)
	// « Étape 3, Ferme, 690 m, 13 min ».
	const label = [t('field.tour.stepLabel', { rank: item.rank, name }), ...parts].join(', ')
	const inProgress = item.state === 'current'
	const canMoveUp = position > 0
	const canMoveDown = position >= 0 && position < draftLength - 1
	// The POI in progress is removable too; a reached one has nothing left to end.
	const removable = !reordering && canRemove && (item.stopId !== null || item.dispatchId !== null)

	return (
		<View style={styles.rowBlock}>
			<View style={styles.row} testID={`tour-row-${item.key}`}>
				<View style={[styles.rank, inProgress && styles.rankCurrent]}>
					<Text style={[styles.rankText, inProgress && styles.rankTextCurrent]}>{item.rank}</Text>
				</View>
				<View style={styles.rowText} accessible accessibilityLabel={label}>
					<Text style={[styles.rowName, inProgress && styles.rowNameCurrent]} numberOfLines={1}>
						{name}
					</Text>
					{detail !== '' && (
						<Text style={[styles.rowDetail, inProgress && styles.rowDetailCurrent]}>{detail}</Text>
					)}
				</View>
				{reordering && item.stopId !== null && (
					<View style={styles.moveButtons}>
						<TouchableOpacity
							style={styles.iconButton}
							disabled={!canMoveUp}
							onPress={() => onMove(-1)}
							accessibilityRole="button"
							accessibilityLabel={t('field.tour.moveUp', { name })}
							accessibilityState={{ disabled: !canMoveUp }}
						>
							<ChevronUp color={canMoveUp ? colors.foreground : colors.border} size={22} />
						</TouchableOpacity>
						<TouchableOpacity
							style={styles.iconButton}
							disabled={!canMoveDown}
							onPress={() => onMove(1)}
							accessibilityRole="button"
							accessibilityLabel={t('field.tour.moveDown', { name })}
							accessibilityState={{ disabled: !canMoveDown }}
						>
							<ChevronDown color={canMoveDown ? colors.foreground : colors.border} size={22} />
						</TouchableOpacity>
					</View>
				)}
				{removable && (
					<TouchableOpacity
						style={styles.iconButton}
						onPress={onToggleMenu}
						accessibilityRole="button"
						accessibilityLabel={t('field.tour.rowMenu', { name })}
						accessibilityState={{ expanded: menuOpen }}
						testID={`tour-row-menu-${item.key}`}
					>
						<MoreHorizontal color={colors.foreground} size={22} />
					</TouchableOpacity>
				)}
			</View>
			{menuOpen && removable && (
				<TouchableOpacity
					style={styles.removeAction}
					onPress={onRemove}
					accessibilityRole="button"
					testID={`tour-remove-${item.key}`}
				>
					<Text style={styles.removeText}>{t('field.tour.remove')}</Text>
				</TouchableOpacity>
			)}
		</View>
	)
}

const RANK_SIZE = 32

const useStyles = themedStyles((colors) => ({
	rowBlock: { borderBottomWidth: 1, borderBottomColor: colors.border },
	row: { minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: 12 },
	rank: {
		width: RANK_SIZE,
		height: RANK_SIZE,
		borderRadius: RANK_SIZE / 2,
		alignItems: 'center',
		justifyContent: 'center',
		backgroundColor: colors.muted,
		flexShrink: 0,
	},
	rankCurrent: { backgroundColor: colors.warning },
	rankText: {
		fontSize: 15,
		fontFamily: fontFamily.semibold,
		color: colors.foreground,
	},
	rankTextCurrent: { color: colors.warningForeground },
	rowText: { flex: 1, minWidth: 0, paddingVertical: 6 },
	rowName: {
		fontSize: 16,
		fontFamily: fontFamily.medium,
		color: colors.foreground,
	},
	rowNameCurrent: { fontFamily: fontFamily.semibold },
	rowDetail: { fontSize: 13, color: colors.mutedText },
	rowDetailCurrent: { color: colors.warningText },
	moveButtons: { flexDirection: 'row' },
	iconButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
	removeAction: { marginLeft: RANK_SIZE + 12, minHeight: 44, justifyContent: 'center' },
	removeText: {
		fontSize: 15,
		fontFamily: fontFamily.semibold,
		color: colors.dangerText,
	},
}))
