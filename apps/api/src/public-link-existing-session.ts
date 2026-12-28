import { and, auth, db, eq, operationMembers, operationPublicLinks } from '@faufil/db'

// What the exchange finds already signed in. A public link's
// own service account counts as nobody: a visitor moving from one link to another
// gets the new link's session.
export async function existingSessionAccess(
	headers: Headers,
	operationId: string,
): Promise<'none' | 'member' | 'non-member'> {
	const session = await auth.api.getSession({ headers })
	if (!session) return 'none'

	const [serviceAccountOf] = await db
		.select({ id: operationPublicLinks.id })
		.from(operationPublicLinks)
		.where(eq(operationPublicLinks.serviceUserId, session.user.id))
	if (serviceAccountOf) return 'none'

	const [member] = await db
		.select({ id: operationMembers.id })
		.from(operationMembers)
		.where(
			and(
				eq(operationMembers.operationId, operationId),
				eq(operationMembers.userId, session.user.id),
			),
		)
	return member ? 'member' : 'non-member'
}
