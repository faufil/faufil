import { createI18nInstance } from '@faufil/i18n'
import { fireEvent, render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { I18nextProvider } from 'react-i18next'
import { beforeAll, describe, expect, it, vi } from 'vitest'

import {
	MarkerClusterPointView,
	type MarkerClusterPointViewProps,
} from './marker-cluster-point-view'

// Same boundary mock as asset-marker-view.test.tsx/poi-marker-view.test.tsx, extended to
// forward `onClick` (unlike those two, this component's click behaviour — zooming to the
// group's extent — is exactly what's under test here).
vi.mock('react-map-gl/maplibre', () => ({
	Marker: ({
		children,
		onClick,
	}: {
		children: ReactNode
		onClick?: (event: { originalEvent: MouseEvent }) => void
	}) => (
		// biome-ignore lint/a11y/useKeyWithClickEvents: test-only stand-in for react-map-gl's own Marker
		<div onClick={onClick && ((event) => onClick({ originalEvent: event.nativeEvent }))}>
			{children}
		</div>
	),
}))

const i18n = createI18nInstance('fr')

beforeAll(async () => {
	if (!i18n.isInitialized) {
		await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
	}
})

const BASE_PROPS: MarkerClusterPointViewProps = {
	anchor: { lat: 48.85, lon: 2.35 },
	count: 12,
	onZoom: vi.fn(),
}

function withI18n(children: ReactNode) {
	return <I18nextProvider i18n={i18n}>{children}</I18nextProvider>
}

describe('MarkerClusterPointView', () => {
	it("shows the group's count", () => {
		render(withI18n(<MarkerClusterPointView {...BASE_PROPS} />))
		expect(screen.getByTestId('marker-cluster-point').textContent).toBe('12')
	})

	// A click zooms to the group's extent; the caller (map-entity-
	// layers.tsx) is what computes the actual bounds, this component only has to report
	// the gesture.
	it('reports a click without any dedicated zoom logic of its own', () => {
		const onZoom = vi.fn()
		render(withI18n(<MarkerClusterPointView {...BASE_PROPS} onZoom={onZoom} />))
		fireEvent.click(screen.getByTestId('marker-cluster-point'))
		expect(onZoom).toHaveBeenCalledTimes(1)
	})
})
