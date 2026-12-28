import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Check } from 'lucide-react-native'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Keyboard } from 'react-native'

import { useLiaisonState } from '../hooks/useLiaison'
import { runLiaisonGatedAction } from '../lib/mutation-liaison-feedback'
import { isPoiVanished, shouldReseedPoiForm } from '../lib/poi-form-identity'
import type { RouterOutputs } from '../lib/trpc'
import { useTRPC } from '../lib/trpc'
import { MapSheet } from './MapSheet'
import { SheetButton, SheetTitle } from './MapSheetParts'
import { PoiForm } from './PoiForm'
import { PoiTypeList } from './PoiTypeList'
import { PoiTypeSheetHeader } from './PoiTypeSheetHeader'

type PoiRow = RouterOutputs['poi']['list'][number]
type PoiTypeRow = RouterOutputs['poiType']['list'][number]

// `poi.update` used to fire with no offline guard: react-query's default
// `networkMode: 'online'` pauses a mutation fired with no transport rather than
// failing it, so it sat pending until the Liaison came back and then saved (and
// closed the sheet) in silence. Same two-key shape as ChangeAssetSheet/
// PendingInvitationsSection's own use of `runLiaisonGatedAction`.
const POI_UPDATE_FEEDBACK_KEYS = {
	offline: 'field.poiCreate.offlineCannotSave',
	failed: 'common.mutationError',
}

interface Props {
	poi: PoiRow | null
	operationId: string
	poiTypes: PoiTypeRow[]
	onClose: () => void
}

// Same "create-then-edit" flow as App PC's own blank-map
// context menu (operation-map.tsx's createPoiAt/onEditPoi): MapScreen's
// long-press drops a POI immediately with a default name + first available
// type, then opens this sheet so the field User can refine name/type/
// dangerous right away, submitting via the ordinary poi.update mutation —
// native BottomSheet chrome instead of App PC's web dialog, same two-step
// shape.
export function CreatePoiSheet({ poi, operationId, poiTypes, onClose }: Props) {
	const { t } = useTranslation()
	const trpc = useTRPC()
	const queryClient = useQueryClient()

	const [name, setName] = useState('')
	const [poiTypeId, setPoiTypeId] = useState('')
	const [dangerous, setDangerous] = useState(false)
	// One feedback line above the actions, same shape as PoiDestinationSheet's
	// own `feedbackKey` — an i18n key, or null once it no longer applies.
	const [feedbackKey, setFeedbackKey] = useState<string | null>(null)
	// The type list in place of the form, after « Changer de type ».
	const [choosingType, setChoosingType] = useState(false)
	// The id of the POI this form is currently seeded for — a ref, not state,
	// so setting it doesn't itself trigger the reseed effect below. `null`
	// once the sheet has been dismissed (by us) or never opened yet.
	const seenPoiIdRef = useRef<string | null>(null)
	// MapScreen only ever mounts this sheet inside an Operation, same call
	// as ChangeAssetSheet's own `useLiaisonState(true)`.
	const liaison = useLiaisonState(true)
	const offline = liaison.status === 'lost'

	// See lib/poi-form-identity.ts for why this reseeds on identity, not on the
	// object: a coordinator renaming this same POI from App PC while the field
	// User is typing must not reset the field under their fingers.
	useEffect(() => {
		if (!poi || !shouldReseedPoiForm(poi.id, seenPoiIdRef.current)) return
		setName(poi.name)
		setPoiTypeId(poi.poiTypeId)
		setDangerous(poi.dangerous)
		setFeedbackKey(null)
		setChoosingType(false)
		seenPoiIdRef.current = poi.id
	}, [poi])

	// Picking a POI Type re-seeds the dangerous switch from that
	// Type's default (still overridable via the Switch below). The initial seed
	// above keeps the POI's own stored value; only an explicit Type change here
	// pulls the Type's default in.
	function handleSelectType(newTypeId: string) {
		setPoiTypeId(newTypeId)
		const type = poiTypes.find((pt) => pt.id === newTypeId)
		if (type) setDangerous(type.dangerous)
	}

	const updatePoi = useMutation(
		trpc.poi.update.mutationOptions({
			onSuccess: () => {
				queryClient.invalidateQueries({ queryKey: trpc.poi.list.queryKey({ operationId }) })
				handleClose()
			},
		}),
	)

	function handleSave() {
		if (!poi || !name.trim()) return
		runLiaisonGatedAction(offline, POI_UPDATE_FEEDBACK_KEYS, setFeedbackKey, (onError) =>
			updatePoi.mutate({ id: poi.id, name: name.trim(), poiTypeId, dangerous }, { onError }),
		)
	}

	// The one path that actually ends this form's local lifetime — Cancel, a
	// successful save, or dismissing the "vanished" message below all go
	// through here. Clearing `seenPoiIdRef` is what tells `isPoiVanished` this
	// close was deliberate, and what makes reopening this same POI later
	// reseed fresh rather than silently keeping whatever was last typed.
	function handleClose() {
		Keyboard.dismiss() // See `showTypeList`
		seenPoiIdRef.current = null
		onClose()
	}

	// The keyboard is closed while its field is still mounted: once it is gone,
	// Android can leave the keyboard open over the map.
	function showTypeList(show: boolean) {
		Keyboard.dismiss()
		setChoosingType(show)
	}

	const vanished = isPoiVanished(!!poi, seenPoiIdRef.current)
	const poiType = poiTypes.find((candidate) => candidate.id === poiTypeId)

	return (
		<MapSheet
			visible={!!poi || vanished}
			onClose={handleClose}
			followsKeyboard
			scrollable={!choosingType}
			header={
				choosingType ? (
					<PoiTypeSheetHeader
						title={t('field.poiForm.changeType')}
						onBack={() => showTypeList(false)}
						onClose={handleClose}
					/>
				) : undefined
			}
		>
			{vanished ? (
				<>
					<SheetTitle>{t('field.poiCreate.vanished')}</SheetTitle>
					<SheetButton label={t('common.close')} variant="secondary" onPress={handleClose} />
				</>
			) : choosingType ? (
				// « Changer de type » opens the same list as « Tous les types ».
				<PoiTypeList
					poiTypes={poiTypes}
					onSelect={(picked) => {
						handleSelectType(picked.id)
						showTypeList(false)
					}}
				/>
			) : poiType ? (
				<PoiForm
					title={t('field.poiForm.editTitle')}
					poiType={poiType}
					name={name}
					dangerous={dangerous}
					submitLabel={t('field.poiCreate.save')}
					submitIcon={Check}
					submitting={updatePoi.isPending}
					submitDisabled={!name.trim()}
					feedback={feedbackKey ? t(feedbackKey) : null}
					onChangeName={setName}
					onChangeDangerous={setDangerous}
					onChangeType={() => showTypeList(true)}
					onSubmit={handleSave}
					onCancel={handleClose}
				/>
			) : null}
		</MapSheet>
	)
}
