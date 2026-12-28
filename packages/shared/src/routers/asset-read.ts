import { assets, db, eq } from '@faufil/db'

import { getOperationRole } from '../authorization'
import type { Context } from '../trpc-context'

// An Asset is readable by any member of its Operation. A non-member gets
// null, same as a missing id, so existence isn't revealed.
export async function readAssetForMember(
	session: NonNullable<Context['session']>,
	id: string,
) {
	const [row] = await db.select().from(assets).where(eq(assets.id, id))
	if (!row) return null
	return (await getOperationRole(session, row.operationId)) ? row : null
}
