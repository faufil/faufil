// The tools an MCP client sees. Flat outputs, ids always present so
// one answer chains into the next call. Nothing here reads or writes by itself: every tool
// calls tRPC procedures through the seam.

import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { z } from 'zod'

import { catalogLine } from './catalog'
import { listOperations, operationSummary } from './operation-tools'
import { type AgentSession, listProcedures } from './seam'
import { run, text } from './tool-results'

type Unknown = Record<string, unknown>

export function buildMcpServer(session: AgentSession): McpServer {
	const server = new McpServer({ name: 'faufil', version: '1.0.0' })
	const user = session.ctx.session?.user

	server.registerTool(
		'faufil_whoami',
		{
			description:
				'Who you are on this Faufil instance: your Agent name and the Organizations you belong to, each with your Organization Role (ADMIN, EDITOR, MEMBER). Start here.',
		},
		() =>
			run<Unknown[]>(session, 'organization.list', undefined, (organizations) => ({
				agent: { userId: user?.id, name: user?.name },
				organizations: organizations.map((o) => ({
					organizationId: o.id,
					name: o.name,
					tag: o.tag,
					role: o.myRole,
				})),
			})),
	)

	server.registerTool(
		'faufil_list_operations',
		{
			description:
				'The Operations you can see, with type (TRAINING or REAL), status, and your Operation Role in each (ADMIN, EDITOR, OBSERVER...). `myRole: null` is an Operation of one of your Organizations where you have no Role yet: as an Organization ADMIN or EDITOR, enter it with faufil_call `operationMember.selfPromote` ({ operationId, organizationId, role }). Use the operationId with the other tools.',
		},
		() => listOperations(session),
	)

	server.registerTool(
		'faufil_operation_summary',
		{
			description:
				'One Operation at a glance: its settings, its Assets (Moyens) with status (label and code) and how fresh their last position is, its members and Roles, and the latest Journal entries.',
			inputSchema: { operationId: z.string().uuid() },
		},
		({ operationId }) => operationSummary(session, operationId),
	)

	server.registerTool(
		'faufil_asset_positions',
		{
			description:
				"An Asset's (Moyen's) track between two instants, oldest first. `from` and `to` are ISO 8601 dates; `to` defaults to now. `stepMinutes` is the least time between two kept points (default 1, 0 keeps every point; a long window is still spread over at most 500 points). `truncated: true` means points were left out, by the step or by the fetch limit.",
			inputSchema: {
				operationId: z.string().uuid(),
				assetId: z.string().uuid(),
				from: z.string().datetime({ offset: true }),
				to: z.string().datetime({ offset: true }).optional(),
				stepMinutes: z.number().min(0).optional(),
			},
		},
		({ operationId, assetId, from, to, stepMinutes }) =>
			run<{ points: unknown[]; truncated: boolean; sampled: boolean }>(
				session,
				'position.listHistory',
				{ operationId, assetId, since: from, until: to, stepMinutes },
				// The procedure keeps the two apart (the replay warns only on a cut
				// fetch); a client reading `truncated: false` took a thinned track as complete.
				({ points, truncated, sampled }) => ({ points, truncated: truncated || sampled }),
			),
	)

	server.registerTool(
		'faufil_list_procedures',
		{
			description:
				'The catalogue of API procedures you can call with faufil_call. Without `filter`: one line per procedure, "path (query|mutation) Input: its fields" (`?` = optional). With `filter`: only the paths containing that text (e.g. "asset", "position.list"), each with the JSON Schema of its input. Procedures closed to Agents are not listed.',
			inputSchema: { filter: z.string().optional() },
		},
		({ filter }) =>
			text(filter?.trim() ? listProcedures(filter) : listProcedures().map(catalogLine)),
	)

	server.registerTool(
		'faufil_call',
		{
			description:
				'Call one procedure from faufil_list_procedures. You can do what your Roles allow, and what you change is signed with your name in the Journal. A refused call returns an error with its code (FORBIDDEN, NOT_FOUND, BAD_REQUEST...).',
			inputSchema: { path: z.string().min(1), input: z.unknown().optional() },
		},
		({ path, input }) => run(session, path, input, (d) => d),
	)

	return server
}
