import { generateId } from '@faufil/domain'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { type Dispatch, type SetStateAction, useCallback, useRef } from 'react'
import { useTranslation } from 'react-i18next'

import {
	type FailedPoiCreation,
	type PendingPoi,
	type PendingPoiType,
	beginPendingPoi,
	failPendingPoi,
	settlePendingPoi,
} from '../lib/pending-poi'
import { IDLE, type PoiCreationPayload, type PoiCreationState } from '../lib/poi-creation-flow'
import { type PoiCreateEntry, hasOutstandingEntries } from '../lib/poi-outbox'
import { classifySendFailure } from '../lib/poi-outbox-drain'
import { readPoiOutbox } from '../lib/poi-outbox-store'
import { type ToastQueueState, dismissToast, enqueueToast } from '../lib/toast-queue'
import { useTRPC } from '../lib/trpc'
import { mapColors } from '../theme/map-colors'
import type { FieldOutboxApi } from './useFieldOutbox'

interface Props {
	operationId: string
	outbox: FieldOutboxApi
	setPendingPois: Dispatch<SetStateAction<PendingPoi[]>>
	setToasts: Dispatch<SetStateAction<ToastQueueState>>
	setPoiFlow: Dispatch<SetStateAction<PoiCreationState>>
}

// The POI creation submission pipeline (the `poi.create` mutation,
// the provisional-marker/toast/outbox wiring around one attempt, and the
// toast "Réessayer"/withdraw action) — extracted out of MapScreen's own body
// as a single concern. `lib/pending-poi.ts`, `lib/toast-queue.ts` and
// `lib/poi-outbox-drain.ts` are already pure and tested; this hook only
// wires them together, same as MapScreen's own useMapSheets/
// useMapScreenRealtime precedent.
export function usePoiCreationSubmission({
	operationId,
	outbox,
	setPendingPois,
	setToasts,
	setPoiFlow,
}: Props) {
	const { t } = useTranslation()
	const trpc = useTRPC()
	const queryClient = useQueryClient()

	// Failed creations by client id, so « Réessayer » replays the exact same payload
	// without reopening the sheet or asking for anything again.
	const failedCreationsRef = useRef<Map<string, FailedPoiCreation>>(new Map())

	const createPoi = useMutation(
		trpc.poi.create.mutationOptions({
			onSuccess: () => {
				queryClient.invalidateQueries({ queryKey: trpc.poi.list.queryKey({ operationId }) })
				// The flow ends here. No follow-up "correct what was just created"
				// sheet: everything was already filled in before this call went out.
				setPoiFlow(IDLE)
			},
		}),
	)

	// Puts a creation in the outbox rather than the server: used both when a
	// direct attempt below never landed (`attempts: 1`, it already tried once) and
	// when an older write is still queued or in flight and this one must wait its
	// turn rather than possibly reaching the server first (`attempts: 0`, never tried).
	const enqueuePoiCreation = useCallback(
		(clientId: string, payload: PoiCreationPayload, poiType: PendingPoiType, attempts: number) => {
			const entry: PoiCreateEntry = {
				id: clientId,
				kind: 'poi-create',
				operationId,
				payload,
				icon: poiType.icon,
				color: poiType.color,
				createdAt: Date.now(),
				status: 'pending',
				attempts,
			}
			void outbox.enqueue(entry).then((accepted) => {
				setToasts((queue) =>
					enqueueToast(queue, {
						id: `poi-queued-${clientId}`,
						message: accepted
							? t('field.map.poiQueued', { type: poiType.name })
							: t('field.poiOutbox.full', { name: payload.name }),
						// A refused creation is a warning with an offer to retry by hand; a
						// queued one is merely information.
						tone: accepted ? 'pending' : 'warning',
						...(accepted ? {} : { action: { labelKey: 'field.map.retry', actionId: clientId } }),
					}),
				)
			})
		},
		[operationId, outbox, setToasts, t],
	)

	// One creation attempt — the first one and every retry go through here, which is what
	// makes « Réessayer » identical to the original submit rather than a second code path.
	// Per-call callbacks (not the shared mutation options) because everything below is
	// keyed on *this* attempt's client id.
	// biome-ignore lint/correctness/useExhaustiveDependencies: setPendingPois/setToasts are useMapSheets' own useState setters, stable across renders like any setState.
	const submitPoiCreation = useCallback(
		(clientId: string, payload: PoiCreationPayload, poiType: PendingPoiType) => {
			setPendingPois((pendings) =>
				beginPendingPoi(pendings, clientId, payload, poiType, mapColors.unsyncedFailed),
			)

			// This pipeline predates `useFieldOutbox.submit`'s generalisation
			// and keeps its own pending-marker/toast plumbing, so it never went
			// through `submit`'s own fast-path guard: firing this mutation unconditionally
			// let a POI created a moment after an older, still-queued-or-in-flight write
			// reach the server first. Same guard as `submit`, repeated here rather than
			// migrating this call site wholesale — reading the store's live value
			// (`readPoiOutbox`), not `outbox.entries`, which can lag it by a render.
			if (hasOutstandingEntries(readPoiOutbox())) {
				enqueuePoiCreation(clientId, payload, poiType, 0)
				return
			}

			// Registers this attempt in the shared queue as `sending` *before*
			// firing the request, the same way `submit`'s own fast path now does: without
			// this, a concurrent `submit()`/`submitPoiCreation()` call would also read the
			// queue as empty and also take its own direct path, racing this one unordered.
			// `registerSending` mutates the store synchronously before this call returns
			// (its own first `await` is further in), so the check above sees it immediately
			// on the very next call.
			void outbox.registerSending({
				id: clientId,
				kind: 'poi-create',
				operationId,
				payload,
				icon: poiType.icon,
				color: poiType.color,
				createdAt: Date.now(),
				status: 'pending',
				attempts: 0,
			})

			createPoi.mutate(
				// The id travels with the request, so a resend after an unknown
				// outcome is the same POI rather than a second one.
				{ id: clientId, operationId, ...payload },
				{
					onSuccess: (created) => {
						// A true success has never left a trace in the outbox for this
						// pipeline; drop the registration `registerSending` made above rather
						// than leaving a `sending` entry nothing will ever resolve.
						void outbox.discardSending(clientId)
						setPendingPois((pendings) => settlePendingPoi(pendings, clientId, created.id))
						failedCreationsRef.current.delete(clientId)
						// A retry that worked makes its own warning false — it must go even if
						// it never reached the front of the queue.
						setToasts((queue) => dismissToast(queue, `poi-failed-${clientId}`))
						setToasts((queue) =>
							enqueueToast(queue, {
								id: `poi-created-${clientId}`,
								message: t('field.map.poiCreated', { type: poiType.name }),
								tone: 'success',
							}),
						)
					},
					onError: (error) => {
						// The stand-in goes either way: a POI that looks created and is not is
						// exactly the failure to avoid.
						setPendingPois((pendings) => {
							const { pendings: next, failure } = failPendingPoi(pendings, clientId)
							if (failure) failedCreationsRef.current.set(clientId, { ...failure, poiType })
							return next
						})

						// A request that never landed is not a failed creation, it is a
						// creation waiting for coverage. It goes to the outbox and leaves on its
						// own; asking the user to press « Réessayer » in a dead zone (the older
						// behaviour) only ever worked for someone still holding their phone.
						//
						// The entry is already in the queue (`registerSending` above put
						// it there as `sending`); `retrySending` leaves it there as `pending` for
						// the drain loop rather than `enqueuePoiCreation` adding a second entry
						// under the same client id.
						if (classifySendFailure(error).kind === 'retry') {
							void outbox.retrySending(clientId)
							setToasts((queue) =>
								enqueueToast(queue, {
									id: `poi-queued-${clientId}`,
									message: t('field.map.poiQueued', { type: poiType.name }),
									tone: 'pending',
								}),
							)
							return
						}

						// A refusal: retrying by hand is the only thing that can help, and only
						// once whatever caused it changes. Same "never left a trace" rule as
						// `onSuccess` above — the outbox drawer only ever shows an entry once its
						// author saw a "queued" toast, which a refusal never gets.
						void outbox.discardSending(clientId)
						setToasts((queue) =>
							enqueueToast(queue, {
								id: `poi-failed-${clientId}`,
								message: t('field.map.poiCreateFailed', { type: poiType.name }),
								tone: 'warning',
								action: { labelKey: 'field.map.retry', actionId: clientId },
							}),
						)
					},
				},
			)
		},
		[createPoi, operationId, outbox, t, enqueuePoiCreation],
	)

	// The toast's action id *is* the failed attempt's client id — the retry replays the
	// stored payload verbatim, so nothing is re-entered.
	// biome-ignore lint/correctness/useExhaustiveDependencies: setToasts is useMapSheets' own useState setter, stable across renders like any setState.
	const handleToastAction = useCallback(
		(actionId: string) => {
			// Withdrawing a queued creation, or acknowledging one that gave up. Both
			// go through the outbox, which refuses to drop an entry whose request is already
			// in flight (that is how a POI ends up created with nothing left to reconcile).
			if (actionId.startsWith('outbox:')) {
				const clientId = actionId.slice('outbox:'.length)
				// This action id is only ever minted for a `poi-create` entry (MapScreen's
				// own map-marker tap handler, and above) — narrowed here so `entry.payload`
				// type-checks against the union of outbox kinds.
				const entry = outbox.entries.find(
					(candidate): candidate is PoiCreateEntry =>
						candidate.kind === 'poi-create' && candidate.id === clientId,
				)
				setToasts((queue) => dismissToast(queue, `outbox-${clientId}`))
				if (!entry) return
				if (entry.status === 'failed') {
					void outbox.dismiss(clientId)
					return
				}
				void outbox.cancel(clientId).then((cancelled) => {
					if (!cancelled) return
					setToasts((queue) =>
						enqueueToast(queue, {
							id: `outbox-cancelled-${clientId}`,
							message: t('field.poiOutbox.cancelled', { name: entry.payload.name }),
							tone: 'success',
						}),
					)
				})
				return
			}

			const failure = failedCreationsRef.current.get(actionId)
			setToasts((queue) => dismissToast(queue, `poi-failed-${actionId}`))
			if (!failure) return
			// A fresh client id: the retry is its own attempt, so two markers never share
			// an identity if the first one's response arrives late.
			submitPoiCreation(generateId(), failure.payload, failure.poiType)
		},
		[submitPoiCreation, outbox, t],
	)

	return {
		createPoiIsPending: createPoi.isPending,
		submitPoiCreation,
		handleToastAction,
	}
}
