import { type RankedMapItem, formatDistanceMeters } from '@faufil/domain'
import { Clock, MapPin, Search, WifiOff } from 'lucide-react-native'
import type { LucideIcon } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { ScrollView, TouchableOpacity, View } from 'react-native'

import { resolveIconColor } from '../lib/contrast-color'
import { ICON_COMPONENTS } from '../lib/icons'
import type { SearchEntity, SearchPlace, SearchView } from '../lib/map-search-view'
import { fontFamily, shadow, themedStyles, useTheme } from '../theme'
import { Text } from './Text'

interface Props {
	view: SearchView
	maxHeight: number
	onSelectEntity: (entity: SearchEntity) => void
	onChoosePlace: (place: RankedMapItem<SearchPlace>) => void
}

// The card under the search field (planches 16, 17, 19): Moyens and POI first,
// then places, each with its distance. Nothing is drawn when there is nothing to list.
export function MapSearchResults({ view, maxHeight, onSelectEntity, onChoosePlace }: Props) {
	const styles = useStyles()
	const { t } = useTranslation()
	const { entities, places } = view
	const hasEntities = entities.length > 0
	if (!hasEntities && places.state === 'hidden' && !view.noResults) return null
	return (
		<ScrollView
			style={[styles.card, { maxHeight }]}
			contentContainerStyle={styles.content}
			keyboardShouldPersistTaps="handled"
			testID="map-search-results"
		>
			{view.noResults && <StateRow icon={Search} label={t('field.mapSearch.noResults')} />}
			{hasEntities && (
				<Text style={styles.sectionTitle}>
					{view.entitiesTitle === 'nearest'
						? t('field.mapSearch.sectionNearest')
						: t('field.mapSearch.sectionEntities')}
				</Text>
			)}
			{entities.map((row) => (
				<EntityRow key={`${row.item.kind}-${row.item.id}`} row={row} onPress={onSelectEntity} />
			))}
			{places.state !== 'hidden' && (
				<>
					{hasEntities && <View style={styles.divider} />}
					<Text style={styles.sectionTitle}>{t('field.mapSearch.sectionPlaces')}</Text>
				</>
			)}
			{places.state === 'pending' && (
				<StateRow icon={Clock} label={t('field.mapSearch.searching')} testID="map-search-pending" />
			)}
			{places.state === 'offline' && (
				<StateRow
					icon={WifiOff}
					label={t('field.mapSearch.placesOffline')}
					tone="warning"
					testID="map-search-places-offline"
				/>
			)}
			{places.state === 'ready' &&
				places.rows.map((row, index) => (
					<PlaceRow
						key={`place-${index}-${row.item.lat}-${row.item.lon}`}
						row={row}
						onPress={onChoosePlace}
					/>
				))}
		</ScrollView>
	)
}

function EntityRow({
	row,
	onPress,
}: { row: RankedMapItem<SearchEntity>; onPress: (entity: SearchEntity) => void }) {
	const styles = useStyles()
	const { item } = row
	const Icon = ICON_COMPONENTS[item.icon] ?? MapPin
	return (
		<TouchableOpacity
			style={styles.row}
			onPress={() => onPress(item)}
			accessibilityRole="button"
			testID={`map-search-${item.kind}-${item.id}`}
		>
			<View style={[styles.iconCircle, { backgroundColor: item.color }]}>
				<Icon size={18} color={resolveIconColor(item.color)} />
			</View>
			<Text style={[styles.name, styles.grow]} numberOfLines={1}>
				{item.name}
			</Text>
			<Distance meters={row.distanceMeters} />
		</TouchableOpacity>
	)
}

function PlaceRow({
	row,
	onPress,
}: {
	row: RankedMapItem<SearchPlace>
	onPress: (place: RankedMapItem<SearchPlace>) => void
}) {
	const styles = useStyles()
	const { colors } = useTheme()
	const { item } = row
	return (
		<TouchableOpacity
			style={styles.row}
			onPress={() => onPress(row)}
			accessibilityRole="button"
			testID="map-search-place"
		>
			<View style={[styles.iconCircle, styles.placeCircle]}>
				<MapPin size={18} color={colors.foreground} />
			</View>
			<View style={styles.placeText}>
				<Text style={styles.name} numberOfLines={1}>
					{item.name}
				</Text>
				{item.context ? (
					<Text style={styles.context} numberOfLines={1}>
						{item.context}
					</Text>
				) : null}
			</View>
			<Distance meters={row.distanceMeters} />
		</TouchableOpacity>
	)
}

function Distance({ meters }: { meters: number | null }) {
	const styles = useStyles()
	const { i18n } = useTranslation()
	if (meters === null) return null
	return <Text style={styles.distance}>{formatDistanceMeters(meters, i18n.language)}</Text>
}

function StateRow({
	icon: Icon,
	label,
	tone = 'muted',
	testID,
}: { icon: LucideIcon; label: string; tone?: 'muted' | 'warning'; testID?: string }) {
	const styles = useStyles()
	const { colors } = useTheme()
	const color = tone === 'warning' ? colors.warningText : colors.mutedForeground
	return (
		<View style={styles.row} testID={testID} accessibilityLiveRegion="polite">
			<Icon size={20} color={color} />
			<Text style={[styles.stateText, { color }]}>{label}</Text>
		</View>
	)
}

// Values from docs/design-refs/1648-carte-terrain/source/RechercheResultats.dc.html.
const useStyles = themedStyles((colors) => ({
	card: {
		marginTop: 8,
		borderRadius: 16,
		backgroundColor: colors.card,
		...shadow.md,
	},
	content: { paddingBottom: 6 },
	sectionTitle: {
		paddingTop: 10,
		paddingHorizontal: 14,
		paddingBottom: 2,
		fontSize: 13,
		fontFamily: fontFamily.heading.semibold,
		color: colors.mutedForeground,
	},
	row: {
		minHeight: 52,
		paddingHorizontal: 14,
		flexDirection: 'row',
		alignItems: 'center',
		gap: 12,
	},
	iconCircle: {
		width: 34,
		height: 34,
		borderRadius: 17,
		alignItems: 'center',
		justifyContent: 'center',
	},
	placeCircle: { backgroundColor: colors.muted },
	placeText: { flex: 1 },
	grow: { flex: 1 },
	name: {
		fontSize: 16,
		fontFamily: fontFamily.medium,
		color: colors.foreground,
	},
	context: { fontSize: 13, color: colors.mutedText },
	distance: { fontSize: 14, color: colors.mutedText },
	divider: { height: 1, marginTop: 4, backgroundColor: colors.border },
	stateText: { fontSize: 15, fontFamily: fontFamily.medium },
}))
