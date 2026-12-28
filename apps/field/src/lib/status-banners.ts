// The one status banner above the tab bar: the gravest state, « +n » and « Voir » for
// the rest. The SOS banner always shows on its own, above it.

// Gravest first. 'notifications-off', a trial Operation's notifications cut on Android.
const ORDER = [
	'liaison-lost',
	'location-denied',
	'notifications-off',
	'moyen-unavailable',
	'closed',
] as const
export type StatusBannerKind = (typeof ORDER)[number]

export interface StatusBannerInput {
	liaisonLost: boolean // only on the Map tab: elsewhere the Liaison strip stays on top
	locationDenied: boolean
	notificationsOff?: boolean
	moyenUnavailable: boolean
	operationClosed: boolean
	onMeTab: boolean // « Moi » has its own « Reprendre », in the Moyen's card
}

export function activeStatusBanners(input: StatusBannerInput): StatusBannerKind[] {
	const active: Record<StatusBannerKind, boolean> = {
		'liaison-lost': input.liaisonLost,
		'location-denied': input.locationDenied,
		'notifications-off': input.notificationsOff === true && !input.operationClosed,
		// A closed Operation has nothing left to resume.
		'moyen-unavailable': input.moyenUnavailable && !input.operationClosed && !input.onMeTab,
		closed: input.operationClosed,
	}
	return ORDER.filter((kind) => active[kind])
}
