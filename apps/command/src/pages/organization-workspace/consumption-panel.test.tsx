import { createI18nInstance } from '@faufil/i18n'
import { render, screen, within } from '@testing-library/react'
import { beforeAll, describe, expect, it, vi } from 'vitest'

// The Consommation page (design-refs/1729, 02-consommation, 03-essai, 04-limite).
let consumption: unknown
vi.mock('@tanstack/react-query', () => ({ useQuery: () => ({ data: consumption }) }))
vi.mock('@tanstack/react-router', () => ({
	Link: ({ children }: { children: React.ReactNode }) => <a href="/operations/x">{children}</a>,
}))
vi.mock('@/lib/trpc', () => ({
	useTRPC: () => ({ organization: { consumption: { queryOptions: () => ({}) } } }),
}))

const { I18nextProvider } = await import('react-i18next')
const { ConsumptionPanel } = await import('./consumption-panel')

const i18n = createI18nInstance('fr')
const MB = 1024 * 1024

beforeAll(async () => {
	if (!i18n.isInitialized) {
		await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
	}
})

const zeroCounts = { assets: 0, pois: 0, zones: 0, messages: 0, photos: 0, pdfs: 0, layers: 0 }

function row(name: string, bytes: { photos: number; pdf: number; layers: number }, extra = {}) {
	const photosBytes = bytes.photos * MB
	const pdfBytes = bytes.pdf * MB
	const layersBytes = bytes.layers * MB
	return {
		operationId: name,
		name,
		status: 'ACTIVE',
		type: 'REAL',
		participants: 3,
		...zeroCounts,
		photosBytes,
		pdfBytes,
		layersBytes,
		totalBytes: photosBytes + pdfBytes + layersBytes,
		...extra,
	}
}

function withRows(rows: ReturnType<typeof row>[], limitBytes: number | null) {
	const sum = (key: keyof ReturnType<typeof row>) =>
		rows.reduce((total, r) => total + (r[key] as number), 0)
	consumption = {
		operationCount: rows.length,
		peopleCount: 4,
		limitBytes,
		operations: rows,
		totals: Object.fromEntries(
			[...Object.keys(zeroCounts), 'photosBytes', 'pdfBytes', 'layersBytes', 'totalBytes'].map(
				(key) => [key, sum(key as keyof ReturnType<typeof row>)],
			),
		),
	}
}

function renderPanel() {
	return render(
		<I18nextProvider i18n={i18n}>
			<ConsumptionPanel organizationId="org" />
		</I18nextProvider>,
	)
}

describe('ConsumptionPanel', () => {
	it('shows the total, its three parts and a total row without participants', () => {
		withRows(
			[
				row('Veille crue', { photos: 128, pdf: 21.6, layers: 64.4 }, { assets: 14, messages: 340 }),
				row('Exercice', { photos: 0, pdf: 0, layers: 0 }, { assets: 4, type: 'TRAINING' }),
			],
			null,
		)
		renderPanel()

		expect(screen.getByText('Espace utilisé')).toBeTruthy()
		expect(screen.queryByRole('meter')).toBeNull()
		expect(screen.getAllByText('214 Mo').length).toBeGreaterThan(0)
		expect(screen.getByText('21,6 Mo')).toBeTruthy()
		expect(screen.getByText('opérations')).toBeTruthy()
		expect(screen.getByText('moyens')).toBeTruthy()

		const empty = screen.getByRole('row', { name: /Exercice/ })
		expect(within(empty).getByText('0 Mo')).toBeTruthy()
		expect(within(empty).getByText('Entraînement')).toBeTruthy()
		expect(
			within(screen.getByRole('row', { name: /Veille crue/ })).queryByText('Entraînement'),
		).toBeNull()

		const total = screen.getByRole('row', { name: /Total/ })
		const cells = within(total).getAllByRole('cell')
		expect(cells[0]?.textContent).toBe('')
		expect(cells[1]?.textContent).toBe('18')
		expect(cells.at(-1)?.textContent).toBe('214 Mo')
	})

	it('reads an empty Organisation', () => {
		withRows([], null)
		renderPanel()
		expect(screen.getByText('Aucune opération')).toBeTruthy()
		expect(screen.getAllByText('0 Mo').length).toBe(4)
	})

	it('during a trial, shows the room left and a gauge the screen reader reads', () => {
		withRows([row('Essai', { photos: 21.4, pdf: 0, layers: 0 })], 50 * MB)
		renderPanel()

		expect(screen.getByText('sur 50 Mo')).toBeTruthy()
		expect(screen.getByText('Espace de l’essai', { selector: 'p' })).toBeTruthy()
		expect(screen.getByText('Il reste 28,6 Mo, environ 57 photos')).toBeTruthy()
		const meter = screen.getByRole('meter', { name: 'Espace de l’essai' })
		expect(meter.getAttribute('aria-valuetext')).toBe('21,4 Mo sur 50 Mo')
		// A single Operation: no total row.
		expect(screen.queryByRole('row', { name: /Total/ })).toBeNull()
	})

	it('warns from 80 % and says full at the limit, each with an icon and a text', () => {
		withRows([row('Essai', { photos: 26, pdf: 5.1, layers: 12 })], 50 * MB)
		const { unmount } = renderPanel()
		const warning = screen.getByText('Il reste 6,9 Mo, environ 14 photos')
		expect(warning.querySelector('svg')).toBeTruthy()
		unmount()

		withRows([row('Essai', { photos: 50, pdf: 0, layers: 0 })], 50 * MB)
		renderPanel()
		const full = screen.getByText('Plein. Retirez des fichiers ou des calques.')
		expect(full.querySelector('svg')).toBeTruthy()
	})
})
