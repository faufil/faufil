import { Copy, Globe, Monitor, MoreHorizontal, Power } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

import type { DataTableColumn } from '@/components/data-table'
import { Button } from '@/components/ui/button'
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuLabel,
	DropdownMenuSeparator,
	DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { PERMISSION_LABEL_KEYS } from '@/lib/application-permission-labels'
import type { RouterOutputs } from '@/lib/trpc'

import { StateDot } from './state-dot'

export type Application = RouterOutputs['instanceApplication']['list'][number]
const key = 'instanceAdmin.applications'

// (mockup admin 13) — the type under the name; the client identifier is copied from ⋯.
export function useApplicationColumns(): DataTableColumn<Application>[] {
	const { t } = useTranslation()
	return [
		{
			key: 'name',
			header: t(`${key}.columns.name`),
			cell: (row) => {
				const Icon = row.kind === 'web' ? Globe : Monitor
				return (
					<span className="flex items-center gap-3">
						<span
							aria-hidden
							className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted"
						>
							<Icon className="size-4" />
						</span>
						<span className="flex min-w-0 flex-col">
							<span className="truncate font-medium">{row.name}</span>
							<span className="text-xs text-muted-foreground">{t(`${key}.kinds.${row.kind}`)}</span>
						</span>
					</span>
				)
			},
		},
		{
			key: 'permissions',
			header: t(`${key}.permissionsLabel`),
			cell: (row) => row.permissions.map((value) => t(PERMISSION_LABEL_KEYS[value])).join(', '),
		},
		{
			key: 'state',
			header: t(`${key}.columns.state`),
			cell: (row) => (
				<StateDot
					on={!row.disabled}
					label={t(row.disabled ? `${key}.disabledBadge` : `${key}.enabledBadge`)}
				/>
			),
		},
	]
}

export function ApplicationMenu({
	row,
	pending,
	onEnable,
	onDisable,
}: {
	row: Application
	pending: boolean
	onEnable: () => void
	onDisable: () => void
}) {
	const { t } = useTranslation()
	const copyClientId = () =>
		void navigator.clipboard
			.writeText(row.clientId)
			.then(() => toast(t(`${key}.clientIdCopied`, { name: row.name })))
	return (
		<DropdownMenu>
			<DropdownMenuTrigger asChild>
				<Button
					variant="ghost"
					size="icon-xs"
					aria-label={t(`${key}.menuTrigger`, { name: row.name })}
				>
					<MoreHorizontal />
				</Button>
			</DropdownMenuTrigger>
			<DropdownMenuContent align="end">
				<DropdownMenuLabel>{row.name}</DropdownMenuLabel>
				<DropdownMenuItem onSelect={copyClientId}>
					<Copy aria-hidden />
					{t(`${key}.copyClientId`)}
				</DropdownMenuItem>
				<DropdownMenuSeparator />
				{row.disabled ? (
					<DropdownMenuItem disabled={pending} onSelect={onEnable}>
						<Power aria-hidden />
						{t(`${key}.enableAction`)}
					</DropdownMenuItem>
				) : (
					<DropdownMenuItem variant="destructive" onSelect={onDisable}>
						<Power aria-hidden />
						{t(`${key}.disableAction`)}
					</DropdownMenuItem>
				)}
			</DropdownMenuContent>
		</DropdownMenu>
	)
}
