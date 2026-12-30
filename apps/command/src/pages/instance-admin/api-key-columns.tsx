import { KeyRound } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import type { DataTableColumn } from '@/components/data-table'
import type { RouterOutputs } from '@/lib/trpc'

import { formatAgo } from './admin-pills'
import { permissionLabelKey } from './create-api-key-dialog'
import { StateDot } from './state-dot'

export type ApiKey = RouterOutputs['instanceApiKey']['list'][number]
const key = 'instanceAdmin.apiKeys'

type Translate = (key: string, options?: Record<string, unknown>) => string

// What names a key in the list, its menu and its dialogs: its name, or « Clé sans nom ».
export function apiKeyName(t: Translate, row: Pick<ApiKey, 'name'>): string {
	return row.name?.trim() || t(`${key}.unnamed`)
}

// « Créée par Dana Lefèvre le 27 décembre »: the person's name, their e-mail when they have none.
function createdBy(t: Translate, row: ApiKey, language: string): string {
	return t(`${key}.createdBy`, {
		name: row.ownerName ?? row.ownerEmail ?? row.ownerUserId,
		date: new Date(row.createdAt).toLocaleDateString(language, { day: 'numeric', month: 'long' }),
	})
}

// (mockup admin 14) — Clé, Début, Permission, Limite, Expire, État, Dernier usage.
export function useApiKeyColumns(): DataTableColumn<ApiKey>[] {
	const { t, i18n } = useTranslation()
	return [
		{
			key: 'name',
			header: t(`${key}.columns.name`),
			cell: (row) => (
				<span className="flex items-center gap-3">
					<span
						aria-hidden
						className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted"
					>
						<KeyRound className="size-4" />
					</span>
					<span className="flex min-w-0 flex-col">
						<span className={row.name?.trim() ? 'font-medium' : 'text-muted-foreground'}>
							{apiKeyName(t, row)}
						</span>
						<span className="whitespace-nowrap text-xs text-muted-foreground">
							{createdBy(t, row, i18n.language)}
						</span>
					</span>
				</span>
			),
		},
		{
			key: 'start',
			header: t(`${key}.columns.key`),
			cell: (row) => (row.start ? <span className="font-mono">{row.start}…</span> : null),
		},
		{
			key: 'permission',
			header: t(`${key}.permissionLabel`),
			cell: (row) => row.permissions.map((value) => t(permissionLabelKey(value))).join(', '),
		},
		{
			key: 'limit',
			header: t(`${key}.columns.limit`),
			cell: (row) => (
				<span className="whitespace-nowrap">
					{row.rateLimitPerHour === null
						? t(`${key}.unlimited`)
						: t(`${key}.perHour`, { count: row.rateLimitPerHour })}
				</span>
			),
		},
		{
			key: 'expires',
			header: t(`${key}.expiresColumn`),
			cell: (row) =>
				row.expiresAt
					? new Date(row.expiresAt).toLocaleDateString(i18n.language)
					: t(`${key}.neverExpires`),
		},
		{
			key: 'state',
			header: t(`${key}.columns.state`),
			cell: (row) => (
				<StateDot
					on={!row.revoked}
					label={t(row.revoked ? `${key}.revokedBadge` : `${key}.activeBadge`)}
				/>
			),
		},
		{
			key: 'lastUsed',
			header: t(`${key}.columns.lastUsed`),
			kind: 'number',
			className: 'whitespace-nowrap',
			cell: (row) => formatAgo(t, row.lastUsedAt, `${key}.neverUsed`),
		},
	]
}
