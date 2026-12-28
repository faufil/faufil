// An Organization deleted while its History stays in shared Operations keeps its
// `organizations` row, emptied (`deletedAt` set, no Better Auth record). It is read only as
// the name beside a Moyen or a Message: every lookup that acts on an Organization goes
// through here and treats such a row as absent.
import { and, db, eq, isNull, organizations } from '@faufil/db'

type Organization = typeof organizations.$inferSelect
export type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0]

export type LiveOrganization = Omit<Organization, 'betterAuthOrganizationId' | 'deletedAt'> & {
	betterAuthOrganizationId: string
	deletedAt: null
}

// Filter for any query over `organizations` that lists or counts them.
export const isLiveOrganization = isNull(organizations.deletedAt)

export function asLiveOrganization(row: Organization | undefined): LiveOrganization | null {
	if (!row || row.deletedAt !== null || row.betterAuthOrganizationId === null) return null
	return { ...row, betterAuthOrganizationId: row.betterAuthOrganizationId, deletedAt: null }
}

export async function findLiveOrganization(
	organizationId: string,
	executor: typeof db | Transaction = db,
): Promise<LiveOrganization | null> {
	const [row] = await executor
		.select()
		.from(organizations)
		.where(and(eq(organizations.id, organizationId), isLiveOrganization))
	return asLiveOrganization(row)
}
