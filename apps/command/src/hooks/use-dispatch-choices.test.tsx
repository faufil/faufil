import { createI18nInstance } from '@faufil/i18n'
import { renderHook } from '@testing-library/react'
import type { ReactNode } from 'react'
import { beforeAll, describe, expect, it, vi } from 'vitest'

// What the two pickers show beside each name. The ranking itself is in
// lib/dispatch-choice-ranking.test.ts; here, the labels built from the cached queries.
const now = new Date().toISOString()
const DATA: Record<string, unknown> = {
	positions: [
		{ assetId: 'alpha', lat: 48, lon: 2, lastCapturedAt: now },
		{ assetId: 'bravo', lat: 48.1, lon: 2, lastCapturedAt: now },
		{ assetId: 'charlie', lat: 48.01, lon: 2, lastCapturedAt: now },
		{ assetId: 'delta', lat: 48.001, lon: 2, lastCapturedAt: now },
	],
	statuses: [
		{ id: 's-available', code: 'available', label: null },
		{ id: 's-unavailable', code: 'unavailable', label: null },
	],
	poiTypes: [
		{ id: 'type-ps', name: 'Poste de secours' },
		{ id: 'type-rdv', name: 'Point de rendez-vous' },
	],
}

vi.mock('@tanstack/react-query', () => ({
	useQuery: (query: { __name: string }) => ({ data: DATA[query.__name] }),
}))
const procedure = (name: string) => ({ queryOptions: () => ({ __name: name }) })
vi.mock('@/lib/trpc', () => ({
	useTRPC: () => ({
		position: { listCurrent: procedure('positions') },
		assetStatus: { list: procedure('statuses') },
		poiType: { list: procedure('poiTypes') },
	}),
}))

const { I18nextProvider } = await import('react-i18next')
const { useDispatchOptions, usePickerDestinations } = await import('./use-dispatch-choices')

const i18n = createI18nInstance('fr')
beforeAll(async () => {
	if (!i18n.isInitialized) {
		await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
	}
})
const wrapper = ({ children }: { children: ReactNode }) => (
	<I18nextProvider i18n={i18n}>{children}</I18nextProvider>
)

describe('useDispatchOptions', () => {
	it('lists the other Moyens by distance, with status, and the set-aside ones last', () => {
		const assets = [
			{ id: 'alpha', name: 'Alpha 1', statusId: 's-available' },
			{ id: 'bravo', name: 'Bravo 2', statusId: 's-available' },
			{ id: 'charlie', name: 'Charlie 3', statusId: 's-available' },
			{ id: 'delta', name: 'Delta 4', statusId: 's-unavailable' },
			{ id: 'echo', name: 'Écho 5', statusId: 's-available' },
		]
		const { result } = renderHook(() => useDispatchOptions('op-1', 'alpha', assets), { wrapper })
		expect(result.current.map((option) => option.label)).toEqual([
			'Charlie 3 · Disponible · 1,1 km',
			'Bravo 2 · Disponible · 11,1 km',
			'Delta 4 · Indisponible · 111 m',
			'Écho 5 · Disponible · Pas de position récente',
		])
	})
})

describe('usePickerDestinations', () => {
	const pois = [
		{ id: 'poi-1', name: 'Poste de Secours', poiTypeId: 'type-ps', lat: 48.1, lon: 2 },
		{ id: 'poi-2', name: 'Café du Port', poiTypeId: 'type-rdv', lat: 48.01, lon: 2 },
		{ id: 'poi-3', name: 'Abri', poiTypeId: 'type-rdv', lat: null, lon: null },
	]
	const assets = [
		{ id: 'bravo', name: 'Bravo 2' },
		{ id: 'charlie', name: 'Charlie 3' },
	]
	const pick = (sentAssetIds: string[]) =>
		renderHook(() => usePickerDestinations('op-1', { pois, assets, sentAssetIds, search: '' }), {
			wrapper,
		}).result.current

	it('lists the POIs nearest to the Moyen first, with their Type and distance', () => {
		const shown = pick(['alpha'])
		expect(shown.pois.map((d) => [d.item.name, d.details])).toEqual([
			['Café du Port', 'Point de rendez-vous · 1,1 km'],
			['Poste de Secours', 'Poste de secours · 11,1 km'],
			['Abri', 'Point de rendez-vous'],
		])
		expect(shown.assets.map((d) => [d.item.name, d.details])).toEqual([
			['Charlie 3', '1,1 km'],
			['Bravo 2', '11,1 km'],
		])
	})

	it('gives no distance, and keeps the name order, when several Moyens are sent', () => {
		const shown = pick(['alpha', 'delta'])
		expect(shown.pois.map((d) => [d.item.name, d.details])).toEqual([
			['Abri', 'Point de rendez-vous'],
			['Café du Port', 'Point de rendez-vous'],
			['Poste de Secours', 'Poste de secours'],
		])
	})
})
