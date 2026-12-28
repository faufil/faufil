import type { AssignmentState } from './assignment-state'

type LocatingInputs = { assignment: AssignmentState; isPaused: boolean; hasReading: boolean }

// Until the Assignment is known, say why, never "no Moyen". With
// no Assignment, GPS tracking never starts; same empty state as the "Moi" tab.
const UNKNOWN_ASSIGNMENT = {
	loading: { spinner: true, text: 'operations.loading' },
	paused: { spinner: false, text: 'field.loadState.paused' },
	error: { spinner: false, text: 'field.loadState.error' },
	none: { spinner: false, text: 'field.asset.waiting' },
} as const

// The one place the map decides which "nothing to show yet" message
// applies, read by both the bottom pill and the full-screen acquisition placeholder.
export function resolveLocatingStatus(
	t: (key: string) => string,
	{ assignment, isPaused, hasReading }: LocatingInputs,
): { spinner: boolean; text: string } | null {
	const unknown = assignment === 'assigned' ? null : UNKNOWN_ASSIGNMENT[assignment]
	if (unknown) return { spinner: unknown.spinner, text: t(unknown.text) }
	// A paused Moyen transmits nothing; a definite state, not a fix that never comes.
	if (isPaused) return { spinner: false, text: t('field.map.locatingPaused') }
	if (!hasReading) return { spinner: true, text: t('field.map.locating') }
	return null
}
