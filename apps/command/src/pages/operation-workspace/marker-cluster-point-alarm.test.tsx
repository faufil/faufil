import { createI18nInstance } from '@faufil/i18n'
import { render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { I18nextProvider } from 'react-i18next'
import { beforeAll, describe, expect, it, vi } from 'vitest'

import { MarkerClusterPointView } from './marker-cluster-point-view'

vi.mock('react-map-gl/maplibre', () => ({
	Marker: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}))

const i18n = createI18nInstance('fr')

beforeAll(async () => {
	if (!i18n.isInitialized) {
		await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
	}
})

const anchor = { lat: 48.85, lon: 2.35 }

function renderPoint(alarm?: boolean) {
	return render(
		<I18nextProvider i18n={i18n}>
			<MarkerClusterPointView anchor={anchor} count={12} onZoom={vi.fn()} alarm={alarm} />
		</I18nextProvider>,
	)
}

// A grouped point holding a Moyen in Alerte carries a small red signal; messages and
// position age never show on it.
describe('MarkerClusterPointView alarm signal', () => {
	it('shows no signal without alarm', () => {
		renderPoint()
		expect(screen.queryByTestId('marker-cluster-point-alarm')).toBeNull()
		expect(screen.getByTestId('marker-cluster-point').textContent).toBe('12')
	})

	it('shows a red signal and says so in the tooltip when a member is in alarm', () => {
		renderPoint(true)
		expect(screen.getByTestId('marker-cluster-point-alarm')).toBeTruthy()
		expect(screen.getByTestId('marker-cluster-point').getAttribute('title')).toBe(
			'12 éléments groupés, cliquer pour zoomer. Contient un moyen en alerte',
		)
	})
})
