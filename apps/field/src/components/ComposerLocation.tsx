import {
	type IconName,
	type MessageLocationInput,
	decimalCoordinates,
	haversineDistanceMeters,
} from '@faufil/domain'
import { NavigationContext } from '@react-navigation/native'
import { LocateFixed, MapPin, X } from 'lucide-react-native'
import { useContext, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { TouchableOpacity, View } from 'react-native'

import { distanceAway } from '../lib/distance-away'
import { ICON_COMPONENTS } from '../lib/icons'
import type { LocationReading } from '../lib/location/types'
import { startPointPick, takePickedPoint, usePointPick } from '../lib/map-point-pick'
import { fontFamily, fontSize, radius, spacing, themedStyles, useTheme } from '../theme'
import { AttachLocationSheet } from './AttachLocationSheet'
import { Text } from './Text'

interface Options {
	operationId: string
	lastReading: LocationReading | null
	isPaused: boolean
	ownAssetId: string | null
}

// The one place a message carries (a second one replaces the first), its sheet, and the
// point chosen on the Map tab, which comes back here once « Joindre ce point » is touched.
export function useComposerLocation(options: Options) {
	const navigation = useContext(NavigationContext)
	const [location, setLocation] = useState<MessageLocationInput | null>(null)
	// null until first opened: a sheet mounted closed would run a close of its own.
	const [sheetOpen, setSheetOpen] = useState<boolean | null>(null)
	const pick = usePointPick()
	useEffect(() => {
		if (pick.status !== 'picked') return
		const point = takePickedPoint()
		if (point) setLocation({ kind: 'point', ...point })
	}, [pick])

	const chip = location ? (
		<ComposerLocationChip
			location={location}
			reading={options.lastReading}
			onRemove={() => setLocation(null)}
		/>
	) : null
	const sheet = sheetOpen !== null && (
		<AttachLocationSheet
			visible={sheetOpen}
			{...options}
			reading={options.lastReading}
			onClose={() => setSheetOpen(false)}
			onAttach={setLocation}
			onChooseOnMap={() => {
				startPointPick()
				navigation?.navigate('Map' as never)
			}}
		/>
	)
	return {
		attached: location,
		clear: () => setLocation(null),
		open: () => setSheetOpen(true),
		chip,
		sheet,
	}
}

interface ChipProps {
	location: MessageLocationInput
	reading: LocationReading | null
	onRemove: () => void
}

type Translate = (key: string, options?: Record<string, unknown>) => string

// The chip's name and second line: the distance from here, or for « Ma position » the
// coordinates that leave with the message.
function chipText(
	location: MessageLocationInput,
	reading: LocationReading | null,
	t: Translate,
	language: string,
) {
	const at =
		location.lat !== undefined && location.lon !== undefined
			? { lat: location.lat, lon: location.lon }
			: null
	const coordinates = at ? decimalCoordinates(at.lat, at.lon) : null
	if (location.kind === 'self') {
		return { title: t('field.messages.place.myPosition'), detail: coordinates }
	}
	const title = location.kind === 'point' ? (coordinates ?? '') : location.name
	const meters = at && reading ? haversineDistanceMeters(reading, at) : null
	const detail = meters === null ? null : distanceAway(t, meters, language)
	return { title, detail }
}

function ComposerLocationChip({ location, reading, onRemove }: ChipProps) {
	const styles = useStyles()
	const { colors } = useTheme()
	const { t, i18n } = useTranslation()
	const { title, detail } = chipText(location, reading, t, i18n.language)
	const named = location.kind === 'poi' || location.kind === 'asset'
	const fallback = location.kind === 'self' ? LocateFixed : MapPin
	const Icon = (named && ICON_COMPONENTS[location.icon as IconName]) || fallback
	return (
		<View style={styles.chip} testID="composer-location">
			<Icon
				size={20}
				color={location.kind === 'point' ? colors.warningStrong : colors.strongIcon}
			/>
			<View style={styles.text}>
				<Text style={styles.title} numberOfLines={1}>
					{title}
				</Text>
				{detail ? <Text style={styles.detail}>{detail}</Text> : null}
			</View>
			<TouchableOpacity
				style={styles.remove}
				onPress={onRemove}
				accessibilityRole="button"
				accessibilityLabel={t('field.messages.place.remove', { name: title })}
				testID="composer-location-remove"
			>
				<X size={18} color={colors.foreground} />
			</TouchableOpacity>
		</View>
	)
}

const useStyles = themedStyles((colors) => ({
	chip: {
		flexDirection: 'row',
		alignItems: 'center',
		gap: spacing[3],
		paddingLeft: spacing[3],
		borderRadius: radius.md,
		backgroundColor: colors.muted,
	},
	text: { flex: 1, paddingVertical: spacing[2] },
	title: { fontSize: fontSize.base, fontFamily: fontFamily.semibold, color: colors.foreground },
	detail: { fontSize: fontSize.sm, color: colors.mutedForeground },
	remove: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
}))
