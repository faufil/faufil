// The « Ajouter un calque » window tests, kept short on a loaded CI
// runner: a smaller catalog and lighter queries. Used by add-layer-dialog.test-kit.
import { QueryClient } from '@tanstack/react-query'
import { screen, waitFor, within } from '@testing-library/react'
import type { UserEvent } from '@testing-library/user-event'

import { catalogSnapshotQuery } from '@/lib/layer-catalog/catalog-query'
import { type Snapshot, normalizeSearchText } from '@/lib/layer-catalog/snapshot'
import rawSnapshot from '@/lib/layer-catalog/snapshot.json'

import type { AddMapLayerWindowProps } from './add-layer-dialog'

export const FULL_CATALOG = rawSnapshot as Snapshot

// A catalog of fewer than 60 entries, for the tests that look for one source.
// It holds every entry the searches below match, so they return the same cards
// in the same order as on the full catalog, plus some others for the search to
// leave out. Drawing 60 cards at mount was most of their time.
export const SEARCHED = ['cadastre', 'GPWv4', 'BD TOPO communes', 'defibrillator'] as const
const OTHERS = 10

function matchesAny(searchText: string): boolean {
	return SEARCHED.some((query) =>
		normalizeSearchText(query)
			.split(/\s+/)
			.every((word) => searchText.includes(word)),
	)
}

export const SHORT_CATALOG: Snapshot = {
	...FULL_CATALOG,
	entries: [
		...FULL_CATALOG.entries.filter((entry) => !matchesAny(entry.searchText)).slice(0, OTHERS),
		...FULL_CATALOG.entries.filter((entry) => matchesAny(entry.searchText)),
	],
}

// `catalog: 'short'` for a test that searches one of SEARCHED.
export type SetupOptions = Partial<AddMapLayerWindowProps> & { catalog?: 'full' | 'short' }

// The full catalog loads as in the app, after the first paint.
export function catalogClient(catalog: SetupOptions['catalog']): QueryClient {
	const client = new QueryClient()
	if (catalog === 'short') client.setQueryData(catalogSnapshotQuery.queryKey, SHORT_CATALOG)
	return client
}

// The window draws 60 cards: typing letter by letter runs the search and
// redraws them all at each key, and a role query over the whole window computes
// the name of every button. A loaded CI runner then passes the 5 s limit. One
// paste is one search; the button is looked up in its own card.
export async function searchFor(user: UserEvent, text: string) {
	await user.click(await screen.findByLabelText('Rechercher un calque'))
	await user.paste(text)
}

export async function findAddButton(name: string): Promise<HTMLElement> {
	const label = `Ajouter ${name}`
	return waitFor(() => {
		for (const card of screen.getAllByTestId('catalog-card')) {
			if (!card.textContent?.includes(name)) continue
			const button = within(card).queryByRole('button', { name: label })
			if (button) return button
		}
		throw new Error(`no card with « ${label} »`)
	})
}
