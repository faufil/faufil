import { createI18nInstance } from '@faufil/i18n'
import { fireEvent, render, screen, within } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'

// The Terrain page's « Trackers en service », one group per Operation.
type Tier = 'silent' | 'warning' | 'fresh'
let trackers: unknown[] = []
let absentees: unknown[] = []
let search: Record<string, string> = {}

function tracker(operationId: string, operationName: string, index: number, tier: Tier) {
	return {
		operationId,
		operationName,
		organizationId: `org-${operationId}`,
		organizationName: `Club ${operationName}`,
		organizationTag: 'CL',
		organizationLogoUrl: null,
		assetId: `asset-${operationId}-${index}`,
		assetName: `Moyen ${index}`,
		userId: `user-${operationId}-${index}`,
		trackerName: `Personne ${operationName} ${index}`,
		trackerImage: null,
		trackerEmail: `p${index}@${operationId}.org`,
		lastReceivedAt: null,
		lastCapturedAt: null,
		lastLat: null,
		lastLon: null,
		lagSeconds: null,
		tier,
	}
}

vi.mock('@tanstack/react-query', () => ({
	keepPreviousData: undefined,
	useQuery: (options: { key: string }) => ({
		data: options.key === 'absentees' ? absentees : trackers,
		isLoading: false,
	}),
}))

vi.mock('@/lib/trpc', () => ({
	useTRPC: () => ({
		instanceAdmin: {
			listTrackerFreshness: { queryOptions: () => ({ key: 'trackers' }) },
			searchFieldAbsentees: { queryOptions: () => ({ key: 'absentees' }) },
		},
	}),
}))

vi.mock('@tanstack/react-router', () => ({
	getRouteApi: () => ({ useSearch: () => search }),
	useNavigate: () => vi.fn(),
	Link: ({ children, className }: { children: ReactNode; className?: string }) => (
		<a href="/" className={className}>
			{children}
		</a>
	),
}))

vi.mock('./field-usage-card', () => ({ FieldUsageCard: () => null }))

const { I18nextProvider } = await import('react-i18next')
const { TooltipProvider } = await import('@/components/ui/tooltip')
const { FieldSupervisionPage } = await import('./field-supervision-page')

const i18n = createI18nInstance('fr')

function page() {
	return (
		<I18nextProvider i18n={i18n}>
			<TooltipProvider>
				<FieldSupervisionPage />
			</TooltipProvider>
		</I18nextProvider>
	)
}

afterEach(() => {
	trackers = []
	absentees = []
	search = {}
})

const group = (name: string) => {
	const section = screen.getByRole('heading', { level: 3, name }).closest('section')
	if (!section) throw new Error(`no group ${name}`)
	return section
}

describe('FieldSupervisionPage', () => {
	it('groups the Trackers by Operation, those with the most without a position first', () => {
		trackers = [
			tracker('trail', 'Trail', 1, 'fresh'),
			tracker('veille', 'Veille', 1, 'silent'),
			tracker('veille', 'Veille', 2, 'silent'),
			tracker('trail', 'Trail', 2, 'silent'),
		]
		render(page())
		const headings = screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)
		expect(headings).toEqual(['Veille', 'Trail'])
		expect(group('Veille').textContent).toContain('2 sans position, 2 Trackers')
		expect(group('Trail').textContent).toContain('1 sans position, 2 Trackers')
		// Each group has its own table with its headers, without the Opération column.
		const headers = within(group('Trail'))
			.getAllByRole('columnheader')
			.map((h) => h.textContent)
		expect(headers.slice(0, 5)).toEqual(['Tracker', 'Moyen', 'État', 'Dernière position', 'Délai'])
	})

	it('shows five rows of a group, then the others, and a refresh keeps it open', () => {
		trackers = Array.from({ length: 16 }, (_, i) => tracker('trail', 'Trail', i, 'fresh'))
		const { rerender } = render(page())
		expect(within(group('Trail')).getAllByRole('row')).toHaveLength(6)
		const more = screen.getByRole('button', { name: 'Voir les 11 autres' })
		fireEvent.click(more)
		expect(within(group('Trail')).getAllByRole('row')).toHaveLength(17)

		const focused = within(group('Trail')).getAllByRole('link')[3]
		focused?.focus()
		// The 15 s refresh brings a new array of the same Trackers.
		trackers = trackers.map((row) => ({ ...(row as object) }))
		rerender(page())
		expect(within(group('Trail')).getAllByRole('row')).toHaveLength(17)
		expect(document.activeElement).toBe(focused)
	})

	it('shows every row when filtered on one Operation', () => {
		trackers = Array.from({ length: 8 }, (_, i) => tracker('trail', 'Trail', i, 'fresh'))
		search = { operationId: 'trail' }
		render(page())
		expect(within(group('Trail')).getAllByRole('row')).toHaveLength(9)
		expect(screen.queryByRole('button', { name: /^Voir les/ })).toBeNull()
	})

	it('filters by name or e-mail, and lists the accounts found without a Tracker', () => {
		trackers = [tracker('trail', 'Trail', 1, 'fresh'), tracker('trail', 'Trail', 2, 'silent')]
		absentees = [
			{
				userId: 'u',
				name: 'Léa Martin',
				image: null,
				reason: 'observerWithoutAsset',
				operation: { id: 'trail', name: 'Trail' },
			},
		]
		render(page())
		fireEvent.change(screen.getByRole('searchbox', { name: 'Nom ou e-mail' }), {
			target: { value: 'p2@trail' },
		})
		expect(within(group('Trail')).getAllByRole('row')).toHaveLength(2)
		expect(screen.getByRole('button', { name: /^Tous 1$/ })).toBeTruthy()
		const found = screen.getByRole('region', { name: 'Comptes sans Tracker en service' })
		expect(found.textContent).toContain('Léa Martin')
		expect(found.textContent).toContain('Observateur : pas de Moyen')
		expect(found.textContent).toContain('Trail')
	})

	it('says nothing matches when no Operation is open', () => {
		render(page())
		expect(screen.getByText('Aucun Tracker ne correspond.')).toBeTruthy()
		expect(screen.queryAllByRole('heading', { level: 3 })).toHaveLength(0)
	})

	it('draws a hundred groups of five rows at most out of 2 000 Trackers', () => {
		trackers = Array.from({ length: 2000 }, (_, i) =>
			tracker(`op-${i % 200}`, `Opération ${String(i % 200).padStart(3, '0')}`, i, 'fresh'),
		)
		render(page())
		expect(screen.getAllByRole('heading', { level: 3 })).toHaveLength(100)
		expect(screen.getAllByRole('row').length).toBeLessThanOrEqual(100 * 6)
		expect(screen.getByRole('button', { name: 'Afficher plus' })).toBeTruthy()
	})
})
