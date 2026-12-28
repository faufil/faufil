// The tag of an Organization created from an Invitation de
// Provisionnement without one. The claim page no longer asks for it: the server
// derives it from the name (`organizationTagBase`) and adds a number when it is
// taken (`ADV2`). A tag lives twice, as `organizations.tag` and as Better Auth's
// `auth_organizations.slug` (provisionOrganization writes both), and both are
// unique, so both are checked.
import { authOrganizations, db, eq, ilike, organizations } from '@faufil/db'
import { organizationTagBase, organizationTagCandidate } from '@faufil/domain'

// Two sign-ups racing on the same name both see `ADV` free; the slower one hits
// the unique index and moves on to the next free tag. Past this many conflicts
// in a row the failure is not a race, and goes back to the caller.
const MAX_CONFLICTS = 5

async function takenTags(base: string): Promise<Set<string>> {
	// `base` is made of A-Z and 0-9 only, so it carries no LIKE wildcard.
	const [own, auth] = await Promise.all([
		db
			.select({ tag: organizations.tag })
			.from(organizations)
			.where(ilike(organizations.tag, `${base}%`)),
		db
			.select({ tag: authOrganizations.slug })
			.from(authOrganizations)
			.where(ilike(authOrganizations.slug, `${base}%`)),
	])
	return new Set([...own, ...auth].map((row) => row.tag))
}

async function firstFreeCandidate(base: string, from: number): Promise<number> {
	const taken = await takenTags(base)
	let n = from
	while (taken.has(organizationTagCandidate(base, n))) n++
	return n
}

export async function isOrganizationTagTaken(tag: string): Promise<boolean> {
	const [[own], [auth]] = await Promise.all([
		db.select({ id: organizations.id }).from(organizations).where(eq(organizations.tag, tag)),
		db
			.select({ id: authOrganizations.id })
			.from(authOrganizations)
			.where(eq(authOrganizations.slug, tag)),
	])
	return Boolean(own || auth)
}

// Better Auth refuses a slug it already holds before writing anything; when two
// sign-ups pass that check together, the slower one hits the unique index on
// `auth_organizations.slug` (it carries two, either can answer), still before
// writing anything. Those two are the only conflicts worth a retry. Any later failure (the `organizations` row, the default
// templates) comes after this attempt wrote its rows: retrying would leave a
// half-created Organization behind for each attempt.
const SLUG_CONSTRAINTS = new Set(['auth_organizations_slug_unique', 'authOrganizations_slug_uidx'])

function isSlugConflict(error: unknown): boolean {
	for (let e: unknown = error; e && typeof e === 'object'; e = (e as { cause?: unknown }).cause) {
		const { body, code, constraint } = e as {
			body?: { code?: unknown }
			code?: unknown
			constraint?: unknown
		}
		if (body?.code === 'ORGANIZATION_ALREADY_EXISTS') return true
		if (code === '23505' && SLUG_CONSTRAINTS.has(constraint as string)) return true
	}
	return false
}

// Runs `provision` with the first free tag derived from `name`. When the slug was
// taken in the meantime, it tries the next one; any other failure is rethrown at
// once.
export async function provisionWithDerivedTag<T>(
	name: string,
	provision: (tag: string) => Promise<T>,
): Promise<T> {
	const base = organizationTagBase(name)
	let n = 1
	for (let conflicts = 0; ; conflicts++) {
		n = await firstFreeCandidate(base, n)
		const tag = organizationTagCandidate(base, n)
		try {
			return await provision(tag)
		} catch (error) {
			if (conflicts >= MAX_CONFLICTS || !isSlugConflict(error)) throw error
			n++
		}
	}
}
