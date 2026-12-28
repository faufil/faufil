import { act } from 'react-test-renderer'

import { DIE, packAt, renderProbe } from './useOfflineZone.probe'

describe('useOfflineZone', () => {
	it('opens the zone sheet from « Voir la zone »', () => {
		const probe = renderProbe()
		expect(probe.current().zoneSheet?.visible).toBe(false)

		act(() => probe.current().card?.onShowZone())
		expect(probe.current().zoneSheet?.visible).toBe(true)
	})

	// The sheet unmounts without `onClose` when the zone goes: it must not come back on its
	// own (controls hidden, follow cut) when a Périmètre is set again.
	it('stays closed when the Périmètre is removed then set again', () => {
		const probe = renderProbe()
		act(() => probe.current().card?.onShowZone())

		probe.setPerimeter(null)
		expect(probe.current().zoneSheet).toBeNull()

		probe.setPerimeter(DIE)
		expect(probe.current().zoneSheet?.visible).toBe(false)
	})
	// Just after « Télécharger », the pack exists without a status yet.
	it('stays open from « Télécharger » until the pack is downloaded', () => {
		const probe = renderProbe()
		act(() => probe.current().card?.onShowZone())

		probe.setPack(packAt(null))
		expect(probe.current().zoneSheet?.visible).toBe(true)

		const status = { completedTileSize: 0, completedResourceSize: 1000 }
		probe.setPack(packAt({ state: 'active', percentage: 40, ...status }))
		expect(probe.current().zoneSheet?.visible).toBe(true)
		expect(probe.current().zoneSheet?.state.kind).toBe('downloading')

		probe.setPack(packAt({ state: 'complete', percentage: 100, ...status }))
		expect(probe.current().zoneSheet?.visible).toBe(true)
		expect(probe.current().zoneSheet?.state.kind).toBe('ready')
	})

	it('closes when the pack is deleted and the Périmètre removed', () => {
		const probe = renderProbe()
		const status = { completedTileSize: 0, completedResourceSize: 1000 }
		probe.setPack(packAt({ state: 'complete', percentage: 100, ...status }))
		act(() => probe.current().card?.onShowZone())

		probe.setPerimeter(null)
		probe.setPack(null)
		expect(probe.current().zoneSheet).toBeNull()

		probe.setPerimeter(DIE)
		expect(probe.current().zoneSheet?.visible).toBe(false)
	})
})
