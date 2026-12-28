// Event bus typé générique — le pont entre "un événement est arrivé (MQTT, ou toute
// autre source plus tard)" et "une procédure de subscription tRPC le fait suivre au
// client". Volontairement générique : aucun nom d'événement Faufil (position reçue,
// statut changé...) n'est décidé ici, ça viendrait du cycle /to-spec →
// /to-tickets → /implement, pas inventé d'un bloc.
//
// Pattern d'usage prévu côté apps/api (à écrire lors de l'implémentation réelle) :
//
//   const bus = createEventBus<{ 'position.updated': SomeTypedPayload }>()
//   mqttClient.on('message', (topic, payload) => bus.emit('position.updated', ...))
//
//   // dans la procédure de subscription tRPC :
//   subscription(async function* () {
//     for await (const event of bus.iterate('position.updated')) yield event
//   })

import { EventEmitter, on } from 'node:events'

export function createEventBus<Events extends Record<string, unknown>>(): {
	emitter: EventEmitter
	emit: <K extends keyof Events & string>(event: K, payload: Events[K]) => void
	iterate: <K extends keyof Events & string>(event: K) => AsyncIterableIterator<Events[K]>
} {
	const emitter = new EventEmitter()
	// This emitter is shared by every concurrent SSE connection
	// (`realtimeEventBus`): each one calls `iterate()` below,
	// which adds a listener via `node:events`' own `on()` helper (plus an
	// internal `'error'` listener it attaches per call, documented Node
	// behavior). The listener count scaling past 10 is expected under normal
	// load (>10 simultaneous clients on one Operation), not a leak signal for
	// this architecture — the default cap exists to catch accidental
	// re-subscription bugs, which is a different failure mode than "many
	// legitimate concurrent clients." Unlimited rather than a higher fixed
	// number: there's no natural ceiling to pick that wouldn't eventually be
	// wrong again at a larger deployment size.
	emitter.setMaxListeners(0)

	return {
		emitter,
		emit: (event, payload) => {
			emitter.emit(event, payload)
		},
		iterate: async function* iterate(event) {
			for await (const [payload] of on(emitter, event)) {
				yield payload
			}
		},
	}
}
