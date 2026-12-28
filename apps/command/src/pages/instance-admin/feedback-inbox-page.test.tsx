import { createI18nInstance } from '@faufil/i18n'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

// (mockup admin-09) — Retours: the list on the left, the chosen report on the right.
function report(id: string, body: string, status: 'new' | 'archived' = 'new') {
	return {
		id,
		kind: 'bug' as const,
		body,
		status,
		githubIssueNumber: null,
		app: 'field' as const,
		platform: 'android' as const,
		appVersion: '1.60',
		osVersion: '14',
		deviceModel: 'Pixel 7',
		trackerKind: null,
		deviceId: null,
		userAgent: null,
		route: 'Carte',
		locale: 'fr',
		submitterLabel: 'Lou Robert',
		operationLabel: 'Trail des Deux Rives',
		organizationLabel: null,
		diagnosticLog: null,
		createdAt: new Date(),
	}
}

let reports = [report('r1', 'La carte reste vide.'), report('r2', 'Le statut revient.')]
const setStatus = vi.fn()

vi.mock('@tanstack/react-query', () => ({
	useQuery: (options: { key: string; input: { id?: string; status?: string } }) => {
		if (options.key === 'get') {
			return { data: reports.find((r) => r.id === options.input.id) }
		}
		return { data: reports.filter((r) => r.status === options.input.status), isLoading: false }
	},
	useMutation: (options: { key: string }) => ({
		mutate: options.key === 'setStatus' ? setStatus : vi.fn(),
		isPending: false,
	}),
	useQueryClient: () => ({ invalidateQueries: vi.fn() }),
}))

vi.mock('@tanstack/react-router', () => ({
	getRouteApi: () => ({ useSearch: () => ({}) }),
}))

vi.mock('@/lib/trpc', () => ({
	useTRPC: () => ({
		feedback: {
			list: { queryOptions: (input: object) => ({ key: 'list', input }), queryKey: () => ['list'] },
			get: { queryOptions: (input: object) => ({ key: 'get', input }), queryKey: () => ['get'] },
			setStatus: { mutationOptions: (o: object) => ({ ...o, key: 'setStatus' }) },
			setGithubIssueNumber: { mutationOptions: (o: object) => ({ ...o, key: 'setIssue' }) },
		},
	}),
}))

const { I18nextProvider } = await import('react-i18next')
const { FeedbackInboxPage } = await import('./feedback-inbox-page')

const i18n = createI18nInstance('fr')

beforeAll(async () => {
	if (!i18n.isInitialized) {
		await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
	}
})

afterEach(() => {
	setStatus.mockReset()
	reports = [report('r1', 'La carte reste vide.'), report('r2', 'Le statut revient.')]
})

const page = () => (
	<I18nextProvider i18n={i18n}>
		<FeedbackInboxPage />
	</I18nextProvider>
)

describe('FeedbackInboxPage', () => {
	it('opens the first report to sort, with its context, and counts the reports to sort', () => {
		render(page())
		expect(screen.getByRole('button', { name: /À trier\s*2/ })).toBeTruthy()
		const detail = screen.getByTestId('feedback-detail')
		expect(within(detail).getByText('La carte reste vide.')).toBeTruthy()
		expect(within(detail).getByText('Pixel 7, Android 14')).toBeTruthy()
		expect(within(detail).getByText('Faufil Terrain 1.60')).toBeTruthy()
	})

	it('opens the report chosen in the list, and archives it', () => {
		render(page())
		fireEvent.click(screen.getByRole('button', { name: /Le statut revient/ }))
		const detail = screen.getByTestId('feedback-detail')
		expect(within(detail).getByText('Le statut revient.')).toBeTruthy()
		fireEvent.click(within(detail).getByRole('button', { name: 'Archiver' }))
		expect(setStatus).toHaveBeenCalledWith({ id: 'r2', status: 'archived' })
	})

	it('opens the next report once the chosen one is archived', () => {
		const { rerender } = render(page())
		fireEvent.click(screen.getByRole('button', { name: /Le statut revient/ }))
		reports = [report('r1', 'La carte reste vide.'), report('r2', 'Le statut revient.', 'archived')]
		rerender(page())
		expect(
			within(screen.getByTestId('feedback-detail')).getByText('La carte reste vide.'),
		).toBeTruthy()
	})
})
