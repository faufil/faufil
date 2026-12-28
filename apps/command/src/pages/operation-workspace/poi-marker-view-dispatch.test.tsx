import { fireEvent, render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'

import type { PoiMarkerViewProps } from './poi-marker-view'
import { PoiMarkerView } from './poi-marker-view'

// Alt+right-click hook point, split out of poi-marker-view.test.tsx
// once this coverage pushed that file past its file-size baseline.

// Same boundary mock as poi-marker-view.test.tsx's own.
vi.mock('react-map-gl/maplibre', () => ({
	Marker: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}))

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
		color: '#0ea5e9',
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

describe('PoiMarkerView Alt+right-click dispatch', () => {
	it('dispatches the selection straight to this POI on Alt+right-click, without opening the menu', () => {
		const assignSelectionToPoi = vi.fn()
		const onOpenPoiMenu = vi.fn()
		render(
			<PoiMarkerView
				{...BASE_PROPS}
				selectedAssetIds={new Set(['a1', 'a2'])}
				assignSelectionToPoi={assignSelectionToPoi}
				onOpenPoiMenu={onOpenPoiMenu}
			/>,
		)
		fireEvent.contextMenu(screen.getByTestId('poi-marker'), { altKey: true })
		expect(assignSelectionToPoi).toHaveBeenCalledWith('p1', ['a1', 'a2'])
		expect(onOpenPoiMenu).not.toHaveBeenCalled()
	})

	it('opens the ordinary menu on Alt+right-click when the selection is empty', () => {
		const assignSelectionToPoi = vi.fn()
		const onOpenPoiMenu = vi.fn()
		render(
			<PoiMarkerView
				{...BASE_PROPS}
				selectedAssetIds={new Set()}
				assignSelectionToPoi={assignSelectionToPoi}
				onOpenPoiMenu={onOpenPoiMenu}
			/>,
		)
		fireEvent.contextMenu(screen.getByTestId('poi-marker'), { altKey: true })
		expect(assignSelectionToPoi).not.toHaveBeenCalled()
		expect(onOpenPoiMenu).toHaveBeenCalled()
	})

	it('opens the ordinary menu on a plain right-click even with a live selection', () => {
		const assignSelectionToPoi = vi.fn()
		const onOpenPoiMenu = vi.fn()
		render(
			<PoiMarkerView
				{...BASE_PROPS}
				selectedAssetIds={new Set(['a1'])}
				assignSelectionToPoi={assignSelectionToPoi}
				onOpenPoiMenu={onOpenPoiMenu}
			/>,
		)
		fireEvent.contextMenu(screen.getByTestId('poi-marker'))
		expect(assignSelectionToPoi).not.toHaveBeenCalled()
		expect(onOpenPoiMenu).toHaveBeenCalled()
	})
})
