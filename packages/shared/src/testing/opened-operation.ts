import { db, eq, operations } from '@faufil/db'

import type { Context } from '../trpc-context'
import { createCaller, createOperationWithAssetAs } from './router-harness'

// Positions are only kept from the opening of the Operation on. Opens it the way the
// Coordination does, then dates the opening back so a test may send readings captured in
// the past.
export const TEST_OPENING_TIME = new Date('2000-01-01T00:00:00Z')

export async function openOperationAs(ctx: Context, operationId: string): Promise<void> {
	await createCaller(ctx).operation.update({ id: operationId, status: 'ACTIVE' })
	await db
		.update(operations)
		.set({ activatedAt: TEST_OPENING_TIME })
		.where(eq(operations.id, operationId))
}

// `createOperationWithAssetAs`, opened.
export async function openedOperationWithAssetAs(ctx: Context, organizationId: string) {
	const created = await createOperationWithAssetAs(ctx, organizationId)
	await openOperationAs(ctx, created.operation.id)
	return created
}
