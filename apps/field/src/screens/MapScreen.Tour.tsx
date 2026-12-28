import { type IconName, generateId } from '@faufil/domain'
import { useQuery } from '@tanstack/react-query'
import {
	type Dispatch,
	type ReactNode,
	type SetStateAction,
	useEffect,
	useRef,
	useState,
} from 'react'
import { useTranslation } from 'react-i18next'

import { DestinationCard } from '../components/DestinationCard'
import { TourSheet } from '../components/TourSheet'
import { TourStrip } from '../components/TourStrip'
import { useArrivalSignal } from '../hooks/useArrivalSignal'
import type { FieldOutboxApi } from '../hooks/useFieldOutbox'
import { useMyTour } from '../hooks/useMyTour'
import { type NavigationResume, useCancelResumeWhenTourEnds } from '../hooks/useNavigationMode'
import { useTourGestures } from '../hooks/useTourGestures'
import type { LocationReading } from '../lib/location/types'
import { type ToastQueueState, type ToastTone, enqueueToast } from '../lib/toast-queue'
import { subscribeTourSheetRequests, takeTourSheetRequest } from '../lib/tour-sheet-request'
import type { TourChange } from '../lib/tour-view'
import { useTRPC } from '../lib/trpc'
import { type MapTourBuilderArgs, useMapTourBuilder } from './MapScreen.TourBuilder'
import { type TourMap, type TourMapArgs, useTourMap } from './MapScreen.TourMap'

interface Props extends MapTourBuilderArgs {
	operationId: string
	lastReading: LocationReading | null
	isPaused: boolean
	offline: boolean // Liaison lost: gestures are refused with a message, not queued (Tournée navigation aside)
	outbox: FieldOutboxApi // « Naviguer » goes through it
	navigationMode: boolean
	resume: NavigationResume
	headStatus: string | null // the head's « En route · 1,2 km · 4 min », for its sheet row
	typeOfPoi: (poiId: string) => { icon: IconName; color: string } | undefined
	frame: TourMapArgs['frame'] // The Tournée framed above its sheet
	onOpenPoi: (poiId: string) => void
	onAdvanced: () => void // « Naviguer » toward the next POI went through: the map follows
	setToasts: Dispatch<SetStateAction<ToastQueueState>>
}

export interface MapTour {
	nextCard: ReactNode // takes the destination card's place once the head is reached (planche 21)
	strip: ReactNode
	sheet: ReactNode
	map: TourMap // Its legs and the ranks on its POI
	sheetOpen: boolean // the map's cards and controls make way for it
	builder: ReturnType<typeof useMapTourBuilder> // « Nouvelle tournée »
}

type Translate = (key: string, options?: Record<string, unknown>) => string

function describeChange(change: TourChange, t: Translate): string {
	const parts = [t('field.tour.updated')]
	if (change.added > 0) parts.push(t('field.tour.changeAdded', { count: change.added }))
	if (change.removed > 0) parts.push(t('field.tour.changeRemoved', { count: change.removed }))
	if (change.reordered) parts.push(t('field.tour.changeReordered'))
	return parts.join(' · ')
}

// The Tournée on the map: « Arrivé à … » once, whichever door the arrival came
// through (`signalArrival`), then the next POI in the destination card's place, which only becomes
// the destination on « Naviguer ». The strip opens the sheet; both go at the end of the Tournée.
export function useMapTour(props: Props): MapTour {
	const { operationId, lastReading, isPaused, offline, navigationMode, setToasts } = props
	const { t } = useTranslation()
	const trpc = useTRPC()
	const { data: operation } = useQuery(trpc.operation.get.queryOptions({ id: operationId }))
	const { data: myRole } = useQuery(trpc.operationMember.myRole.queryOptions({ operationId }))
	const [sheetOpen, setSheetOpen] = useState(false)
	const sheetOpenRef = useRef(sheetOpen)
	sheetOpenRef.current = sheetOpen
	useEffect(() => {
		const open = () => takeTourSheetRequest() && setSheetOpen(true) // From Moi
		open()
		return subscribeTourSheetRequests(open)
	}, [])

	const toast = (message: string, tone: ToastTone) =>
		setToasts((queue) => enqueueToast(queue, { id: generateId(), message, tone }))

	const tour = useMyTour({ operationId, lastReading })
	const inTour = useRef(false) // a lone Dépêche's arrival keeps its own notification
	inTour.current = tour.view.phase === 'enRoute' || tour.view.phase === 'canAdvance'
	useArrivalSignal(({ poiName }) => {
		if (inTour.current) toast(t('field.tour.arrivedAt', { name: poiName }), 'success')
	})
	const gestures = useTourGestures({
		...{ operationId, offline, outbox: props.outbox, onAdvanced: props.onAdvanced },
		...tour.advance,
		// Said in the sheet when open; otherwise the card's « Naviguer » was refused.
		onRefused: (key) => {
			if (!sheetOpenRef.current) toast(t(key), 'warning')
		},
	})

	const { change, dismissChange } = tour // « Tournée mise à jour » from the PC: said once
	// biome-ignore lint/correctness/useExhaustiveDependencies: `change` is the trigger; `toast` and `t` are read at fire time.
	useEffect(() => {
		if (!change) return
		toast(describeChange(change, t), 'success')
		dismissChange()
	}, [change, dismissChange])

	const { view, assetId } = tour
	useCancelResumeWhenTourEnds(view.phase === 'enRoute' || view.phase === 'canAdvance', props.resume)
	const shown = assetId !== null && (view.phase === 'enRoute' || view.phase === 'canAdvance')
	useEffect(() => void (!shown && setSheetOpen(false)), [shown]) // the Tournée ended with its sheet open
	const map = useTourMap({ ...props, view, shown, sheetOpen })
	const builder = useMapTourBuilder(props, { shown, summary: map.stripSummary })
	const covered = builder.hides(sheetOpen)
	// The builder's sheet keeps its place while its first point makes the Tournée appear.
	const sheets = (tourSheet: ReactNode) => (
		<>
			{builder.sheet}
			{tourSheet}
		</>
	)
	if (!shown || !assetId) {
		return { nextCard: null, strip: null, sheet: sheets(null), map, sheetOpen: covered, builder }
	}

	const readOnly = myRole === 'OBSERVER'
	const next = view.phase === 'canAdvance' && !readOnly ? view.next : null
	// An unknown POI or type still gets its card: without it, nothing would move the Tournée on.
	const nextCard = next?.poiId && (
		<DestinationCard
			icon={props.typeOfPoi(next.poiId)?.icon ?? 'MapPin'}
			rank={next.rank}
			poiName={next.name ?? t('field.tour.unknownPoi')}
			address={null}
			eyebrow={t('field.tour.next')}
			distanceLabel={map.nextLabels(next).distance}
			etaLabel={map.nextLabels(next).eta}
			navigation={null}
			onOpen={() => next.poiId && props.onOpenPoi(next.poiId)}
			// A second tap while the first is in flight would skip a POI.
			onStartNavigation={() => !gestures.busy && gestures.advance(assetId)}
			onStopNavigation={() => {}}
			navigateBlockedReason={isPaused ? t('field.tour.pausedReason') : null}
		/>
	)
	const strip = builder.hides(navigationMode) ? null : (
		<TourStrip summary={map.stripSummary} onOpen={() => setSheetOpen(true)} />
	)
	const sheet = sheets(
		<TourSheet
			visible={sheetOpen}
			onClose={() => setSheetOpen(false)}
			assetId={assetId}
			view={view}
			{...map.sheet}
			stopIds={tour.stopIds}
			headStatus={props.headStatus}
			gestures={gestures}
			canReorder={operation?.fieldTourReorderEnabled === true}
			readOnly={readOnly}
		/>,
	)
	return { nextCard: nextCard || null, strip, sheet, map, sheetOpen: covered, builder }
}
