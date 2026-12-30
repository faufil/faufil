import { z } from 'zod'

import { countOpenSubscription } from '../navis-metrics'
import { withoutProfileImages } from '../profile-image'
import { realtimeEventBus, toFieldEvent } from '../realtime-events'
import { openStreamAccess } from '../stream-access'
import { protectedProcedure, router } from '../trpc'
import { canRespondToAlerts } from './alert-field'
import { closeBusIterator } from './close-bus-iterator'
import { createFieldPositionVisibility } from './field-position-visibility'
import { isPublicLinkServiceUser } from './message-attachment-rows'
import { isMessageVisibleToCaller } from './message-thread-access'
import { isPcEventVisible, toPcEvent } from './pc-event-visibility'

// Single generic subscription channel — one tRPC subscription
// per client instead of one per domain, each event self-describing via `type`. Client
// dispatch: switch on `event.type`, route to the matching React Query cache
// invalidate/update (see apps/command's operation-map.tsx for the first consumer).
// No resume-from-Last-Event-ID yet: a reconnecting client re-fetches.
export const realtimeRouter = router({
	subscribe: protectedProcedure.input(z.object({ operationId: z.string().uuid() })).subscription(
		countOpenSubscription(async function* ({ ctx, input, signal }) {
			// A non-member receives none of this Operation's events. Kicked off,
			// awaited only after: `events.next()` must run before any `await` so the
			// bus listener attaches synchronously, or a mutation fired right after
			// `subscribe()` returns could be missed (this procedure's tests guard it).
			// And read again once access may have been taken away.
			const access = openStreamAccess(ctx.session, input.operationId)
			const hideNames = isPublicLinkServiceUser(ctx.session.user.id)
			const events = realtimeEventBus.iterate('event')
			let pending = events.next()
			try {
				// Rejects on the very next tick for a non-member, not at some future event.
				await access.current()
				while (true) {
					const { value: event, done } = await pending
					if (done) return
					pending = events.next()
					// A client that left is a normal end, not an error for onError.
					if (signal?.aborted) return
					await access.current()
					if (!(await isPcEventVisible(ctx.session, input.operationId, event))) continue
					yield toPcEvent(event, await hideNames)
				}
			} finally {
				access.close()
				closeBusIterator(events)
			}
		}),
	),

	// App Terrain's single merged live channel, replacing 9 separate
	// per-screen SSE connections. Bottom tabs never unmount on blur, so a session that
	// visited a few tabs held all of them open at once, exhausting Android's per-host
	// OkHttp pool and hanging every other request. The planned fix was "one coarser
	// channel"; this is that channel.
	//
	// More than `subscribe` with a wider filter: `asset.position.updated` and
	// `message.created` carry a real authorization boundary narrower than
	// "whole Operation" (Organization-scoped / audience-scoped respectively) that
	// the raw channel — correctly — doesn't enforce, since App PC's own session is
	// already authorized to see everything (the PC
	// consumes `message.created` via the raw, unscoped `realtime.subscribe` above,
	// only App Terrain's merged channel re-checks audience). Both are re-checked
	// here via the exact same exported helpers their now-removed dedicated
	// procedures used (`isMessageVisibleToCaller` in routers/message-thread-access.ts,
	// re-resolved per event; positions: `field-position-visibility.ts`).
	// Every other domain the
	// field needs (`assignment.changed`, `asset.*`, `team.*`, `poi.*`,
	// `poiAssignment.created`/`.acknowledged`/`.unassigned`/`.arrived`/
	// `.routeUpdated`) carries no authorization boundary beyond `operationId`
	// (same as `subscribe` above), so those pass straight through.
	//
	// `zone.*`, `logEntry.created`, `assignment.selfChanged` (App PC-only
	// toast) and `message.read` (the field shows no read receipt) are
	// deliberately left out — no field screen consumes any of them (App Terrain has no
	// Zone/Journal-screen UI, and a self-service switch
	// shows in the roster/assignment state already
	// pushed by `assignment.changed`, never a separate alert to teammates), so
	// there's nothing here to invalidate for them.
	subscribeField: protectedProcedure
		.input(z.object({ operationId: z.string().uuid() }))
		.subscription(
			// biome-ignore lint/complexity/noExcessiveCognitiveComplexity: one flat switch over event types
			countOpenSubscription(async function* ({ ctx, input, signal }) {
				// Same floor and same non-blocking kickoff as `subscribe` above.
				const access = openStreamAccess(ctx.session, input.operationId)
				const hideImages = isPublicLinkServiceUser(ctx.session.user.id)
				const positions = createFieldPositionVisibility(ctx.session.user.id, input.operationId)
				const events = realtimeEventBus.iterate('event')
				let pending = events.next()
				try {
					await access.current()
					while (true) {
						const { value: event, done } = await pending
						if (done) return
						pending = events.next()
						if (signal?.aborted) return // See `subscribe` above
						// The role of now, not the one read at the opening.
						const { role } = await access.current()
						if (event.operationId !== input.operationId) continue
						positions.observe(event)

						switch (event.type) {
							// Operation-wide, no extra authorization boundary — same as `subscribe`.
							case 'assignment.changed':
							case 'asset.created':
							case 'asset.updated':
							case 'asset.deleted':
							case 'team.created':
							case 'team.updated':
							case 'team.deleted':
							case 'poi.created':
							case 'poi.updated':
							case 'poi.deleted':
							// A bulk import/lot deletion, no extra boundary like the poi.* cases above.
							case 'poi.batchChanged':
							case 'poiAssignment.created':
							case 'poiAssignment.acknowledged':
							case 'poiAssignment.unassigned':
							// Arrival also ends the dispatch (same effect as `unassigned`);
							// a crewmate's own device (not the one that triggered arrival) needs
							// this live too, same as every other case in this group.
							case 'poiAssignment.arrived':
							// The crew reloads its Tournée on this, no extra boundary.
							case 'tour.changed':
							case 'meshcore.replies': // Payload-free, `meshcore.pendingReplies` checks access
								yield event
								break

							// A route's `computing`/final status, needed live so
							// App Terrain's own map can show the "Calcul de l'itinéraire…" loader
							// symmetrically with App PC, without waiting for its own 15s poll to catch
							// up (e.g. the PC editing a POI or dragging a Moyen, which the field
							// device never locally triggered).
							case 'poiAssignment.routeUpdated':
								yield event
								break

							// Organization-scoped, without the places.
							case 'asset.position.updated':
								if (await positions.isVisible(event)) yield toFieldEvent(event)
								break

							// Audience-scoped, a removed file like its Message.
							case 'message.created':
							case 'message.attachmentRemoved': {
								const messageId = event.type === 'message.created' ? event.id : event.messageId
								const { id: userId } = ctx.session.user
								if (!(await isMessageVisibleToCaller(userId, input.operationId, messageId))) break
								yield withoutProfileImages(event, await hideImages)
								break
							}

							// An Alerte concerns its own crew member first,
							// and whoever answers for it: Admin/Éditeur and the Responsables d'alerte,
							// whose screen lists the Operation's Alertes live.
							case 'alert.changed':
								if (
									event.alert.userId === ctx.session.user.id ||
									(await canRespondToAlerts(input.operationId, ctx.session.user.id, role))
								) {
									yield event
								}
								break

							default:
								break
						}
					}
				} finally {
					access.close()
					closeBusIterator(events)
				}
			}),
		),
})
