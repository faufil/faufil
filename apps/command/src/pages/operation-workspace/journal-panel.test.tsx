import { createI18nInstance } from '@faufil/i18n'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import type { LogEntryRow } from './journal-entry-row'

// The Journal's list while `logEntry.list` is on its way. The query is stubbed: each
// test sets what `useQuery` returns (nothing yet, the previous answer kept as placeholder, an
// answer, an error) and checks that « aucun résultat » only follows an empty answer.
interface ListState {
	data: LogEntryRow[] | undefined
	isPending: boolean
	isPlaceholderData: boolean
	isError: boolean
}
let listState: ListState
let onLive: ((event: LogEntryRow) => void) | undefined

vi.mock('@tanstack/react-query', () => ({
	keepPreviousData: (previous: unknown) => previous,
	useQuery: () => ({ ...listState, refetch: vi.fn() }),
	useMutation: () => ({ mutate: vi.fn(), isPending: false }),
	useQueryClient: () => ({ invalidateQueries: vi.fn() }),
}))
vi.mock('@trpc/tanstack-react-query', () => ({
	useSubscription: (options: { onData: (event: LogEntryRow) => void }) => {
		onLive = options.onData
	},
}))
vi.mock('@/lib/trpc', () => ({
	useTRPC: () => ({
		logEntry: {
			list: { queryOptions: () => ({}), queryKey: () => ['logEntry', 'list'] },
			create: { mutationOptions: () => ({}) },
			subscribe: { subscriptionOptions: (_input: unknown, options: unknown) => options },
		},
	}),
}))
vi.mock('./journal-export-menu', () => ({ JournalExportMenu: () => null }))

const { I18nextProvider } = await import('react-i18next')
const { JournalPanel } = await import('./journal-panel')

const i18n = createI18nInstance('fr')
beforeAll(async () => {
	if (!i18n.isInitialized) {
		await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
	}
})

const EMPTY = "Aucune entrée pour l'instant."
const EMPTY_FILTERED = 'Aucune entrée ne correspond à ce filtre.'
const LOADING = 'Chargement…'

function entry(id: string, content: string, createdAt: string): LogEntryRow {
	return {
		id,
		operationId: 'op-1',
		kind: 'manual',
		level: null,
		visibility: 'ORGANIZATION',
		content,
		authorId: null,
		authorName: 'Robert',
		targetType: null,
		targetId: null,
		targetLabel: null,
		code: null,
		params: null,
		createdAt,
		occurredAt: null,
	} as unknown as LogEntryRow
}

const SMOKE = entry('e1', 'Fumée vue au col', '2026-12-23T14:00:00.000Z')
const CALM = entry('e2', 'RAS secteur nord', '2026-12-23T13:00:00.000Z')

function answered(data: LogEntryRow[]): ListState {
	return { data, isPending: false, isPlaceholderData: false, isError: false }
}

function renderPanel() {
	return render(
		<I18nextProvider i18n={i18n}>
			<JournalPanel operationId="op-1" canManage={false} />
		</I18nextProvider>,
	)
}

function rerenderWith(view: ReturnType<typeof renderPanel>, state: ListState) {
	listState = state
	view.rerender(
		<I18nextProvider i18n={i18n}>
			<JournalPanel operationId="op-1" canManage={false} />
		</I18nextProvider>,
	)
}

function search(text: string) {
	vi.useFakeTimers()
	fireEvent.change(screen.getByLabelText('Rechercher…'), { target: { value: text } })
	act(() => {
		vi.advanceTimersByTime(300)
	})
	vi.useRealTimers()
}

function noEmptyText() {
	expect(screen.queryByText(EMPTY)).toBeNull()
	expect(screen.queryByText(EMPTY_FILTERED)).toBeNull()
}

beforeEach(() => {
	onLive = undefined
	listState = { data: undefined, isPending: true, isPlaceholderData: false, isError: false }
})

describe('JournalPanel while loading', () => {
	it('shows the loading state, not « aucune entrée », before the first answer', () => {
		renderPanel()
		noEmptyText()
		expect(screen.getByText(LOADING)).toBeTruthy()
	})

	it('keeps the previous list, dimmed, while a search is on its way', () => {
		listState = answered([SMOKE, CALM])
		const view = renderPanel()
		search('fumée')
		rerenderWith(view, { ...answered([SMOKE, CALM]), isPlaceholderData: true })

		noEmptyText()
		expect(screen.getByText('Fumée vue au col')).toBeTruthy()
		expect(screen.getByText('RAS secteur nord').closest('[aria-busy="true"]')).toBeTruthy()

		rerenderWith(view, answered([SMOKE]))
		expect(screen.queryByText('RAS secteur nord')).toBeNull()
		expect(screen.getByText('Fumée vue au col').closest('[aria-busy="true"]')).toBeNull()
	})

	it('shows the loading state when the previous list was empty and a search is on its way', () => {
		listState = answered([])
		const view = renderPanel()
		search('fumée')
		rerenderWith(view, { ...answered([]), isPlaceholderData: true })
		noEmptyText()
		expect(screen.getByText(LOADING)).toBeTruthy()
	})

	it('shows the text and the reset button after an empty answer to a search', () => {
		listState = answered([SMOKE])
		const view = renderPanel()
		search('crue')
		rerenderWith(view, answered([]))
		expect(screen.getByText(EMPTY_FILTERED)).toBeTruthy()
		expect(screen.getByRole('button', { name: 'Réinitialiser' })).toBeTruthy()
	})

	it('shows the empty text after an empty answer without a filter', () => {
		listState = answered([])
		renderPanel()
		expect(screen.getByText(EMPTY)).toBeTruthy()
	})

	it('still shows a load error', () => {
		listState = { data: undefined, isPending: false, isPlaceholderData: false, isError: true }
		renderPanel()
		expect(screen.getByText('Impossible de charger le Journal. Réessayez.')).toBeTruthy()
		expect(screen.getByRole('button', { name: 'Réessayer' })).toBeTruthy()
	})

	it('keeps an entry received live while the request was on its way', () => {
		const view = renderPanel()
		const live = entry('e3', 'Équipe 2 arrivée au refuge', '2026-12-23T15:00:00.000Z')
		act(() => onLive?.(live))
		// The answer was computed before the live entry was written: it does not hold it.
		rerenderWith(view, answered([SMOKE, CALM]))

		expect(screen.getByText('Équipe 2 arrivée au refuge')).toBeTruthy()
		expect(screen.getByText('Fumée vue au col')).toBeTruthy()
		// A later answer that holds it does not double it.
		rerenderWith(view, answered([live, SMOKE, CALM]))
		expect(screen.getAllByText('Équipe 2 arrivée au refuge')).toHaveLength(1)
	})
})
