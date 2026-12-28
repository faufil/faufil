import { fireEvent, screen, waitFor } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { renderWithRouter } from '@/test-router'

import { OperationTabLink } from './operation-tab-link'

const CAMERA = '?asset=a1&lat=45.1&lon=5.7&tab=trips&zoom=12'

// A tab of the Opération is a real link: its address carries the camera, a plain
// click stays in the app, Cmd + clic is left to the browser (a new browser tab).
describe('OperationTabLink', () => {
	it('points at the tab and keeps the search', async () => {
		await renderWithRouter(
			<OperationTabLink operationId="op-1" tab="poi">
				POI
			</OperationTabLink>,
			`/operations/op-1/equipes${CAMERA}`,
		)
		expect(screen.getByRole('link', { name: 'POI' }).getAttribute('href')).toBe(
			`/operations/op-1/poi${CAMERA}`,
		)
	})

	it('drops and adds what the patch says', async () => {
		await renderWithRouter(
			<OperationTabLink
				operationId="op-1"
				tab="timeTravel"
				searchPatch={{ asset: undefined, tab: undefined, at: 1000 }}
			>
				Rejouer
			</OperationTabLink>,
			`/operations/op-1/equipes${CAMERA}`,
		)
		expect(screen.getByRole('link', { name: 'Rejouer' }).getAttribute('href')).toBe(
			'/operations/op-1/timeTravel?lat=45.1&lon=5.7&zoom=12&at=1000',
		)
	})

	it('changes page in the app on a plain click', async () => {
		const { router } = await renderWithRouter(
			<OperationTabLink operationId="op-1" tab="routing">
				Routage
			</OperationTabLink>,
			'/operations/op-1/equipes?zoom=12',
		)
		fireEvent.click(screen.getByRole('link', { name: 'Routage' }))
		await waitFor(() => expect(router.state.location.pathname).toBe('/operations/op-1/routing'))
		expect(router.state.location.search).toEqual({ zoom: 12 })
	})

	it.each([{ metaKey: true }, { ctrlKey: true }, { shiftKey: true }])(
		'leaves the page alone on a click with %o, for the browser to open a new tab',
		async (modifier) => {
			const { router } = await renderWithRouter(
				<OperationTabLink operationId="op-1" tab="routing">
					Routage
				</OperationTabLink>,
				'/operations/op-1/equipes',
			)
			// The browser's own action stays (jsdom cannot open a tab: stop it once checked).
			let leftToBrowser = false
			const watch = (event: MouseEvent) => {
				leftToBrowser = !event.defaultPrevented
				event.preventDefault()
			}
			document.addEventListener('click', watch)
			try {
				fireEvent.click(screen.getByRole('link', { name: 'Routage' }), modifier)
			} finally {
				document.removeEventListener('click', watch)
			}
			await new Promise((resolve) => setTimeout(resolve, 20))
			expect(leftToBrowser).toBe(true)
			expect(router.state.location.pathname).toBe('/operations/op-1/equipes')
		},
	)
})
