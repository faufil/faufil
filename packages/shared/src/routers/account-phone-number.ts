// « Mon numéro » and « Partager mon numéro ». Only the person reads and
// changes them: both procedures take no user id and act on the caller alone.
import { db, eq, userPhoneNumbers } from '@faufil/db'
import {
	type MyPhoneNumber,
	SHARE_WITHOUT_NUMBER_MESSAGE,
	myPhoneNumberSchema,
	nextMyPhoneNumber,
	updateMyPhoneNumberInputSchema,
} from '@faufil/domain'
import { TRPCError } from '@trpc/server'

import { protectedProcedure } from '../trpc'

async function readMyPhoneNumber(userId: string): Promise<MyPhoneNumber> {
	const [row] = await db
		.select({ phoneNumber: userPhoneNumbers.phoneNumber, shared: userPhoneNumbers.shared })
		.from(userPhoneNumbers)
		.where(eq(userPhoneNumbers.userId, userId))
	return row ?? { phoneNumber: null, shared: false }
}

export const accountPhoneNumberProcedures = {
	phoneNumber: protectedProcedure
		.output(myPhoneNumberSchema)
		.query(({ ctx }) => readMyPhoneNumber(ctx.session.user.id)),

	updatePhoneNumber: protectedProcedure
		.input(updateMyPhoneNumberInputSchema)
		.output(myPhoneNumberSchema)
		.mutation(async ({ ctx, input }) => {
			const userId = ctx.session.user.id
			const next = nextMyPhoneNumber(await readMyPhoneNumber(userId), input)
			if (!next.ok)
				throw new TRPCError({ code: 'BAD_REQUEST', message: SHARE_WITHOUT_NUMBER_MESSAGE })
			if (next.value === null) {
				await db.delete(userPhoneNumbers).where(eq(userPhoneNumbers.userId, userId))
				return { phoneNumber: null, shared: false }
			}
			await db
				.insert(userPhoneNumbers)
				.values({ userId, ...next.value })
				.onConflictDoUpdate({ target: userPhoneNumbers.userId, set: next.value })
			return next.value
		}),
}
