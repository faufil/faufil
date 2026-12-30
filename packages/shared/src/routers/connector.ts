import { and, connectors, count, db, desc, eq, organizationTrackers } from '@faufil/db'
import {
	type Connector,
	connectorSchema,
	connectorTypeDefinition,
	connectorWithKeySchema,
	createConnectorInputSchema,
	createdConnectorSchema,
	generateId,
	renameConnectorInputSchema,
	setConnectorEnabledInputSchema,
} from '@faufil/domain'
import { TRPCError } from '@trpc/server'
import { z } from 'zod'

import { requireOrgRole } from '../authorization'
import { generateConnectorKey, hashConnectorKey } from '../connector-key'
import { logOrganizationAuditEvent } from '../organization-audit-log'
import { canStoreSecrets } from '../secret-box'
import { protectedProcedure, router } from '../trpc'
import type { Context } from '../trpc-context'

// An Organization's Connectors. Read by its Admins and Éditeurs, written
// by its Admins only. The key is returned by `create` and `regenerateKey`, once, and is
// never readable again: only its hash is stored. Each write goes to the Organization's
// register (`organization_audit_log`), never with the key: a Connector belongs to the
// Organization, not to an Operation, so no Operation Journal has a place for it.

type Session = NonNullable<Context['session']>
type ConnectorRow = typeof connectors.$inferSelect

async function trackerCountOf(connectorId: string): Promise<number> {
	const [row] = await db
		.select({ value: count() })
		.from(organizationTrackers)
		.where(eq(organizationTrackers.connectorId, connectorId))
	return row?.value ?? 0
}

function toConnector(row: ConnectorRow, trackerCount: number): Connector {
	return connectorSchema.parse({
		id: row.id,
		organizationId: row.organizationId,
		type: row.type,
		name: row.name,
		enabled: row.enabled,
		lastReadingAt: row.lastReadingAt,
		createdAt: row.createdAt,
		trackerCount,
	})
}

// The Connector, once the caller is checked as Admin of its Organization. A missing id and
// another Organization's Connector both end in an error before anything is written.
async function loadForAdmin(session: Session, id: string): Promise<ConnectorRow> {
	const [row] = await db.select().from(connectors).where(eq(connectors.id, id))
	if (!row) throw new TRPCError({ code: 'NOT_FOUND', message: 'Connector not found' })
	await requireOrgRole(session, row.organizationId, ['ADMIN'])
	return row
}

async function audit(session: Session, row: ConnectorRow, action: string, description: string) {
	await logOrganizationAuditEvent({
		organizationId: row.organizationId,
		actorUserId: session.user.id,
		action,
		description: `${description} : ${row.name} (${row.type})`,
	})
}

async function updateConnector(id: string, values: Partial<ConnectorRow>): Promise<ConnectorRow> {
	const [row] = await db
		.update(connectors)
		.set({ ...values, updatedAt: new Date() })
		.where(eq(connectors.id, id))
		.returning()
	if (!row) throw new TRPCError({ code: 'NOT_FOUND', message: 'Connector not found' })
	return row
}

export const connectorRouter = router({
	list: protectedProcedure
		.input(z.object({ organizationId: z.string().uuid() }))
		.output(z.array(connectorSchema))
		.query(async ({ ctx, input }) => {
			await requireOrgRole(ctx.session, input.organizationId, ['ADMIN', 'EDITOR'])
			const rows = await db
				.select({ connector: connectors, trackerCount: count(organizationTrackers.id) })
				.from(connectors)
				.leftJoin(organizationTrackers, eq(organizationTrackers.connectorId, connectors.id))
				.where(eq(connectors.organizationId, input.organizationId))
				.groupBy(connectors.id)
				.orderBy(desc(connectors.createdAt))
			return rows.map((row) => toConnector(row.connector, row.trackerCount))
		}),

	create: protectedProcedure
		.input(createConnectorInputSchema)
		.output(createdConnectorSchema)
		.mutation(async ({ ctx, input }) => {
			await requireOrgRole(ctx.session, input.organizationId, ['ADMIN'])
			const definition = connectorTypeDefinition(input.type)
			if (!definition) {
				throw new TRPCError({ code: 'BAD_REQUEST', message: 'Unknown connector type' })
			}
			// Its channel keys are stored encrypted: without the instance's data key, no channel.
			if (input.type === 'meshcore' && !canStoreSecrets()) {
				throw new TRPCError({ code: 'PRECONDITION_FAILED', message: 'NO_DATA_ENCRYPTION_KEY' })
			}
			const key = definition.keyless ? null : generateConnectorKey()
			const [row] = await db
				.insert(connectors)
				.values({
					id: generateId(),
					organizationId: input.organizationId,
					type: input.type,
					name: input.name,
					keyHash: key === null ? null : hashConnectorKey(key),
				})
				.onConflictDoNothing() // `onePerOrganization`: a unique index, so no row back
				.returning()
			if (!row) throw new TRPCError({ code: 'CONFLICT', message: 'CONNECTOR_ONE_PER_ORG' })
			await audit(ctx.session, row, 'CONNECTOR_CREATED', 'Connecteur créé')
			return { connector: toConnector(row, 0), key }
		}),

	rename: protectedProcedure
		.input(renameConnectorInputSchema)
		.output(connectorSchema)
		.mutation(async ({ ctx, input }) => {
			await loadForAdmin(ctx.session, input.id)
			const row = await updateConnector(input.id, { name: input.name })
			return toConnector(row, await trackerCountOf(row.id))
		}),

	// Disabled refuses readings and keeps devices, links and history.
	setEnabled: protectedProcedure
		.input(setConnectorEnabledInputSchema)
		.output(connectorSchema)
		.mutation(async ({ ctx, input }) => {
			const existing = await loadForAdmin(ctx.session, input.id)
			if (existing.enabled === input.enabled) {
				return toConnector(existing, await trackerCountOf(existing.id))
			}
			const row = await updateConnector(input.id, { enabled: input.enabled })
			await audit(
				ctx.session,
				row,
				input.enabled ? 'CONNECTOR_ENABLED' : 'CONNECTOR_DISABLED',
				input.enabled ? 'Connecteur activé' : 'Connecteur désactivé',
			)
			return toConnector(row, await trackerCountOf(row.id))
		}),

	// The old key is refused from the next call on: only the new hash is left.
	regenerateKey: protectedProcedure
		.input(z.object({ id: z.string().uuid() }))
		.output(connectorWithKeySchema)
		.mutation(async ({ ctx, input }) => {
			const existing = await loadForAdmin(ctx.session, input.id)
			if (connectorTypeDefinition(existing.type)?.keyless) {
				throw new TRPCError({ code: 'BAD_REQUEST', message: 'CONNECTOR_HAS_NO_KEY' })
			}
			const key = generateConnectorKey()
			const row = await updateConnector(input.id, { keyHash: hashConnectorKey(key) })
			await audit(ctx.session, row, 'CONNECTOR_KEY_REGENERATED', 'Nouvelle clé de Connecteur')
			return { connector: toConnector(row, await trackerCountOf(row.id)), key }
		}),

	// Refused while a device is enrolled in it: removing them is a deliberate gesture.
	delete: protectedProcedure
		.input(z.object({ id: z.string().uuid() }))
		.output(z.void())
		.mutation(async ({ ctx, input }) => {
			const row = await loadForAdmin(ctx.session, input.id)
			const trackerCount = await trackerCountOf(row.id)
			if (trackerCount > 0) {
				throw new TRPCError({
					code: 'CONFLICT',
					message: `CONNECTOR_HAS_TRACKERS:${trackerCount}`,
				})
			}
			await db
				.delete(connectors)
				.where(and(eq(connectors.id, row.id), eq(connectors.organizationId, row.organizationId)))
			await audit(ctx.session, row, 'CONNECTOR_DELETED', 'Connecteur supprimé')
		}),
})
