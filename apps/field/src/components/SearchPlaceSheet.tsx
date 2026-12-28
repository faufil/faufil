import { formatDistanceMeters } from '@faufil/domain'
import { MapPin, MapPinPlus } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'

import type { ChosenPlace } from '../hooks/useMapSearchController'
import { useTheme } from '../theme'
import { MapSheet } from './MapSheet'
import { SheetButton, SheetHeader } from './MapSheetParts'

interface Props {
	place: ChosenPlace | null
	canCreatePoi: boolean
	onAddPoiHere: () => void
	onClose: () => void
}

// A place picked from the search (planche 18): its name, its distance, its town,
// and « Ajouter un POI ici » for whoever may create one.
export function SearchPlaceSheet({ place, canCreatePoi, onAddPoiHere, onClose }: Props) {
	const { colors } = useTheme()
	const { t, i18n } = useTranslation()
	const distance =
		place?.distanceMeters != null ? formatDistanceMeters(place.distanceMeters, i18n.language) : null
	return (
		<MapSheet
			visible={place !== null}
			onClose={onClose}
			header={
				place && (
					<SheetHeader
						icon={<MapPin size={22} color={colors.foreground} />}
						iconColor={colors.muted}
						title={place.item.name}
						status={distance}
						detail={place.item.context}
						onClose={onClose}
					/>
				)
			}
		>
			{place && canCreatePoi && (
				<SheetButton
					label={t('field.mapSearch.addPoiHere')}
					variant="primary"
					icon={MapPinPlus}
					onPress={onAddPoiHere}
					testID="map-search-add-poi-here"
				/>
			)}
		</MapSheet>
	)
}
