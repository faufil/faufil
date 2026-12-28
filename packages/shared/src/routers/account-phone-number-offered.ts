// Whether Mon compte offers « Mon numéro », once one of the person's
// Operations has « SMS entre équipiers » on and is not closed. Says nothing about which one.
import { and, db, eq, ne, operationMembers, operations } from '@faufil/db'
import { z } from 'zod'

import { protectedProcedure } from '../trpc'

export const phoneNumberOfferedProcedure = protectedProcedure
	.output(z.boolean())
	.query(async ({ ctx }) => {
		const [row] = await db
			.select({ id: operations.id })
			.from(operationMembers)
			.innerJoin(operations, eq(operations.id, operationMembers.operationId))
			.where(
				and(
					eq(operationMembers.userId, ctx.session.user.id),
					eq(operations.teammateSmsEnabled, true),
					ne(operations.status, 'CLOSED'),
				),
			)
			.limit(1)
		return row !== undefined
	})
