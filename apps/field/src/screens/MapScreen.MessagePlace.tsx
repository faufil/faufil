import {
	type IconName,
	decimalCoordinates,
	formatDistanceMeters,
	haversineDistanceMeters,
} from '@faufil/domain'
import { NavigationContext } from '@react-navigation/native'
import { ArrowLeft, LocateFixed, MapPin, Navigation } from 'lucide-react-native'
import { useContext, useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { Linking, Platform } from 'react-native'

import { MapSheet } from '../components/MapSheet'
import { SheetButton, SheetHeader } from '../components/MapSheetParts'
import { ICON_COMPONENTS } from '../lib/icons'
import type { LocationReading } from '../lib/location/types'
import { setMapPlaceRequest, useMapPlaceRequest } from '../lib/map-place-request'
import type { MapPlaceRequest } from '../lib/message-place'
import { useTheme } from '../theme'

interface Props {
	request: MapPlaceRequest | null
	lastReading: LocationReading | null
	onOpenPoi: (poiId: string) => void
}

// What the camera centres on (a « Localiser » first) and the message's marker.
export function useMessagePlaceTarget<T extends { id: string; lat: number; lon: number }>(
	locatedPoi: T | null,
) {
	const request = useMapPlaceRequest()
	return {
		request,
		shownPoi: locatedPoi ?? request?.located ?? null,
		marker: request?.marker ?? null,
	}
}

// The phone's own navigation app, which can guide to a point no POI stands for.
function openNavigationApp({ lat, lon }: { lat: number; lon: number }) {
	const url =
		Platform.OS === 'ios' ? `maps:?daddr=${lat},${lon}` : `geo:${lat},${lon}?q=${lat},${lon}`
	void Linking.openURL(url).catch(() => undefined)
}

// (maquette 12): a place touched in Messages. A known POI opens its own sheet; a point,
// a Moyen or a POI deleted since opens this one. Leaving the Map forgets it.
export function MapScreenMessagePlace({ request, lastReading, onOpenPoi }: Props) {
	const { colors } = useTheme()
	const { t, i18n } = useTranslation()
	const navigation = useContext(NavigationContext)
	const poiId = request?.poiId
	// biome-ignore lint/correctness/useExhaustiveDependencies: opens once per request, not per render.
	useEffect(() => {
		if (poiId) onOpenPoi(poiId)
	}, [request])
	useEffect(() => navigation?.addListener('blur', () => setMapPlaceRequest(null)), [navigation])

	const sheet = request?.sheet
	const at = request?.marker
	if (!sheet || !at) return null
	const Icon =
		ICON_COMPONENTS[sheet.icon as IconName] ?? (sheet.kind === 'self' ? LocateFixed : MapPin)
	const coordinates = decimalCoordinates(at.lat, at.lon)
	const distance = lastReading
		? t('field.messages.place.distance', {
				distance: formatDistanceMeters(haversineDistanceMeters(lastReading, at), i18n.language),
			})
		: null
	const close = () => setMapPlaceRequest(null)
	return (
		<MapSheet
			visible
			onClose={close}
			header={
				<SheetHeader
					icon={<Icon size={22} color={colors.foreground} />}
					iconColor={colors.muted}
					title={sheet.title}
					status={distance}
					detail={sheet.title === coordinates ? null : coordinates}
					onClose={close}
				/>
			}
		>
			<SheetButton
				label={t('field.destination.goThere')}
				variant="primary"
				icon={Navigation}
				onPress={() => openNavigationApp(at)}
				testID="message-place-go-there"
			/>
			<BackToMessagesButton />
		</MapSheet>
	)
}

// « Retour aux Messages » (maquette 12), also under a known POI's own sheet when the
// message opened it: `poiId` then says which.
export function BackToMessagesButton({ poiId }: { poiId?: string }) {
	const { t } = useTranslation()
	const navigation = useContext(NavigationContext)
	const request = useMapPlaceRequest()
	if (!request || (poiId !== undefined && request.poiId !== poiId)) return null
	return (
		<SheetButton
			label={t('field.messages.place.backToMessages')}
			variant="secondary"
			icon={ArrowLeft}
			onPress={() => {
				setMapPlaceRequest(null)
				navigation?.navigate('Messages' as never)
			}}
			testID="message-place-back"
		/>
	)
}
