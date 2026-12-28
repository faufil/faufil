import { TRPCClientError } from '@trpc/client'
import { describe, expect, it } from 'vitest'

import { runBulk } from './selection-bulk'

function trpcError(code: string) {
	return new TRPCClientError('refused', { result: { error: { data: { code } } } } as never)
}

// A grouped action, Moyen by Moyen.
describe('runBulk', () => {
	it('runs every Moyen, and one failure never stops the others', async () => {
		const called: string[] = []
		const report = await runBulk(['a1', 'a2', 'a3', 'a4'], (id) => {
			called.push(id)
			if (id === 'a2') return false
			if (id === 'a3') return Promise.reject(trpcError('FORBIDDEN'))
			if (id === 'a4') return Promise.reject(new Error('network'))
			return Promise.resolve()
		})
		expect(called).toEqual(['a1', 'a2', 'a3', 'a4'])
		expect(report).toEqual({
			changed: ['a1'],
			skipped: [
				{ assetId: 'a2', reason: 'noDestination' },
				{ assetId: 'a3', reason: 'forbidden' },
				{ assetId: 'a4', reason: 'error' },
			],
		})
	})

	// « Message à chacun » never calls the threads the caller cannot write to.
	it('reports the Moyens it did not call under the reason it is given', async () => {
		const report = await runBulk(
			['a1', 'a2'],
			(id) => id === 'a1' && Promise.resolve(),
			'notWritable',
		)
		expect(report.skipped).toEqual([{ assetId: 'a2', reason: 'notWritable' }])
	})
})
