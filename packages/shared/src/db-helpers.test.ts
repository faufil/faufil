import { TRPCError } from '@trpc/server'
import { describe, expect, it } from 'vitest'

import { buildNextCursor, insertReturning, requireRow, updateReturning } from './db-helpers'

describe('requireRow', () => {
	it('returns the row unchanged when present', () => {
		expect(requireRow({ id: 'a' })).toEqual({ id: 'a' })
	})

	it.each([undefined, null])('throws INTERNAL_SERVER_ERROR for %s', (missing) => {
		try {
			requireRow(missing)
			expect.unreachable('requireRow should have thrown')
		} catch (error) {
			expect(error).toBeInstanceOf(TRPCError)
			expect((error as TRPCError).code).toBe('INTERNAL_SERVER_ERROR')
		}
	})
})

describe('insertReturning / updateReturning', () => {
	it('unwraps the single row a .returning() call yields', async () => {
		await expect(insertReturning(Promise.resolve([{ id: 'a' }]))).resolves.toEqual({ id: 'a' })
		await expect(updateReturning(Promise.resolve([{ id: 'a' }]))).resolves.toEqual({ id: 'a' })
	})

	it('throws INTERNAL_SERVER_ERROR when .returning() comes back empty', async () => {
		await expect(insertReturning(Promise.resolve([]))).rejects.toMatchObject({
			code: 'INTERNAL_SERVER_ERROR',
		})
		await expect(updateReturning(Promise.resolve([]))).rejects.toMatchObject({
			code: 'INTERNAL_SERVER_ERROR',
		})
	})
})

describe('buildNextCursor', () => {
	const toCursor = (row: { id: string }) => ({ id: row.id })

	it('returns null on a short page (end of pagination)', () => {
		const rows = [{ id: 'a' }, { id: 'b' }]
		expect(buildNextCursor(rows, 3, toCursor)).toBeNull()
	})

	it('returns null on an empty page', () => {
		expect(buildNextCursor([], 3, toCursor)).toBeNull()
	})

	it('returns a cursor built from the last row on a full page', () => {
		const rows = [{ id: 'a' }, { id: 'b' }, { id: 'c' }]
		expect(buildNextCursor(rows, 3, toCursor)).toEqual({ id: 'c' })
	})
})
