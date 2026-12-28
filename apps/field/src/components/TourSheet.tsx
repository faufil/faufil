import { Menu, X } from 'lucide-react-native'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { TouchableOpacity, View } from 'react-native'

import type { TourGestures } from '../hooks/useTourGestures'
import { type TourFigures, totalsParts } from '../lib/tour-figures'
import type { TourView } from '../lib/tour-view'
import { themedStyles, useTheme } from '../theme'
import { MapSheet } from './MapSheet'
import { SheetButton, SheetTitle } from './MapSheetParts'
import { Text } from './Text'
import { TourRow } from './TourSheetRow'

const NO_FIGURES: TourFigures = {
	steps: new Map(),
	totals: {
		points: 0,
		distanceMeters: null,
		durationSeconds: null,
		ascentMeters: null,
		atLeast: false,
	},
}

interface Props {
	visible: boolean
	onClose: () => void
	assetId: string
	view: TourView
	// Each step by the paths, and what is left to do; none without legs.
	figures?: TourFigures
	stopIds: string[]
	// « En route · 1,2 km · 4 min », the destination card's own line, for the head's row.
	headStatus: string | null
	gestures: TourGestures
	// `fieldTourReorderEnabled`: off by default, the crew can't reorder.
	canReorder: boolean
	// An Observateur on the Moyen reads the Tournée but can't act on it (the server refuses).
	readOnly: boolean
	// The map frames the Tournée above the sheet.
	onHeight?: (height: number) => void
}

// The Tournée sheet (planche 22 of docs/design-refs/1648-carte-terrain), opened from
// the strip above the tabs: the POI in progress, then the POI planned in order, each with its
// distance, where it came from and its ⋯ menu. « Réorganiser » only where the Operation lets
// the crew do it; the order changes with up/down buttons a screen reader can reach.
export function TourSheet({
	visible,
	onClose,
	assetId,
	view,
	figures = NO_FIGURES,
	stopIds,
	headStatus,
	gestures,
	canReorder,
	readOnly,
	onHeight,
}: Props) {
	const styles = useStyles()
	const { colors } = useTheme()
	const { t, i18n } = useTranslation()
	const totals = totalsParts(figures.totals, t, i18n.language, { climb: true }).join(' · ')
	// The row whose ⋯ menu is open, by its key: the head has no stop id.
	const [menuKey, setMenuKey] = useState<string | null>(null)
	// Local order while « Réorganiser » is open; sent in one call on « Terminé ».
	const [draftOrder, setDraftOrder] = useState<string[] | null>(null)

	// A POI planned or removed by someone else while the crew reorders: the draft is stale and
	// the server would refuse it (it wants exactly the current planned set), so start over.
	const stopKey = [...stopIds].sort().join()
	// biome-ignore lint/correctness/useExhaustiveDependencies: `stopKey` and `visible` are the re-triggers.
	useEffect(() => {
		setDraftOrder(null)
		setMenuKey(null)
	}, [stopKey, visible])

	const reordering = draftOrder !== null
	const itemByStopId = new Map(view.items.map((item) => [item.stopId, item] as const))
	const rows = reordering
		? [
				...view.items.filter((item) => item.stopId === null),
				...draftOrder.flatMap((id) => itemByStopId.get(id) ?? []),
			]
		: view.items

	function move(stopId: string, delta: -1 | 1) {
		if (!draftOrder) return
		const from = draftOrder.indexOf(stopId)
		const to = from + delta
		if (from < 0 || to < 0 || to >= draftOrder.length) return
		const next = [...draftOrder]
		next.splice(to, 0, ...next.splice(from, 1))
		setDraftOrder(next)
	}

	function finishReorder() {
		if (draftOrder && draftOrder.join() !== stopIds.join()) gestures.reorder(assetId, draftOrder)
		setDraftOrder(null)
	}

	return (
		<MapSheet
			visible={visible}
			onClose={onClose}
			onHeight={onHeight}
			maxHeight="60%" // the map frames the whole Tournée above it (planche 2)
			header={
				<View style={styles.header}>
					<View style={styles.headerTitle}>
						<SheetTitle testID="tour-sheet-title">{t('field.tour.title')}</SheetTitle>
						{totals !== '' && (
							<Text style={styles.totals} testID="tour-sheet-totals">
								{totals}
							</Text>
						)}
					</View>
					<TouchableOpacity
						style={[styles.iconButton, styles.close]}
						onPress={onClose}
						accessibilityRole="button"
						accessibilityLabel={t('common.close')}
						testID="tour-sheet-close"
					>
						<X size={22} color={colors.foreground} />
					</TouchableOpacity>
				</View>
			}
		>
			<View testID="tour-sheet">
				{rows.map((item) => (
					<TourRow
						key={item.key}
						item={item}
						step={figures.steps.get(item.key)}
						headStatus={headStatus}
						menuOpen={menuKey === item.key}
						reordering={reordering}
						canRemove={!readOnly}
						position={draftOrder?.indexOf(item.stopId ?? '') ?? -1}
						draftLength={draftOrder?.length ?? 0}
						onToggleMenu={() => setMenuKey((current) => (current === item.key ? null : item.key))}
						onMove={(delta) => item.stopId && move(item.stopId, delta)}
						onRemove={() => {
							setMenuKey(null)
							if (item.stopId) gestures.removeStop(item.stopId)
							else if (item.dispatchId) gestures.removeHead(item.dispatchId)
						}}
					/>
				))}
			</View>
			{gestures.feedbackKey && (
				<Text style={styles.feedback} accessibilityLiveRegion="polite">
					{t(gestures.feedbackKey)}
				</Text>
			)}
			{canReorder && !readOnly && stopIds.length > 1 && (
				<SheetButton
					label={reordering ? t('field.tour.reorderDone') : t('field.tour.reorder')}
					variant="secondary"
					icon={reordering ? undefined : Menu}
					disabled={gestures.busy}
					onPress={() => (reordering ? finishReorder() : setDraftOrder(stopIds))}
					testID="tour-reorder"
				/>
			)}
		</MapSheet>
	)
}

const useStyles = themedStyles((colors) => ({
	header: { minHeight: 44, flexDirection: 'row', alignItems: 'center' },
	headerTitle: { flex: 1, paddingVertical: 4 },
	totals: { fontSize: 14, color: colors.mutedText },
	close: { marginRight: -8 },
	iconButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
	feedback: { fontSize: 14, color: colors.dangerText },
}))
