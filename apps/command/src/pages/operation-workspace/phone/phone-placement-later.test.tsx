import { createI18nInstance } from '@faufil/i18n'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import type { ImagePlacementDraft } from '../use-image-placement'

// On a phone, placing an image offers to save it where it stands and to finish on a
// wider screen: the file reaches the server, nothing is lost.

let phone = true
const uploadLayerImage = vi.fn(async () => ({ id: 'src-1' }))
vi.mock('./use-phone-map', () => ({ usePhoneMap: () => phone }))
vi.mock('@/lib/layer-image-api', () => ({
	uploadLayerImage,
	LayerImageApiError: class extends Error {},
}))
vi.mock('@tanstack/react-query', () => ({
	useMutation: () => ({ mutateAsync: vi.fn() }),
	useQueryClient: () => ({ invalidateQueries: vi.fn() }),
}))
vi.mock('@/lib/trpc', () => ({
	useTRPC: () => ({
		layer: {
			placeImage: { mutationOptions: () => ({}) },
			move: { mutationOptions: () => ({}) },
			tree: { queryKey: () => [] },
		},
	}),
}))

const { ImagePlacementPanel } = await import('../layers-panel/image-placement-panel')

const i18n = createI18nInstance('fr')
beforeAll(async () => {
	if (!i18n.isInitialized) {
		await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
	}
})
beforeEach(() => {
	phone = true
	uploadLayerImage.mockClear()
})

const file = new File(['png'], 'plan.png', { type: 'image/png' })
const placement = { center: [0, 0], width: 100, height: 80, rotation: 0 }

function renderPanel(draft: Partial<ImagePlacementDraft>) {
	const session = {
		draft: {
			sourceId: null,
			file,
			imageUrl: 'blob:plan',
			fileName: 'plan.png',
			pixelWidth: 1000,
			pixelHeight: 800,
			placement,
			saved: null,
			opacity: 70,
			name: 'Plan du site',
			parentLayerId: null,
			...draft,
		},
		close: vi.fn(),
		reset: vi.fn(),
		update: vi.fn(),
	}
	render(
		<I18nextProvider i18n={i18n}>
			<ImagePlacementPanel operationId="op-1" session={session as never} tree={{ layers: [] }} />
		</I18nextProvider>,
	)
	return session
}

const LATER = 'Enregistrer, finir sur un écran plus large'

describe('PhonePlacementLater', () => {
	it('saves a new image where it stands, so the file is kept', async () => {
		const session = renderPanel({})

		fireEvent.click(screen.getByRole('button', { name: LATER }))

		await waitFor(() => expect(session.close).toHaveBeenCalled())
		expect(uploadLayerImage).toHaveBeenCalledWith(
			expect.objectContaining({ operationId: 'op-1', name: 'Plan du site' }),
			file,
		)
	})

	it('is not offered for an image already on the server', () => {
		renderPanel({ file: null, sourceId: 'src-1' })
		expect(screen.queryByRole('button', { name: LATER })).toBeNull()
	})

	it('is not offered on a desktop', () => {
		phone = false
		renderPanel({})
		expect(screen.queryByRole('button', { name: LATER })).toBeNull()
	})
})
