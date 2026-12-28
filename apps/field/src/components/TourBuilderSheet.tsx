import { Check, MapPinPlus } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { useLargeText } from '../hooks/useLargeText'
import type { TourBuilder } from '../hooks/useTourBuilder'
import { fontSize, themedStyles } from '../theme'
import { MapSheet } from './MapSheet'
import { SheetButton, sheetStyles } from './MapSheetParts'
import { PoiTypeSheetHeader } from './PoiTypeSheetHeader'
import { Text } from './Text'

interface Props {
	visible: boolean
	builder: TourBuilder
	// « 3 points · 4,1 km · 2 h 15 · 470 m de montée », what the strip says; empty before a point.
	summary: string
	onPlaceNewPoint: () => void
	onOpenSearch: () => void
}

// « Nouvelle tournée » (screen 6 of docs/design-refs/2634-tournee-mobile). A `MapSheet`,
// never a `Modal`: the map stays touchable for the points and the SOS stays usable. Every point is
// already saved, so « Terminer » and the cross only close it.
export function TourBuilderSheet({
	visible,
	builder,
	summary,
	onPlaceNewPoint,
	onOpenSearch,
}: Props) {
	const styles = useStyles()
	const { t } = useTranslation()
	const largeText = useLargeText()
	return (
		<MapSheet
			visible={visible}
			onClose={builder.close}
			header={
				<PoiTypeSheetHeader
					title={t('field.tour.newTitle')}
					subtitle={summary || undefined}
					onClose={builder.close}
				/>
			}
		>
			{/* The map's controls are hidden under the sheet: a screen reader adds a point without
			    touching the map through the search, then « Ajouter à la tournée » on the POI's sheet. */}
			<View
				testID="tour-builder-sheet"
				accessible
				accessibilityActions={[{ name: 'search', label: t('field.mapSearch.open') }]}
				onAccessibilityAction={(event) =>
					event.nativeEvent.actionName === 'search' && onOpenSearch()
				}
			>
				<Text style={styles.hint}>{t('field.tour.newHint')}</Text>
			</View>
			{builder.feedbackKey && (
				<Text style={styles.feedback} accessibilityLiveRegion="polite">
					{t(builder.feedbackKey)}
				</Text>
			)}
			{/* At 200 %, two labels side by side would wrap word by word. */}
			<View style={largeText ? styles.stack : sheetStyles.row}>
				<SheetButton
					label={t('field.tour.removeLast')}
					variant="secondary"
					disabled={!builder.canRemoveLast}
					onPress={builder.removeLast}
					style={largeText ? undefined : sheetStyles.rowItem}
					testID="tour-builder-remove-last"
				/>
				<SheetButton
					label={t('field.tour.finish')}
					variant="primary"
					icon={Check}
					onPress={builder.close}
					style={largeText ? undefined : sheetStyles.rowItem}
					testID="tour-builder-finish"
				/>
			</View>
			{builder.canCreatePoi && (
				<SheetButton
					label={t('field.tour.placeNewPoint')}
					variant="secondary"
					icon={MapPinPlus}
					disabled={builder.offline}
					onPress={onPlaceNewPoint}
					testID="tour-builder-new-point"
				/>
			)}
		</MapSheet>
	)
}

const useStyles = themedStyles((colors) => ({
	hint: { fontSize: fontSize.base, color: colors.foreground },
	feedback: { fontSize: fontSize.base, color: colors.dangerText },
	stack: { gap: 10 },
}))
