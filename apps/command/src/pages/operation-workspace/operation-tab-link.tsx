import { Link } from '@tanstack/react-router'
import type { ComponentProps } from 'react'

// Each tab is a URL segment, its `to` literal keeps the link typed.
export const TAB_TO = {
	equipes: '/operations/$operationId/equipes',
	poi: '/operations/$operationId/poi',
	routing: '/operations/$operationId/routing',
	calques: '/operations/$operationId/calques',
	messages: '/operations/$operationId/messages',
	files: '/operations/$operationId/files',
	journal: '/operations/$operationId/journal',
	timeTravel: '/operations/$operationId/timeTravel',
	parametres: '/operations/$operationId/parametres',
} as const

export type WorkspaceTab = keyof typeof TAB_TO

// What a tab change drops or adds to the search; everything else (the camera: lat/lon/zoom)
// is carried across.
type SearchPatch = { asset?: undefined; tab?: undefined; at?: number }

// Where a link to a tab of the Opération goes, as data a view can take as a prop.
export type OperationTabTarget = {
	operationId: string
	tab: WorkspaceTab
	searchPatch?: SearchPatch
}

// A real link (Cmd + clic, clic du milieu, « Copier l'adresse du lien ») to a tab of
// the Opération. Takes the anchor's props so it fits under `asChild`.
export function OperationTabLink({
	operationId,
	tab,
	searchPatch,
	...anchor
}: OperationTabTarget & Omit<ComponentProps<'a'>, 'href'>) {
	return (
		<Link
			{...anchor}
			to={TAB_TO[tab]}
			params={{ operationId }}
			search={(prev) => ({ ...prev, ...searchPatch })}
		/>
	)
}
