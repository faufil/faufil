// The permission a `/v1` route needs, in the scopes of its security requirement
// (OpenAPI 3.1 allows role names there for an `http` scheme), so the developer reference
// reads it from the document. The upload route, outside tRPC, writes its own.
import type { ApplicationPermission } from '@faufil/domain'

import { documentWithUpload } from './layer-imports'

type RouteDef = { _def: { meta?: { permission?: ApplicationPermission | null } } }
type Router = Parameters<typeof documentWithUpload>[0]
type Procedures = Record<string, RouteDef>

function setSecurity(operation: unknown, procedures: Procedures): void {
	if (!operation || typeof operation !== 'object' || !('operationId' in operation)) return
	const { operationId } = operation as { operationId?: string }
	const route = operationId ? procedures[operationId] : undefined
	if (!route) return
	const permission = route._def.meta?.permission
	Object.assign(operation, { security: [{ Authorization: permission ? [permission] : [] }] })
}

export const documentWithPermissions: typeof documentWithUpload = (router, options) => {
	const document = documentWithUpload(router, options)
	const procedures = (router as Router & { _def: { procedures: Procedures } })._def.procedures
	for (const item of Object.values(document.paths ?? {})) {
		for (const operation of Object.values(item ?? {})) setSecurity(operation, procedures)
	}
	return document
}
