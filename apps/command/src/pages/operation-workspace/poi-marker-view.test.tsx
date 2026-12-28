import { render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'

import type { PoiMarkerViewProps } from './poi-marker-view'
import { PoiMarkerView } from './poi-marker-view'

// Same boundary mock as asset-marker-view.test.tsx — <Marker> needs a real MapLibre
// GL JS instance from context that JSDOM can't provide a canvas for.
vi.mock('react-map-gl/maplibre', () => ({
	Marker: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}))

// Added two required props (selectedAssetIds, assignSelectionToPoi) —
// their own Alt+right-click dispatch behavior is covered in poi-marker-view-dispatch.test.tsx,
// split out once that coverage pushed this file past its file-size baseline.
const BASE_PROPS: PoiMarkerViewProps = {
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

describe('PoiMarkerView', () => {
	it('renders the label carrying the POI name', () => {
		render(<PoiMarkerView {...BASE_PROPS} />)
		expect(screen.getByTestId('poi-marker-label').textContent).toBe('Poste de secours')
	})

	// Rendu de la pastille (couleur du Type, repli, badge de danger) : poi-marker-badge.test.tsx.
	it('renders the Type badge and flags a dangerous POI', () => {
		render(<PoiMarkerView {...BASE_PROPS} poi={{ ...BASE_PROPS.poi, dangerous: true }} />)
		expect(screen.getByTestId('poi-marker-badge')).toBeTruthy()
		expect(screen.getByTestId('poi-marker-danger')).toBeTruthy()
	})

	it('hides the label when showLabel is off and the marker is not hovered', () => {
		render(<PoiMarkerView {...BASE_PROPS} showLabel={false} />)
		expect(screen.queryByTestId('poi-marker-label')).toBeNull()
	})
})
