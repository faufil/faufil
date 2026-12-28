import { type IconName, generateId } from '@faufil/domain'
import { Locate, MapPin, Navigation } from 'lucide-react-native'
import { type ReactNode, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useAnnounceOnAppear } from '../hooks/useAnnounceOnAppear'
import type { FieldOutboxApi, SubmitOutcome } from '../hooks/useFieldOutbox'
import { resolveIconColor } from '../lib/contrast-color'
import { formatDistanceMeters, haversineDistanceMeters } from '../lib/geo'
import { ICON_COMPONENTS } from '../lib/icons'
import type { LocationReading } from '../lib/location/types'
import { presentOwnPoiArrival } from '../lib/notifications/poi-arrival'
import type { OutboxEntry } from '../lib/poi-outbox'
import { genericFailureMessageKey, queuedFeedbackKey } from '../lib/poi-outbox-drain'
import { joinStatusParts } from '../lib/trip-status'
import { themedStyles } from '../theme'
import { MapSheet } from './MapSheet'
import { SheetHeader } from './MapSheetParts'
import { OtherPoiActions, PoiSheetConfirmation, TripActions } from './PoiSheetActions'
import { PoiSheetMenu } from './PoiSheetMenu'
import type { PoiTourBuilder } from './PoiTourActions'
import { Text } from './Text'

interface PoiInfo {
	id: string
	name: string
	icon: IconName
	color: string
	lat: number
	lon: number
	address: string | null // server-computed, read-only; null means no address
	typeName: string // The POI Type's name, shown like a Zone's Type on its sheet
	dangerous?: boolean
}

// Not named `Assignment` — CONTEXT.md keeps that word for User↔Asset; this is the User's
// POI Assignment (`poi_assignments`).
interface PoiAssignmentInfo {
	id: string
	// ISO strings (no superjson transformer).
	acknowledgedAt: string | null
	arrivedAt: string | null
}

interface Props {
	visible: boolean
	operationId: string
	poi: PoiInfo | null
	selfReading: LocationReading | null
	// Set only when `poi` is the caller's own trip: the sheet is then the trip sheet.
	assignment: PoiAssignmentInfo | null
	// non-null exactly when « Y aller » may show (the caller has a current
	// Asset and may use the self-service door), computed by the caller.
	selfAssign: { assetId: string } | null
	// « Annuler le trajet », never for an Observateur.
	canUnassign: boolean
	// Admin/Éditeur, or the POI's own author: the ⋯ menu shows only then.
	canModify: boolean
	onEdit: () => void
	onDelete: () => void
	// The caller's trip in progress, if any: the trip sheet's status line, and the
	// POI « Y aller » would abandon.
	currentTrip: { poiName: string; status: string } | null
	// The trip's second button: « Naviguer » on the map, « Localiser » from « Moi » (no map).
	onNavigate?: () => void
	onLocate?: () => void
	coversTabs?: boolean
	onClose: () => void
	// Every action goes through the shared field outbox, so none can
	// stay disabled behind an offline mutation stuck pending.
	outbox: FieldOutboxApi
	tourBuilder?: PoiTourBuilder // On the map: « Commencer une tournée »
	footer?: ReactNode // « Retour aux Messages » when opened from a message
}

type Confirming = 'none' | 'unassign' | 'switch'

// What to say about an action's outcome, if anything: queued, or refused.
function feedbackFor(outcome: SubmitOutcome, quietWhenQueued: boolean): string | null {
	// `accepted: false`: the outbox was full and nothing was queued.
	if (outcome.kind === 'queued' && !(quietWhenQueued && outcome.accepted)) {
		return queuedFeedbackKey(outcome.accepted)
	}
	if (outcome.kind === 'gave-up') return genericFailureMessageKey(outcome.messageKey)
	return null
}

function secondaryAction(
	t: (key: string) => string,
	onNavigate: (() => void) | undefined,
	onLocate: (() => void) | undefined,
) {
	if (onNavigate)
		return { label: t('field.destination.navigate'), icon: Navigation, onPress: onNavigate }
	if (onLocate) return { label: t('field.destination.locate'), icon: Locate, onPress: onLocate }
	return null
}

function isArrivalFor(assignmentId: string) {
	return (entry: OutboxEntry) =>
		entry.kind === 'poi-mark-arrived' &&
		entry.poiAssignmentId === assignmentId &&
		entry.status !== 'failed'
}

// The sheet of a POI on the map, and of the « Moi » tab's destination. The
// caller's own trip (planche 12): « Je suis arrivé », « Naviguer », « Annuler le trajet ».
// Any other POI (planche 14): « Y aller », « Ajouter à la tournée ». « Modifier » and
// « Supprimer » sit in the ⋯ menu, for whoever may do them.
export function PoiDestinationSheet({
	visible,
	operationId,
	poi,
	selfReading,
	assignment,
	selfAssign,
	canUnassign,
	canModify,
	onEdit,
	onDelete,
	currentTrip,
	onNavigate,
	onLocate,
	coversTabs,
	onClose,
	outbox,
	tourBuilder,
	footer,
}: Props) {
	const styles = useStyles()
	const { t, i18n } = useTranslation()

	// One submitting flag per action, never a mutation's `isPending`.
	const [arriveSubmitting, setArriveSubmitting] = useState(false)
	const [selfAssignSubmitting, setSelfAssignSubmitting] = useState(false)
	const [unassignSubmitting, setUnassignSubmitting] = useState(false)
	// The outcome of the last action when it needs saying: queued, or refused.
	const [feedbackKey, setFeedbackKey] = useState<string | null>(null)
	const [confirming, setConfirming] = useState<Confirming>('none')
	const [menuOpen, setMenuOpen] = useState(false)
	// A new POI, or the sheet reopening, always starts on its plain view.
	// biome-ignore lint/correctness/useExhaustiveDependencies: `poi?.id` and `visible` are the reset triggers.
	useEffect(() => {
		setFeedbackKey(null)
		setConfirming('none')
		setMenuOpen(false)
	}, [poi?.id, visible])

	// `polite`: the outcome of an action the crew member just took.
	useAnnounceOnAppear(feedbackKey ? t(feedbackKey) : null)

	if (!poi) return null

	async function submit(
		entry: Parameters<FieldOutboxApi['submit']>[0],
		setSubmitting: (value: boolean) => void,
		{ quietWhenQueued = false } = {},
	) {
		setSubmitting(true)
		setFeedbackKey(null)
		try {
			setFeedbackKey(feedbackFor(await outbox.submit(entry), quietWhenQueued))
		} finally {
			setSubmitting(false)
		}
	}

	function handleMarkArrived() {
		if (!assignment || !poi) return
		presentOwnPoiArrival({ poiAssignmentId: assignment.id, poiName: poi.name })
		// A queued arrival shows as « Arrivée en attente d'envoi » instead (planche 15).
		void submit(
			{
				id: generateId(),
				kind: 'poi-mark-arrived',
				operationId,
				poiAssignmentId: assignment.id,
				createdAt: Date.now(),
				status: 'pending',
				attempts: 0,
			},
			setArriveSubmitting,
			{ quietWhenQueued: true },
		)
	}

	function handleSelfAssign() {
		if (!selfAssign || !poi) return
		setConfirming('none')
		void submit(
			{
				// Fixed before the first attempt: a resend is the same dispatch.
				id: generateId(),
				kind: 'poi-self-assign',
				operationId,
				poiId: poi.id,
				assetId: selfAssign.assetId,
				createdAt: Date.now(),
				status: 'pending',
				attempts: 0,
			},
			setSelfAssignSubmitting,
		)
	}

	function handleUnassign() {
		if (!assignment) return
		setConfirming('none')
		void submit(
			{
				id: generateId(),
				kind: 'poi-unassign',
				operationId,
				poiAssignmentId: assignment.id,
				createdAt: Date.now(),
				status: 'pending',
				attempts: 0,
			},
			setUnassignSubmitting,
		)
	}

	if (confirming !== 'none') {
		return (
			<MapSheet visible={visible} onClose={onClose} coversTabs={coversTabs}>
				<PoiSheetConfirmation
					confirming={confirming}
					poiName={poi.name}
					tripPoiName={currentTrip?.poiName ?? ''}
					unassignSubmitting={unassignSubmitting}
					onUnassign={handleUnassign}
					onSwitch={handleSelfAssign}
					onBack={() => setConfirming('none')}
				/>
			</MapSheet>
		)
	}

	// An unrecognized icon key (down-level app version) falls back.
	const Icon = ICON_COMPONENTS[poi.icon] ?? MapPin
	const distance = selfReading
		? formatDistanceMeters(haversineDistanceMeters(selfReading, poi), i18n.language)
		: null
	const status = assignment
		? (currentTrip?.status ?? distance)
		: joinStatusParts([poi.dangerous ? t('field.destination.danger') : null, distance])
	const secondary = secondaryAction(t, onNavigate, onLocate)

	return (
		<MapSheet
			visible={visible}
			onClose={onClose}
			coversTabs={coversTabs}
			header={
				<SheetHeader
					icon={<Icon color={resolveIconColor(poi.color)} size={22} />}
					iconColor={poi.color}
					title={poi.name}
					status={status}
					detail={joinStatusParts([poi.typeName, poi.address])}
					onClose={onClose}
					onMenu={canModify ? () => setMenuOpen((open) => !open) : undefined}
				/>
			}
			overlay={(headerHeight) =>
				menuOpen && (
					<PoiSheetMenu
						top={headerHeight}
						onDismiss={() => setMenuOpen(false)}
						onEdit={onEdit}
						onDelete={onDelete}
					/>
				)
			}
		>
			{feedbackKey && (
				<Text style={styles.feedback} accessibilityLiveRegion="polite">
					{t(feedbackKey)}
				</Text>
			)}
			{assignment && (
				<TripActions
					trip={assignment}
					arrivalPending={outbox.entries.some(isArrivalFor(assignment.id))}
					arriveSubmitting={arriveSubmitting}
					onArrive={handleMarkArrived}
					secondary={secondary}
					onUnassign={canUnassign ? () => setConfirming('unassign') : null}
					unassignSubmitting={unassignSubmitting}
				/>
			)}
			{!assignment && selfAssign && (
				<OtherPoiActions
					operationId={operationId}
					poiId={poi.id}
					assetId={selfAssign.assetId}
					submitting={selfAssignSubmitting}
					tourBuilder={tourBuilder}
					onGoThere={() => (currentTrip ? setConfirming('switch') : handleSelfAssign())}
				/>
			)}
			{footer}
		</MapSheet>
	)
}

const useStyles = themedStyles((colors) => ({
	feedback: { fontSize: 14, color: colors.mutedText },
}))
