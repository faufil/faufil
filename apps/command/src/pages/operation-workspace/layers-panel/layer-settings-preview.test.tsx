import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'

import { sampleTree } from '@/lib/layer-tree/fixtures'

import { mutateFor, renderPanel, resetMutations, treeData } from './layers-panel.test-kit'

// The settings of a Calque preview their style on this
// workstation's map before « Enregistrer », and withdraw it on the way out.

beforeEach(() => {
	treeData.layers = sampleTree().layers
	resetMutations()
})

async function openSettings(name: string) {
	await userEvent.click(screen.getByRole('button', { name: `Actions pour « ${name} »` }))
	await userEvent.click(await screen.findByRole('menuitem', { name: 'Réglages et style' }))
	await screen.findByTestId('layer-settings')
}

function lastPreview(setStylePreview: ReturnType<typeof renderPanel>['setStylePreview']) {
	return setStylePreview.mock.calls.at(-1)?.[0]
}

describe('LayerSettings, live preview', () => {
	it('opening the settings previews the saved style, which dims the rest of the map', async () => {
		const workspace = renderPanel(true)
		await openSettings('Secteurs')
		expect(lastPreview(workspace.setStylePreview)).toEqual({
			id: 'A1',
			color: null,
			strokeWidth: null,
			fillOpacity: null,
			styleRules: null,
		})
	})

	it('a color picked shows on the map before « Enregistrer », and nothing is sent', async () => {
		const workspace = renderPanel(true)
		await openSettings('Secteurs')
		await userEvent.click(screen.getByRole('button', { name: 'Couleur violet' }))
		expect(lastPreview(workspace.setStylePreview)).toMatchObject({ id: 'A1', color: '#6d4bb0' })
		// Another workstation only learns of a style through `layer.update`.
		expect(mutateFor('layer.update')).not.toHaveBeenCalled()
	})

	it('« Annuler » withdraws the preview: the saved style comes back, nothing stays dimmed', async () => {
		const workspace = renderPanel(true)
		await openSettings('Secteurs')
		await userEvent.click(screen.getByRole('button', { name: 'Couleur violet' }))
		await userEvent.click(screen.getByRole('button', { name: 'Annuler' }))
		expect(screen.queryByTestId('layer-settings')).toBeNull()
		expect(lastPreview(workspace.setStylePreview)).toBeNull()
		expect(mutateFor('layer.update')).not.toHaveBeenCalled()
		// The dimming is a veil over the map: no raster Source's local opacity was touched.
		expect(workspace.setSourceOpacity).not.toHaveBeenCalled()
	})

	it('« Enregistrer » sends the previewed style', async () => {
		renderPanel(true)
		await openSettings('Secteurs')
		await userEvent.click(screen.getByRole('button', { name: 'Couleur violet' }))
		await userEvent.click(screen.getByRole('button', { name: 'Enregistrer' }))
		expect(mutateFor('layer.update')).toHaveBeenCalledWith(
			expect.objectContaining({ id: 'A1', color: '#6d4bb0' }),
			expect.anything(),
		)
	})
})
