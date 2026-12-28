import { act, render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import type { PoiMarkerViewProps } from './poi-marker-view'
import { PoiMarkerView } from './poi-marker-view'
import { setRoutingPoiMarks } from './routing/routing-poi-marks'

vi.mock('react-map-gl/maplibre', () => ({
	Marker: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}))

// The Routage tab swaps a Tournée POI's Type icon for a numbered disc and fades
// the free ones; outside the tab (no marks) the marker is untouched.
const PROPS: PoiMarkerViewProps = {
	poi: {
		id: 'p1',
		name: 'Poste de secours',
		lat: 48.85,
		lon: 2.35,
		dangerous: false,
	} as PoiMarkerViewProps['poi'],
	poiType: {
		id: 't1',
		name: 'Poste',
		icon: 'MapPin',
		color: '#2563eb',
	} as PoiMarkerViewProps['poiType'],
	canManage: true,
	pendingPosition: undefined,
	onDragEnd: vi.fn(),
	onOpenPoiMenu: vi.fn(),
	onCloseAssetMenus: vi.fn(),
	selectedAssetIds: new Set(),
	assignSelectionToPoi: vi.fn(),
	showLabel: true,
	labelPlacement: { dx: 0, dy: 12, side: 'bottom' },
}

afterEach(() => act(() => setRoutingPoiMarks(null)))

describe('PoiMarkerView in the Routage tab', () => {
	it('draws a Tournée POI as one numbered disc, without the Type icon', () => {
		render(<PoiMarkerView {...PROPS} />)
		act(() => setRoutingPoiMarks(new Map([['p1', { rank: 3, color: '#d97706', enRoute: false }]])))
		expect(screen.getByTestId('routing-rank').textContent).toBe('3')
		expect(screen.queryByTestId('poi-marker-badge')).toBeNull()
		expect(screen.getByTestId('poi-marker-label').textContent).toBe('Poste de secours')
		expect(screen.queryByTestId('routing-en-route')).toBeNull()
	})

	it('keeps the danger badge and shows En route on the head', () => {
		render(<PoiMarkerView {...PROPS} poi={{ ...PROPS.poi, dangerous: true }} />)
		act(() => setRoutingPoiMarks(new Map([['p1', { rank: 1, color: '#d97706', enRoute: true }]])))
		expect(screen.getByTestId('poi-marker-danger')).toBeTruthy()
		expect(screen.getByTestId('routing-en-route')).toBeTruthy()
	})

	it('fades a free POI and restores it when leaving the tab', () => {
		render(<PoiMarkerView {...PROPS} />)
		act(() => setRoutingPoiMarks(new Map()))
		expect(screen.getByTestId('poi-marker').className).toContain('opacity-40')
		expect(screen.getByTestId('poi-marker-badge')).toBeTruthy()
		act(() => setRoutingPoiMarks(null))
		expect(screen.getByTestId('poi-marker').className).not.toContain('opacity-40')
	})
})
