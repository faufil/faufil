import { auth } from '@faufil/db'
import { isLayerItemHiddenFromUser } from '@faufil/shared'
import type { Context } from 'hono'
import { z } from 'zod'

import type { LayerImportService } from './layer-import/service'
import { memberRoleOf } from './layer-write-check'

// The read rights of the layer files (Images calées, Calques liés) are those of
// `layer.tree`. Admin and Éditeur write; any member reads (the public-link
// service account is a member).
export async function memberRole(headers: Headers, operationId: string) {
	const session = await auth.api.getSession({ headers })
	if (!session) return { session: null, role: null }
	return { session, role: await memberRoleOf(session.user.id, operationId) }
}

// The PMTiles file of the Calque lié in the path when the caller may read it,
// else the refusal to answer with. The public link never receives a
// Calque lié hidden by default.
export async function readableLinkFile(
	c: Context,
	service: Pick<LayerImportService, 'linkFile'>,
): Promise<{ operationId: string; path: string } | Response> {
	const layerId = z.string().uuid().safeParse(c.req.param('layerId'))
	if (!layerId.success) return c.json({ error: 'not found' }, 404)
	const file = await service.linkFile(layerId.data)
	if (!file) return c.json({ error: 'not found' }, 404)
	const { session, role } = await memberRole(c.req.raw.headers, file.operationId)
	if (!session) return c.json({ error: 'UNAUTHORIZED' }, 401)
	if (!role) return c.json({ error: 'FORBIDDEN' }, 403)
	const item = { layerId: layerId.data }
	if (await isLayerItemHiddenFromUser(session.user.id, file.operationId, item)) {
		return c.json({ error: 'not found' }, 404)
	}
	return file
}
