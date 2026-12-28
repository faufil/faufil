import { LastAdminError, auth } from '@faufil/db'
import { TRPCError } from '@trpc/server'
import { APIError } from 'better-auth'
import { z } from 'zod'

import { emitStreamAccessChanged } from '../stream-access'
import type { LastAdminCause } from '../trpc'
import { protectedProcedure, router } from '../trpc'
import type { Context } from '../trpc-context'
import { accountPhoneNumberProcedures } from './account-phone-number'
import { phoneNumberOfferedProcedure } from './account-phone-number-offered'

// Every procedure below calls `auth.api.*` directly (deleteUser/listUserAccounts/setPassword),
// which re-resolves the session from the request's own headers rather than trusting
// `ctx.session`, so all three need the same guard: an in-process caller built without real
// headers (there is none in this router) can never reach Better Auth's session middleware.
function requireHeaders(ctx: Context, procedureName: string): Headers {
	if (!ctx.headers) {
		throw new TRPCError({
			code: 'INTERNAL_SERVER_ERROR',
			message: `${procedureName} requires the request headers to resolve the session.`,
		})
	}
	return ctx.headers
}

// self-service account deletion, the one mutation both UIs
// call (App PC, App Terrain). Deliberately thin: the rules live where they
// can't be bypassed. The last-Admin guard and the ending of a live Assignment are in
// Better Auth's `beforeDelete` hook (packages/db/src/auth.ts → account-deletion.ts),
// so they also cover any other route into `/delete-user`; the anonymization is the
// schema's, every FK carrying shared history having been switched to ON DELETE SET
// NULL.
//
// Immediate and irreversible: no grace period, no soft delete.
export const accountRouter = router({
	deleteMyAccount: protectedProcedure
		.output(z.object({ deleted: z.literal(true) }))
		.mutation(async ({ ctx }) => {
			// `auth.api.deleteUser` re-resolves the session from the request itself
			// rather than trusting a caller-supplied id — which is the point: this
			// mutation takes no `userId`, so it can only ever delete the caller.
			const headers = requireHeaders(ctx, 'deleteMyAccount')

			try {
				await auth.api.deleteUser({ headers, body: {} })
			} catch (error) {
				if (error instanceof LastAdminError) {
					// Refused, nothing deleted. The Organization names
					// ride along in `data.lastAdminOrganizations` (see the error formatter in
					// ../trpc.ts) so the client can name them instead of re-deriving them.
					const cause: LastAdminCause = {
						code: 'LAST_ADMIN',
						organizations: error.organizations,
					}
					throw new TRPCError({ code: 'CONFLICT', message: error.message, cause })
				}
				throw error
			}

			emitStreamAccessChanged(ctx.session.user.id) // Their open streams end
			return { deleted: true as const }
		}),

	// Whether the caller has a `credential` account at all, so `PasswordSection`
	// (App PC profile page) knows which form to show: "Définir un mot de passe" (no
	// current-password field) or the existing two-field "Changer le mot de passe".
	hasPassword: protectedProcedure.output(z.boolean()).query(async ({ ctx }) => {
		const headers = requireHeaders(ctx, 'hasPassword')
		const accountList = await auth.api.listUserAccounts({ headers })
		return accountList.some((account) => account.providerId === 'credential')
	}),

	// The door out of the incident this ticket fixes: an account with no
	// `credential` row (never had a password, or had one deleted by the
	// magic-link bug before the rest of this fix landed) had no way to gain one
	// short of the reset-password email loop. `auth.api.setPassword` creates the
	// row when absent and refuses (`PASSWORD_ALREADY_SET`) rather than silently
	// overwriting when one already exists — that case goes through
	// `changePassword` (`authClient.changePassword`) instead, which this
	// mutation deliberately doesn't replace.
	setPassword: protectedProcedure
		.input(z.object({ newPassword: z.string().min(8) }))
		.output(z.void())
		.mutation(async ({ ctx, input }) => {
			const headers = requireHeaders(ctx, 'setPassword')
			try {
				await auth.api.setPassword({
					body: { newPassword: input.newPassword },
					headers,
				})
			} catch (error) {
				if (error instanceof APIError && error.body?.code === 'PASSWORD_ALREADY_SET') {
					throw new TRPCError({ code: 'CONFLICT', message: error.message })
				}
				throw error
			}
		}),
	...accountPhoneNumberProcedures, // No `auth.api` call
	phoneNumberOffered: phoneNumberOfferedProcedure,
})
