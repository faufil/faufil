import { useState } from 'react'

import type { RoutingCard } from './routing-view'

// « Réordonner » on one Tournée: the order being edited, moved one step at a time
// (« Monter », « Descendre »), shared by the desktop card and the phone's.
export function useTourDraft(card: RoutingCard) {
	// The order being edited, as stop ids; null outside « Réordonner ».
	const [draft, setDraft] = useState<string[] | null>(null)
	const head = card.points.filter((point) => point.stopId === null)
	const stops = card.points.filter((point) => point.stopId !== null)

	// A stop added or removed meanwhile makes the draft stale: the server wants exactly
	// the current set, so the card falls back to the live order.
	const editing =
		draft !== null &&
		draft.length === stops.length &&
		stops.every((point) => draft.includes(point.stopId ?? ''))
	const rows = editing
		? [...head, ...draft.flatMap((id) => stops.find((point) => point.stopId === id) ?? [])]
		: card.points

	function move(stopId: string, delta: -1 | 1) {
		if (!draft) return
		const from = draft.indexOf(stopId)
		const to = from + delta
		if (to < 0 || to >= draft.length) return
		const next = [...draft]
		next.splice(to, 0, ...next.splice(from, 1))
		setDraft(next)
	}

	return {
		stops,
		rows,
		editing,
		draft: editing ? draft : null,
		start: () => setDraft(stops.map((point) => point.stopId ?? '')),
		cancel: () => setDraft(null),
		move,
	}
}
