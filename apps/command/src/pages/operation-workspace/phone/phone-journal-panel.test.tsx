import { createI18nInstance } from '@faufil/i18n'
import { fireEvent, render, screen } from '@testing-library/react'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import type { LogEntryRow } from '../journal-entry-row'

// The phone Journal: the whole text of each entry, the composer for those who may
// write, and « Voir sur la carte » on an entry whose Moyen is on the map. Queries are stubbed,
// each answered by the key its `queryOptions` returns.
let entries: LogEntryRow[] = []
const answers: Record<string, unknown> = {}

vi.mock('@tanstack/react-query', () => ({
	keepPreviousData: (previous: unknown) => previous,
	useQuery: (options: { key: string }) => ({
		data: options.key === 'list' ? entries : answers[options.key],
		isPending: false,
		isPlaceholderData: false,
		isError: false,
		refetch: vi.fn(),
	}),
	useMutation: () => ({ mutate: vi.fn(), isPending: false }),
	useQueryClient: () => ({ invalidateQueries: vi.fn() }),
}))
vi.mock('@trpc/tanstack-react-query', () => ({ useSubscription: () => undefined }))
vi.mock('@/lib/trpc', () => ({
	useTRPC: () => ({
		logEntry: {
			list: { queryOptions: () => ({ key: 'list' }), queryKey: () => ['logEntry', 'list'] },
			create: { mutationOptions: () => ({}) },
			subscribe: { subscriptionOptions: () => ({}) },
		},
		position: { listCurrent: { queryOptions: () => ({ key: 'positions' }) } },
		poi: { list: { queryOptions: () => ({ key: 'pois' }) } },
		zone: { list: { queryOptions: () => ({ key: 'zones' }) } },
	}),
}))
vi.mock('./phone-journal-windows', () => ({
	PhoneJournalFilterWindow: () => null,
	PhoneJournalExportWindow: () => null,
}))

const { I18nextProvider } = await import('react-i18next')
const { PhoneJournalPanel } = await import('./phone-journal-panel')

const i18n = createI18nInstance('fr')
beforeAll(async () => {
	if (!i18n.isInitialized) {
		await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
	}
})

const LONG_TEXT =
	'Fumée signalée au bois de Laval. Vous êtes les plus proches, allez voir sans vous exposer.'

function entry(id: string, overrides: Partial<LogEntryRow> = {}): LogEntryRow {
	return {
		id,
		operationId: 'op-1',
		kind: 'manual',
		level: '3',
		visibility: 'ORGANIZATION',
		content: LONG_TEXT,
		authorId: null,
		authorName: 'Bastien Oller',
		authorImage: null,
		targetType: null,
		targetId: null,
		targetLabel: null,
		code: null,
		params: null,
		createdAt: '2026-12-27T13:34:00.000Z',
		occurredAt: null,
		...overrides,
	} as unknown as LogEntryRow
}

function renderPanel(canManage: boolean, onShowOnMap = vi.fn()) {
	render(
		<I18nextProvider i18n={i18n}>
			<PhoneJournalPanel operationId="op-1" canManage={canManage} onShowOnMap={onShowOnMap} />
		</I18nextProvider>,
	)
	return onShowOnMap
}

beforeEach(() => {
	entries = [entry('e1')]
	answers.positions = [{ assetId: 'a1' }]
	answers.pois = []
	answers.zones = []
})

describe('PhoneJournalPanel', () => {
	it('shows the whole text after the author in bold', () => {
		renderPanel(false)
		expect(screen.getByText('Bastien Oller').className).toContain('font-semibold')
		expect(screen.getByText(LONG_TEXT)).toBeTruthy()
	})

	it('shows the composer only to those who may write', () => {
		renderPanel(false)
		expect(screen.queryByPlaceholderText('Écrire une entrée…')).toBeNull()
		expect(screen.queryByLabelText('Exporter')).toBeNull()
	})

	it('shows the level, the scope and the field to an Admin or Éditeur', () => {
		renderPanel(true)
		expect(screen.getByPlaceholderText('Écrire une entrée…')).toBeTruthy()
		expect(screen.getByRole('button', { name: 'Protégé' })).toBeTruthy()
		expect(screen.getByRole('button', { name: 'Majeur' })).toBeTruthy()
		expect(screen.getByLabelText('Exporter')).toBeTruthy()
	})

	it('offers « Voir sur la carte » on an entry whose Moyen has a position', () => {
		entries = [entry('e1', { targetType: 'asset', targetId: 'a1', targetLabel: '4x4 Laval' })]
		const onShowOnMap = renderPanel(false)
		expect(screen.queryByText('Voir sur la carte')).toBeNull()
		fireEvent.click(screen.getByRole('button', { expanded: false }))
		fireEvent.click(screen.getByText('Voir sur la carte'))
		expect(onShowOnMap).toHaveBeenCalledWith({ kind: 'asset', id: 'a1' })
	})

	it('offers no map for an entry whose Moyen has no position', () => {
		entries = [entry('e1', { targetType: 'asset', targetId: 'a2', targetLabel: '4x4 Die' })]
		renderPanel(false)
		fireEvent.click(screen.getByRole('button', { expanded: false }))
		expect(screen.getByText('4x4 Die')).toBeTruthy()
		expect(screen.queryByText('Voir sur la carte')).toBeNull()
	})
})
