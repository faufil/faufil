import { describe, expect, it, vi } from 'vitest'

import { readDiskUsage } from './disk-usage'

describe('readDiskUsage', () => {
	it('derives used/total bytes from statfs blocks (bsize * blocks, bsize * bfree)', () => {
		const statfsImpl = vi.fn().mockReturnValue({
			bsize: 4096,
			blocks: 1000,
			bfree: 100,
			bavail: 50,
		})

		const result = readDiskUsage('/postgres-pvc', statfsImpl as never)

		expect(result.totalBytes).toBe(4096 * 1000)
		expect(result.usedBytes).toBe(4096 * (1000 - 100))
		expect(statfsImpl).toHaveBeenCalledWith('/postgres-pvc')
	})

	it('uses bfree (not the stricter bavail) so root-reserved space still counts as used capacity', () => {
		const statfsImpl = vi.fn().mockReturnValue({
			bsize: 1,
			blocks: 100,
			bfree: 10,
			bavail: 5,
		})

		const result = readDiskUsage('/postgres-pvc', statfsImpl as never)

		expect(result.usedBytes).toBe(90) // 100 - bfree(10), not 100 - bavail(5)
	})
})
