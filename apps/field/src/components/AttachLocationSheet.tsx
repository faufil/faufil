import { type IconName, type MessageLocationInput, decimalCoordinates } from '@faufil/domain'
import { LocateFixed, Map as MapIcon, MapPin, Search } from 'lucide-react-native'
import { type ReactNode, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { TouchableOpacity, View } from 'react-native'

import { useLocationChoices } from '../hooks/useLocationChoices'
import { distanceAway } from '../lib/distance-away'
import { formatLocaleTime } from '../lib/format-locale-date'
import { ICON_COMPONENTS } from '../lib/icons'
import type { AssetLocationChoice, DisabledReason } from '../lib/location-choices'
import type { LocationReading } from '../lib/location/types'
import { statusTextColor } from '../lib/status-text-color'
import { fontFamily, fontSize, spacing, themedStyles, useTheme } from '../theme'
import { BottomSheet } from './BottomSheet'
import { Text, TextInput } from './Text'

interface Props {
	visible: boolean
	operationId: string
	reading: LocationReading | null // The SDK's cache, never a fresh fix
	isPaused: boolean
	ownAssetId: string | null
	onClose: () => void
	onAttach: (location: MessageLocationInput) => void
	onChooseOnMap: () => void // Once the sheet has closed
}

type Choice = { kind: 'attach'; location: MessageLocationInput } | { kind: 'map' }

// « Joindre un lieu » (maquette 09): search by name or coordinates, « Ma position »,
// « Choisir sur la carte », then the POI and the Moyens, nearest first. Back closes it,
// the composer keeps its text.
export function AttachLocationSheet(props: Props) {
	const chosen = useRef<Choice | null>(null)
	const choose = (choice: Choice) => {
		chosen.current = choice
		props.onClose()
	}
	return (
		<BottomSheet
			visible={props.visible}
			onClose={props.onClose}
			onDismissed={() => {
				const choice = chosen.current
				chosen.current = null
				if (choice?.kind === 'attach') props.onAttach(choice.location)
				if (choice?.kind === 'map') props.onChooseOnMap()
			}}
		>
			<LocationList {...props} onChoose={choose} />
		</BottomSheet>
	)
}

type ListProps = Pick<Props, 'operationId' | 'reading' | 'isPaused' | 'ownAssetId'> & {
	onChoose: (choice: Choice) => void
}

// Mounted only while the sheet is: its queries are read from the cache when it opens,
// and the search starts empty each time.
function LocationList({ onChoose: choose, ...options }: ListProps) {
	const styles = useStyles()
	const { colors, scheme } = useTheme()
	const { t, i18n } = useTranslation()
	const [query, setQuery] = useState('')
	const { choices, poiColor } = useLocationChoices({ ...options, query })
	const distance = (meters: number | null) =>
		meters === null ? null : distanceAway(t, meters, i18n.language)
	const reasonText = (reason: DisabledReason) => t(`field.messages.place.${reason}`)
	const assetDetail = (asset: AssetLocationChoice) =>
		asset.disabled
			? reasonText(asset.disabled)
			: asset.seenAt
				? t('field.messages.place.seenAt', { time: formatLocaleTime(i18n.language, asset.seenAt) })
				: null
	const tint = (color: string | null | undefined) =>
		color ? statusTextColor(color, scheme, colors) : colors.strongIcon

	// One View: the sheet's own gap would otherwise space every row out.
	return (
		<View>
			<Text style={styles.title} accessibilityRole="header">
				{t('field.messages.place.attach')}
			</Text>
			<View style={styles.search}>
				<Search size={20} color={colors.mutedForeground} />
				<TextInput
					style={styles.searchInput}
					value={query}
					onChangeText={setQuery}
					placeholder={t('field.messages.place.searchPlaceholder')}
					placeholderTextColor={colors.mutedForeground}
					autoCorrect={false}
					testID="attach-location-search"
				/>
			</View>
			{choices.point && (
				<LocationRow
					icon={<MapPin size={22} color={colors.warningStrong} />}
					title={decimalCoordinates(choices.point.lat, choices.point.lon)}
					onPress={() => choices.point && choose({ kind: 'attach', location: choices.point })}
					testID="attach-location-point"
				/>
			)}
			<LocationRow
				icon={<LocateFixed size={22} color={colors.strongIcon} />}
				title={t('field.messages.place.myPosition')}
				plain
				detail={choices.self.disabled ? reasonText(choices.self.disabled) : null}
				onPress={
					choices.self.location
						? () =>
								choices.self.location && choose({ kind: 'attach', location: choices.self.location })
						: null
				}
				testID="attach-location-self"
			/>
			<LocationRow
				icon={<MapIcon size={22} color={colors.strongIcon} />}
				title={t('field.messages.place.chooseOnMap')}
				plain
				onPress={() => choose({ kind: 'map' })}
				testID="attach-location-map"
			/>
			{choices.pois.length > 0 && (
				<Text style={styles.section}>{t('field.messages.place.pois')}</Text>
			)}
			{choices.pois.map((poi) => {
				const Icon = ICON_COMPONENTS[poi.location.icon as IconName] ?? MapPin
				return (
					<LocationRow
						key={poi.location.id}
						icon={<Icon size={22} color={tint(poiColor(poi.poiTypeId))} />}
						title={poi.location.name}
						detail={distance(poi.distanceMeters)}
						onPress={() => choose({ kind: 'attach', location: poi.location })}
						testID={`attach-location-poi-${poi.location.id}`}
					/>
				)
			})}
			{choices.assets.length > 0 && (
				<Text style={styles.section}>{t('field.messages.place.assets')}</Text>
			)}
			{choices.assets.map((asset) => {
				const Icon = ICON_COMPONENTS[asset.icon as IconName] ?? MapPin
				const location = asset.location
				return (
					<LocationRow
						key={asset.id}
						icon={<Icon size={22} color={tint(asset.color)} />}
						title={asset.name}
						detail={assetDetail(asset)}
						onPress={location ? () => choose({ kind: 'attach', location }) : null}
						testID={`attach-location-asset-${asset.id}`}
					/>
				)
			})}
		</View>
	)
}

interface RowProps {
	icon: ReactNode
	title: string
	detail?: string | null
	plain?: boolean // An action, not a named place: regular weight
	onPress: (() => void) | null // null: greyed, the detail says why
	testID: string
}

function LocationRow({ icon, title, detail, plain = false, onPress, testID }: RowProps) {
	const styles = useStyles()
	const label = [title, detail].filter(Boolean).join(', ')
	return (
		<TouchableOpacity
			style={[styles.row, !onPress && styles.disabled]}
			disabled={!onPress}
			onPress={onPress ?? undefined}
			accessibilityRole="button"
			accessibilityLabel={label}
			accessibilityState={{ disabled: !onPress }}
			testID={testID}
		>
			{icon}
			<Text style={[styles.rowTitle, plain && styles.rowTitlePlain]} numberOfLines={1}>
				{title}
			</Text>
			{detail ? <Text style={styles.rowDetail}>{detail}</Text> : null}
		</TouchableOpacity>
	)
}

const useStyles = themedStyles((colors) => ({
	title: {
		fontSize: fontSize.lg,
		fontFamily: fontFamily.heading.semibold,
		color: colors.foreground,
		paddingHorizontal: spacing[4],
		paddingTop: spacing[2],
		paddingBottom: spacing[3],
	},
	search: {
		flexDirection: 'row',
		alignItems: 'center',
		gap: spacing[2],
		marginHorizontal: spacing[4],
		marginBottom: spacing[2],
		paddingHorizontal: spacing[3],
		height: 48,
		borderWidth: 1,
		borderColor: colors.inputBorder,
		borderRadius: 12,
		backgroundColor: colors.inputSurface,
	},
	searchInput: { flex: 1, fontSize: fontSize.base, color: colors.foreground },
	section: {
		fontSize: fontSize.sm,
		fontFamily: fontFamily.semibold,
		color: colors.mutedForeground,
		paddingHorizontal: spacing[4],
		paddingTop: spacing[3],
		paddingBottom: spacing[1],
	},
	row: {
		flexDirection: 'row',
		alignItems: 'center',
		gap: spacing[3],
		minHeight: 52,
		paddingHorizontal: spacing[4],
	},
	disabled: { opacity: 0.45 },
	rowTitle: {
		flex: 1,
		fontSize: fontSize.base,
		fontFamily: fontFamily.semibold,
		color: colors.foreground,
	},
	rowTitlePlain: { fontFamily: fontFamily.normal },
	rowDetail: { fontSize: fontSize.sm, color: colors.mutedForeground },
}))
