import { ChevronRight, MapPin } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { TouchableOpacity, View } from 'react-native'

import { needsAllTypesButton, quickTypes } from '../lib/add-poi-sheet'
import { resolveIconColor } from '../lib/contrast-color'
import { ICON_COMPONENTS } from '../lib/icons'
import { fontFamily, themedStyles, useTheme } from '../theme'
import { type CreateTourEntry, CreateTourRow } from './CreateTourRow'
import { MapSheet } from './MapSheet'
import { type ListedPoiType, PoiTypeList } from './PoiTypeList'
import { PoiTypeSheetHeader } from './PoiTypeSheetHeader'
import { Text } from './Text'

interface Props {
	visible: boolean
	// « Changer de type » reuses this sheet once the position is already frozen: no
	// « Placez la cible » then, there is nothing left to aim.
	changingType: boolean
	showAllTypes: boolean
	poiTypes: ListedPoiType[]
	onSelect: (poiType: ListedPoiType) => void
	onOpenAllTypes: () => void
	onBack: () => void
	onClose: () => void
	onHeight: (height: number) => void
	// « Créer une tournée », at the bottom; null when the Moyen may not, or has one.
	createTour?: CreateTourEntry | null
}

// « Ajouter un POI » (planches 5 and 6). The first four types, in the order set
// on App PC, then « Tous les types » when there are more. Choosing writes nothing: it
// only moves the local flow on to the form (lib/poi-creation-flow.ts).
export function AddPoiSheet({
	visible,
	changingType,
	showAllTypes,
	poiTypes,
	onSelect,
	onOpenAllTypes,
	onBack,
	onClose,
	onHeight,
	createTour = null,
}: Props) {
	const { t } = useTranslation()
	const title = showAllTypes
		? t('field.addPoi.allTypes')
		: changingType
			? t('field.poiForm.changeType')
			: t('field.addPoi.title')

	return (
		<MapSheet
			visible={visible}
			onClose={onClose}
			scrollable={!showAllTypes}
			followsKeyboard={showAllTypes}
			onHeight={onHeight}
			header={
				<PoiTypeSheetHeader
					title={title}
					subtitle={showAllTypes || changingType ? undefined : t('field.addPoi.subtitle')}
					onBack={showAllTypes || changingType ? onBack : undefined}
					onClose={onClose}
				/>
			}
		>
			{showAllTypes ? (
				<PoiTypeList poiTypes={poiTypes} onSelect={onSelect} />
			) : (
				<>
					<QuickTypes poiTypes={poiTypes} onSelect={onSelect} onOpenAllTypes={onOpenAllTypes} />
					{createTour && !changingType && <CreateTourRow {...createTour} />}
				</>
			)}
		</MapSheet>
	)
}

function QuickTypes({
	poiTypes,
	onSelect,
	onOpenAllTypes,
}: Pick<Props, 'poiTypes' | 'onSelect' | 'onOpenAllTypes'>) {
	const styles = useStyles()
	const { colors } = useTheme()
	const { t } = useTranslation()
	if (poiTypes.length === 0) return <Text style={styles.empty}>{t('field.addPoi.noTypes')}</Text>
	return (
		<>
			<View style={styles.grid}>
				{quickTypes(poiTypes).map((poiType) => {
					const Icon = ICON_COMPONENTS[poiType.icon] ?? MapPin
					return (
						<TouchableOpacity
							key={poiType.id}
							style={styles.card}
							onPress={() => onSelect(poiType)}
							accessibilityRole="button"
							accessibilityLabel={poiType.name}
							testID="add-poi-quick-type"
						>
							<View style={[styles.swatch, { backgroundColor: poiType.color }]}>
								<Icon size={22} color={resolveIconColor(poiType.color)} />
							</View>
							<Text style={styles.cardLabel} numberOfLines={2}>
								{poiType.name}
							</Text>
						</TouchableOpacity>
					)
				})}
			</View>
			{needsAllTypesButton(poiTypes) && (
				<TouchableOpacity
					style={styles.allTypes}
					onPress={onOpenAllTypes}
					accessibilityRole="button"
					accessibilityLabel={t('field.addPoi.allTypesCount', { count: poiTypes.length })}
					testID="add-poi-all-types"
				>
					<Text style={styles.allTypesLabel}>{t('field.addPoi.allTypes')}</Text>
					<Text style={styles.count}>{poiTypes.length}</Text>
					<ChevronRight size={22} color={colors.mutedIcon} />
				</TouchableOpacity>
			)}
		</>
	)
}

const useStyles = themedStyles((colors) => ({
	grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
	card: {
		// Two per row: under half, so the gap fits; `flexGrow` takes up the rest.
		flexBasis: '45%',
		flexGrow: 1,
		minHeight: 64,
		flexDirection: 'row',
		alignItems: 'center',
		gap: 10,
		padding: 10,
		borderRadius: 12,
		backgroundColor: colors.muted,
	},
	swatch: {
		width: 40,
		height: 40,
		borderRadius: 20,
		alignItems: 'center',
		justifyContent: 'center',
	},
	cardLabel: {
		flex: 1,
		fontSize: 15,
		fontFamily: fontFamily.medium,
		color: colors.foreground,
	},
	allTypes: {
		minHeight: 52,
		flexDirection: 'row',
		alignItems: 'center',
		gap: 10,
		paddingHorizontal: 12,
		borderRadius: 12,
		backgroundColor: colors.muted,
	},
	allTypesLabel: {
		flex: 1,
		fontSize: 16,
		fontFamily: fontFamily.semibold,
		color: colors.foreground,
	},
	count: { fontSize: 15, color: colors.mutedText },
	empty: { fontSize: 15, color: colors.mutedText },
}))
