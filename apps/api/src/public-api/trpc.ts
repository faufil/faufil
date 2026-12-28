// The public API's own tRPC instance. Its context holds the
// Application token's person and permissions, never a cookie or a session.
//
// Every route declares `meta.permission`: a permission of the closed list, or `null`
// for a route any valid token may read (`/me`). The check runs before the resolver, and a
// route that declares nothing is refused, so forgetting it fails closed.
import type { ApplicationPermission } from '@faufil/domain'
import { type Context, appRouter, createCallerFactory } from '@faufil/shared'
import { TRPCError, initTRPC } from '@trpc/server'
import type { OpenApiMeta } from 'trpc-to-openapi'

export type PublicApiCaller = {
	clientId: string
	permissions: ApplicationPermission[]
	// The person's own context for the internal procedures, with origin `application`.
	internal: Context & { session: NonNullable<Context['session']> }
}

export type PublicApiContext = { application: PublicApiCaller | null }

export type PublicApiMeta = OpenApiMeta & { permission?: ApplicationPermission | null }

const t = initTRPC.context<PublicApiContext>().meta<PublicApiMeta>().create()

const createInternalCaller = createCallerFactory(appRouter)
export type InternalCaller = ReturnType<typeof createInternalCaller>

const requirePermission = t.middleware(({ ctx, meta, next }) => {
	if (!ctx.application) {
		throw new TRPCError({ code: 'UNAUTHORIZED', message: 'A valid access token is required.' })
	}
	const permission = meta?.permission
	if (permission === undefined) {
		throw new TRPCError({ code: 'FORBIDDEN', message: 'This route declares no permission.' })
	}
	if (permission && !ctx.application.permissions.includes(permission)) {
		throw new TRPCError({ code: 'FORBIDDEN', message: `Missing permission: ${permission}.` })
	}
	const application = ctx.application
	return next({ ctx: { application, internal: createInternalCaller(application.internal) } })
})

export const publicApiRouter = t.router
export const applicationProcedure = t.procedure.use(requirePermission)
