import { type OperationExportData, operationExportQuerySchema } from '@faufil/domain'
import type { Context } from 'hono'
import { z } from 'zod'

import { memberRole } from '../layer-access'

// The refusals shared by the download and its `/check`: unknown Operation, no
// session, a role other than Admin or Éditeur, a bad data list.

export type ExportRequest = {
	operationId: string
	data: OperationExportData[]
	names: boolean
	user: { id: string; name: string }
}

type CheckResult =
	| { request: ExportRequest }
	| {
			refusal: 'not found' | 'UNAUTHORIZED' | 'FORBIDDEN' | 'BAD_REQUEST'
			status: 400 | 401 | 403 | 404
	  }

// Who asks and what for, without touching anything.
export async function checkRequest(c: Context): Promise<CheckResult> {
	const operationId = z.string().uuid().safeParse(c.req.param('operationId'))
	if (!operationId.success) return { refusal: 'not found', status: 404 }
	const { session, role } = await memberRole(c.req.raw.headers, operationId.data)
	if (!session) return { refusal: 'UNAUTHORIZED', status: 401 }
	if (role !== 'ADMIN' && role !== 'EDITOR') return { refusal: 'FORBIDDEN', status: 403 }
	const parsed = operationExportQuerySchema.safeParse({
		data: c.req.query('data') ?? '',
		names: c.req.query('names'),
	})
	if (!parsed.success) return { refusal: 'BAD_REQUEST', status: 400 }
	return { request: { operationId: operationId.data, ...parsed.data, user: session.user } }
}
