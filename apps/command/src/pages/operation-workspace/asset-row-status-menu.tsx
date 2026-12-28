import { Check, CircleDot } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import {
	DropdownMenuItem,
	DropdownMenuSub,
	DropdownMenuSubContent,
	DropdownMenuSubTrigger,
} from '@/components/ui/dropdown-menu'

import type { AssetRowItemProps } from './asset-row-item'

// « Statut » submenu of a Moyen's « … » menu: one entry per status, a check on the current one.
export function AssetRowStatusMenu({
	statuses,
	currentStatusId,
	onChangeStatus,
}: {
	statuses: AssetRowItemProps['asset']['statuses']
	currentStatusId: string | null
	onChangeStatus: (statusId: string) => void
}) {
	const { t } = useTranslation()
	return (
		<DropdownMenuSub>
			<DropdownMenuSubTrigger className="whitespace-nowrap">
				<CircleDot />
				{t('workspace.equipes.status')}
			</DropdownMenuSubTrigger>
			<DropdownMenuSubContent>
				{statuses.map((s) => (
					<DropdownMenuItem
						key={s.id}
						onSelect={() => onChangeStatus(s.id)}
						className="whitespace-nowrap"
					>
						{s.id === currentStatusId && <Check />}
						{s.label}
					</DropdownMenuItem>
				))}
			</DropdownMenuSubContent>
		</DropdownMenuSub>
	)
}
