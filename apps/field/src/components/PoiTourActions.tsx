import { useQuery } from '@tanstack/react-query'
import { Plus, Route } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { SheetButton } from './MapSheetParts'
import { Text } from './Text'

import { useLiaisonState } from '../hooks/useLiaison'
import type { TourBuilder } from '../hooks/useTourBuilder'
import { useTourGestures } from '../hooks/useTourGestures'
import { holds } from '../lib/tour-builder'
import { useTRPC } from '../lib/trpc'
import { fontSize, themedStyles } from '../theme'

interface Props {
	operationId: string
	poiId: string
	// The caller's own Moyen, when they may use the self-send door (same gate as « M'assigner »).
	assetId: string
	// On the map only: « Commencer une tournée » without one, and « Ajouter à la tournée »
	// as a point of « Nouvelle tournée » while it is open (the screen reader's way, by the search).
	builder?: PoiTourBuilder
}

export type PoiTourBuilder = Pick<TourBuilder, 'open' | 'hasTour' | 'start' | 'tap'> | null

// « Ajouter à la tournée » on a POI's sheet: puts it last in the
// crew's Tournée, pinned. Hidden once the POI is already in a Tournée (a POI is in one
// at a time, §4), which also keeps the server's CONFLICT from ever being the answer.
export function PoiTourActions({ operationId, poiId, assetId, builder = null }: Props) {
	const styles = useStyles()
	const { t } = useTranslation()
	const trpc = useTRPC()
	const liaison = useLiaisonState(true)
	const { data: tours } = useQuery(trpc.tour.list.queryOptions({ operationId }))
	const gestures = useTourGestures({ operationId, offline: liaison.status === 'lost' })

	const alreadyPlanned = (tours ?? []).some((tour) => holds(tour, poiId))
	if (alreadyPlanned) return null
	if (builder && !builder.open && !builder.hasTour) {
		return (
			<SheetButton
				label={t('field.tour.start')}
				variant="secondary"
				icon={Route}
				onPress={() => builder.start(poiId)}
				testID="poi-start-tour"
			/>
		)
	}

	return (
		<>
			{gestures.feedbackKey && (
				<Text style={styles.feedback} accessibilityLiveRegion="polite">
					{t(gestures.feedbackKey)}
				</Text>
			)}
			<SheetButton
				label={t('field.tour.add')}
				variant="secondary"
				icon={Plus}
				disabled={gestures.busy}
				onPress={() => (builder?.open ? builder.tap(poiId) : gestures.addStop(assetId, poiId))}
				testID="poi-add-to-tour"
			/>
		</>
	)
}

const useStyles = themedStyles((colors) => ({
	feedback: { fontSize: fontSize.sm, color: colors.dangerText },
}))
