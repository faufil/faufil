import type { LogEntryLevel } from '@faufil/domain'
import { Link } from '@tanstack/react-router'
import { Bot } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import type { DataTableColumn } from '@/components/data-table'
import { Badge } from '@/components/ui/badge'
import { splitAuthorName } from '@/lib/instance-actions-filter'
import type { RouterOutputs } from '@/lib/trpc'

import { AMBER, NEUTRAL, RED } from './admin-pills'

type Row = RouterOutputs['instanceAdmin']['listRecentActions']['rows'][number]
const key = 'instanceAdmin.recentActions'
const LEVEL_CLASS: Record<LogEntryLevel, string> = {
	'1': NEUTRAL,
	'2': NEUTRAL,
	'3': AMBER,
	'4': RED,
	'5': RED,
}

export function AgentBadge() {
	const { t } = useTranslation()
	return (
		<Badge variant="outline" className={AMBER}>
			<Bot aria-hidden className="size-3" />
			{t('instanceAdmin.users.agentBadge')}
		</Badge>
	)
}

// The text of an entry, with the Agent badge after the name of an Agent that wrote it. A text
// that does not start with its author's name gets the author on a second line.
function ActionText({ row }: { row: Row }) {
	const { t } = useTranslation()
	const parts = splitAuthorName(row.content, row.authorName)
	if (parts && row.authorIsAgent)
		return (
			<span>
				{parts[0]} <AgentBadge />
				{parts[1]}
			</span>
		)
	if (parts) return <span>{row.content}</span>
	return (
		<span className="flex flex-col">
			<span>{row.content}</span>
			<span className="text-xs text-muted-foreground">
				{row.authorName ?? t(`${key}.anonymized`)} {row.authorIsAgent && <AgentBadge />}
			</span>
		</span>
	)
}

// (mockup admin-10) — the columns of Journal, Actions. The hour alone for today's entries,
// the date before it otherwise.
export function useActionColumns(): DataTableColumn<Row>[] {
	const { t, i18n } = useTranslation()
	const today = new Date().toDateString()
	const when = (date: Date | string) => {
		const at = new Date(date)
		const time = at.toLocaleTimeString(i18n.language, { hour: '2-digit', minute: '2-digit' })
		if (at.toDateString() === today) return time
		return `${at.toLocaleDateString(i18n.language, { day: 'numeric', month: 'short' })} ${time}`
	}
	return [
		{
			key: 'time',
			header: t(`${key}.columns.time`),
			cell: (row) => (
				<span className="whitespace-nowrap text-muted-foreground">{when(row.createdAt)}</span>
			),
		},
		{
			key: 'operation',
			header: t(`${key}.columns.operation`),
			cell: (row) => (
				<span className="flex min-w-0 flex-col">
					<Link
						to="/instance-admin/operations/$operationId"
						params={{ operationId: row.operationId }}
						className="truncate font-medium text-foreground hover:underline"
					>
						{row.operationName}
					</Link>
					<span className="truncate text-xs text-muted-foreground">
						{row.organizationName ?? t(`${key}.noOrganization`)}
					</span>
				</span>
			),
		},
		{
			key: 'level',
			header: t(`${key}.columns.level`),
			cell: (row) =>
				row.level ? (
					<Badge variant="outline" className={LEVEL_CLASS[row.level]}>
						{t(`workspace.journal.level.${row.level}`)}
					</Badge>
				) : null,
		},
		{ key: 'action', header: t(`${key}.columns.action`), cell: (row) => <ActionText row={row} /> },
	]
}
