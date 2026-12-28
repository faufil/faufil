import { Check, ChevronDown } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { statusChip } from '@/lib/status-badge-style'
import { cn } from '@/lib/utils'

import type { AssetRowItemProps } from '../asset-row-item'

// The status of a Moyen at the top of its sheet: a menu for whoever manages it.
export function StatusPill({
	rowProps,
	editable,
}: { rowProps: AssetRowItemProps; editable: boolean }) {
	const { t } = useTranslation()
	const { row, statuses } = rowProps.asset
	const status = statuses.find((s) => s.id === row.statusId)
	if (!status) return null
	const look = statusChip(
		status.color,
		'flex shrink-0 items-center gap-1 rounded-full px-2.5 py-0.5 text-sm font-medium',
	)
	if (!editable) return <span {...look}>{status.label}</span>
	return (
		<DropdownMenu>
			<DropdownMenuTrigger asChild>
				<button
					type="button"
					{...look}
					className={cn(look.className, 'cursor-pointer')}
					aria-label={t('workspace.assetSheet.changeStatus', { status: status.label })}
				>
					{status.label}
					<ChevronDown className="size-3.5" aria-hidden />
				</button>
			</DropdownMenuTrigger>
			<DropdownMenuContent align="end">
				{statuses.map((s) => (
					<DropdownMenuItem key={s.id} onSelect={() => rowProps.handlers.onChangeStatus(s.id)}>
						{s.id === row.statusId ? <Check /> : <span className="size-4" />}
						{s.label}
					</DropdownMenuItem>
				))}
			</DropdownMenuContent>
		</DropdownMenu>
	)
}
