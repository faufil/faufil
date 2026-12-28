import { db, eq, operationPublicLinks } from '@faufil/db'
import { TRPCError } from '@trpc/server'

// The service account behind an Operation's public link is a
// read-only carrier for the visitor's session: it is never crew, so no path that
// creates an Assignment may accept it. Called by every such path.
export async function rejectPublicLinkServiceUser(userId: string): Promise<void> {
	const [link] = await db
		.select({ id: operationPublicLinks.id })
		.from(operationPublicLinks)
		.where(eq(operationPublicLinks.serviceUserId, userId))
	if (link) {
		throw new TRPCError({
			code: 'BAD_REQUEST',
			message: 'The service account of a public link cannot be assigned',
		})
	}
}
