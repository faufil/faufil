import { useQuery } from '@tanstack/react-query'
import { ChevronLeft, Search, X } from 'lucide-react-native'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
	Keyboard,
	StyleSheet,
	TextInput,
	TouchableOpacity,
	View,
	useWindowDimensions,
} from 'react-native'

import { useKeyboardHeight } from '../hooks/useKeyboardHeight'
import type { MapSearchController } from '../hooks/useMapSearchController'
import { MAP_CONTROL_GAP_PX, MAP_EDGE_PX, MAP_TOP_ROW_HEIGHT_PX } from '../lib/map-chrome-layout'
import { MAP_CONTROL_SIZE_PX } from '../lib/map-layout'
import {
	MIN_PLACE_QUERY_LENGTH,
	type SearchPlace,
	resolveSearchView,
	searchResultsMaxHeight,
} from '../lib/map-search-view'
import { useTRPC } from '../lib/trpc'
import { fontFamily, shadow, themedStyles, useTheme } from '../theme'
import { MapSearchResults } from './MapSearchResults'
import { SearchPlaceSheet } from './SearchPlaceSheet'

export type { MapSearchController }
const DEBOUNCE_MS = 300

interface Props {
	search: MapSearchController
	// The top row (the Operation's name, the SOS): the field opens there, short of the SOS.
	rowTop: number
	rowRight: number
}

// The magnifier, one slot under « Affichage de la carte » (`controlsTop`).
export function MapSearchFab({ controlsTop, onOpen }: { controlsTop: number; onOpen: () => void }) {
	const styles = useStyles()
	const { colors } = useTheme()
	const { t } = useTranslation()
	return (
		<TouchableOpacity
			style={[styles.fab, { top: controlsTop + MAP_CONTROL_SIZE_PX + MAP_CONTROL_GAP_PX }]}
			onPress={onOpen}
			testID="map-search-fab"
			accessibilityRole="button"
			accessibilityLabel={t('field.mapSearch.open')}
		>
			<Search size={18} color={colors.foreground} />
		</TouchableOpacity>
	)
}

// The open map search (planches 16 to 19), in place of the Operation's
// name: the nearest Moyens and POI, then while typing the matching ones and the geocoded
// places, biased by the device's position. Nothing is drawn while closed.
export function MapSearchBar({ search, rowTop, rowRight }: Props) {
	if (!search.open) return null
	return <OpenSearch search={search} rowTop={rowTop} rowRight={rowRight} />
}

function OpenSearch({ search, rowTop, rowRight }: Props) {
	const styles = useStyles()
	const { colors } = useTheme()
	const { t, i18n } = useTranslation()
	const trpc = useTRPC()
	const [query, setQuery] = useState('')
	const [term, setTerm] = useState<{ q: string; focus?: { lat: number; lon: number } } | null>(null)
	const [overlayHeight, setOverlayHeight] = useState(0)
	const keyboardHeight = useKeyboardHeight()
	const { height: windowHeight } = useWindowDimensions()
	const inputRef = useRef<TextInput>(null)
	const { chosenPlace, offline, from, entities, ownAssetId } = search

	useEffect(() => {
		inputRef.current?.focus()
	}, [])

	// The position updates about once a second: read it through a ref so a new fix never
	// pushes the geocoder call back.
	const fromRef = useRef(from)
	fromRef.current = from
	useEffect(() => {
		const q = query.trim()
		if (q.length < MIN_PLACE_QUERY_LENGTH) {
			setTerm(null)
			return
		}
		const handle = setTimeout(() => setTerm({ q, focus: fromRef.current }), DEBOUNCE_MS)
		return () => clearTimeout(handle)
	}, [query])

	const placesQuery = useQuery({
		...trpc.geocode.search.queryOptions({
			query: term?.q ?? '',
			focus: term?.focus,
			operationId: search.operationId,
		}),
		enabled: term !== null && !offline,
	})
	const data = placesQuery.data
	const view = useMemo(
		() =>
			resolveSearchView({
				query,
				entities,
				ownAssetId,
				from,
				locale: i18n.language,
				placesUnavailable: offline || placesQuery.isError,
				placesAnswer: term && data ? { query: term.q, places: data.map(toSearchPlace) } : null,
			}),
		[query, entities, ownAssetId, from, i18n.language, offline, placesQuery.isError, term, data],
	)

	const resultsTop = rowTop + MAP_TOP_ROW_HEIGHT_PX
	const maxHeight = searchResultsMaxHeight({
		top: resultsTop + 8,
		overlayHeight,
		windowHeight,
		keyboardHeight,
	})

	function clear() {
		setQuery('')
		setTerm(null)
		search.onClearPlace()
		inputRef.current?.focus()
	}
	function close() {
		Keyboard.dismiss()
		search.onClose()
	}

	return (
		<>
			{/* A tap off the search closes it, without reaching the map. Invisible. */}
			<TouchableOpacity
				style={StyleSheet.absoluteFill}
				activeOpacity={1}
				onPress={close}
				onLayout={(event) => setOverlayHeight(event.nativeEvent.layout.height)}
				testID="map-search-backdrop"
				accessibilityRole="button"
				accessibilityLabel={t('field.mapSearch.close')}
			/>
			<View style={[styles.field, { top: rowTop, right: rowRight }]} testID="map-search-container">
				<TouchableOpacity
					style={styles.iconButton}
					onPress={close}
					testID="map-search-collapse"
					accessibilityRole="button"
					accessibilityLabel={t('field.mapSearch.close')}
				>
					<ChevronLeft size={24} color={colors.foreground} />
				</TouchableOpacity>
				<TextInput
					ref={inputRef}
					style={styles.input}
					value={query}
					onChangeText={(text) => {
						setQuery(text)
						if (chosenPlace) search.onClearPlace()
					}}
					placeholder={t('field.mapSearch.placeholder')}
					placeholderTextColor={colors.mutedForeground}
					autoCorrect={false}
					returnKeyType="search"
					accessibilityLabel={t('field.mapSearch.label')}
				/>
				{query.length > 0 && (
					<TouchableOpacity
						style={styles.iconButton}
						onPress={clear}
						testID="map-search-clear"
						accessibilityRole="button"
						accessibilityLabel={t('field.mapSearch.clear')}
					>
						<X size={22} color={colors.mutedForeground} />
					</TouchableOpacity>
				)}
			</View>
			{!chosenPlace && (
				<View style={[styles.results, { top: resultsTop }]} pointerEvents="box-none">
					<MapSearchResults
						view={view}
						maxHeight={maxHeight}
						onSelectEntity={(entity) => {
							Keyboard.dismiss()
							search.onSelectEntity(entity)
						}}
						onChoosePlace={(place) => {
							Keyboard.dismiss()
							setQuery(place.item.name)
							search.onChoosePlace(place)
						}}
					/>
				</View>
			)}
			<SearchPlaceSheet
				place={chosenPlace}
				canCreatePoi={search.canCreatePoi}
				onAddPoiHere={() => chosenPlace && search.onAddPoiHere(chosenPlace.item)}
				onClose={close}
			/>
		</>
	)
}

function toSearchPlace(place: {
	label: string
	context?: string | null
	lat: number
	lon: number
}): SearchPlace {
	return { name: place.label, context: place.context ?? null, lat: place.lat, lon: place.lon }
}

// Values from docs/design-refs/1648-carte-terrain/source/Recherche.dc.html.
const useStyles = themedStyles((colors) => ({
	fab: {
		position: 'absolute',
		left: MAP_EDGE_PX,
		width: MAP_CONTROL_SIZE_PX,
		height: MAP_CONTROL_SIZE_PX,
		borderRadius: MAP_CONTROL_SIZE_PX / 2,
		backgroundColor: colors.card,
		alignItems: 'center',
		justifyContent: 'center',
		...shadow.sm,
	},
	field: {
		position: 'absolute',
		left: MAP_EDGE_PX,
		height: MAP_TOP_ROW_HEIGHT_PX,
		borderRadius: MAP_TOP_ROW_HEIGHT_PX / 2,
		paddingHorizontal: 4,
		flexDirection: 'row',
		alignItems: 'center',
		backgroundColor: colors.card,
		...shadow.md,
	},
	iconButton: {
		width: 44,
		height: 44,
		borderRadius: 10,
		alignItems: 'center',
		justifyContent: 'center',
	},
	input: {
		flex: 1,
		minWidth: 0,
		fontSize: 16,
		fontFamily: fontFamily.normal,
		color: colors.foreground,
		padding: 0,
	},
	results: { position: 'absolute', left: MAP_EDGE_PX, right: MAP_EDGE_PX },
}))
