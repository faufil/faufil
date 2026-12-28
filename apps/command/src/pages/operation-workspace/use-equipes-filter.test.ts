import { act, renderHook } from '@testing-library/react'
import { useState } from 'react'
import { describe, expect, it } from 'vitest'

import { useEquipesFilter } from './use-equipes-filter'

const assets = [{ id: 'a1', name: 'Alpha', teamId: null, statusId: null }]

describe('useEquipesFilter', () => {
	it('settles when teams and crew are fresh arrays on every render', () => {
		let renders = 0
		const { result } = renderHook(() => {
			// Stops a runaway loop so the test fails instead of hanging.
			if (++renders > 50) throw new Error('render loop')
			const [published, setPublished] = useState<ReadonlySet<string>>()
			const filter = useEquipesFilter({
				assets,
				teams: [],
				crew: [],
				statuses: [],
				suspended: false,
				onFilteredOutChange: setPublished,
			})
			return { ...filter, published }
		})

		act(() => result.current.setQuery('zulu'))

		expect([...(result.current.published ?? [])]).toEqual(['a1'])
	})

	it('orders the chips along the status lifecycle', () => {
		const codes = ['active', 'available', 'en_route', 'out_of_service', 'unavailable'] as const
		const statuses = [null, ...codes].map((code) => ({
			id: code ?? 'custom',
			code,
			label: code,
			color: '#000000',
		}))

		const { result } = renderHook(() =>
			useEquipesFilter({ assets, teams: [], crew: [], statuses, suspended: false }),
		)

		expect(result.current.chips.map((chip) => chip.id)).toEqual([
			'available',
			'en_route',
			'active',
			'unavailable',
			'out_of_service',
			'custom',
		])
	})
})
