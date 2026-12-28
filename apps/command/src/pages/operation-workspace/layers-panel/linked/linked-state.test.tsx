import { createI18nInstance } from '@faufil/i18n'
import { render, screen } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { beforeAll, describe, expect, it } from 'vitest'

import { LinkedState } from './linked-state'
import type { WireLayerLink } from './use-layer-links'

const i18n = createI18nInstance('fr')

beforeAll(async () => {
	if (!i18n.isInitialized) {
		await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
	}
})

function link(overrides: Partial<WireLayerLink> = {}): WireLayerLink {
	return {
		layerId: '11111111-1111-4111-8111-111111111111',
		operationId: '22222222-2222-4222-8222-222222222222',
		sourceKind: 'url',
		sourceFormat: 'wfs',
		sourceUrl: 'https://data.geopf.fr/wfs/ows',
		sourceOptions: {},
		originalName: '',
		sizeBytes: 21 * 1024 * 1024,
		featureCount: 34812,
		perimeterOnly: false,
		numberSteps: null,
		status: 'ready',
		errorMessage: null,
		refreshedAt: '2026-12-18T16:05:00.000Z',
		createdAt: '2026-12-18T16:05:00.000Z',
		...overrides,
	} as WireLayerLink
}

function renderState(overrides: Partial<WireLayerLink> = {}) {
	return render(
		<I18nextProvider i18n={i18n}>
			<LinkedState link={link(overrides)} />
		</I18nextProvider>,
	)
}

describe('LinkedState', () => {
	it('shows how many objects a converted file holds', () => {
		renderState()
		expect(screen.getByText(/^34\s812$/)).toBeTruthy()
	})

	it('shows the size of a copied PMTiles instead of 0 objects', () => {
		const { container } = renderState({
			sourceFormat: 'pmtiles',
			featureCount: 0,
			sizeBytes: 181 * 1024 * 1024,
		})
		expect(screen.getByText('181 Mo')).toBeTruthy()
		expect(container.textContent).not.toMatch(/(^|\D)0(\D|$)/)
	})
})
